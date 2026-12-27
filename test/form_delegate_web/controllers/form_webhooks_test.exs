defmodule FormDelegateWeb.FormWebhooksTest do
  use FormDelegateWeb.ConnCase
  use Oban.Testing, repo: FormDelegate.Repo
  alias FormDelegate.{Forms, Repo}
  alias FormDelegate.Integrations.{EmailIntegration, WebhookIntegration}
  alias FormDelegate.Jobs.{DeliveryFailureEmail, SubmissionIntegrations}
  alias FormDelegate.Memberships.Membership
  alias FormDelegate.Submissions.{Delivery, DeliveryLog}
  @moduletag :as_inserted_user
  @secret "synthetic-webhook-signing-secret-000000"

  defmodule FailingEngine do
    use FormDelegate.TestObanEngine

    @impl true
    def insert_job(_conf, changeset, _opts) do
      {:error, Ecto.Changeset.add_error(changeset, :args, "synthetic enqueue failure")}
    end
  end

  setup %{conn: conn, user: user} do
    FormDelegate.WebhookTestSetup.install()
    {:ok, jwt, _} = FormDelegateWeb.Guardian.encode_and_sign(user)
    {:ok, conn: put_req_header(conn, "authorization", "bearer: " <> jwt)}
  end

  defp attrs,
    do: %{
      enabled: true,
      url: "https://hooks.vendor.com/event?source=form",
      signing_secret: @secret
    }

  test "create/read/update omit secrets, preserve them on edit, rotate and remove", %{conn: conn} do
    response =
      post(conn, form_path(conn, :create),
        form: %{name: "Webhooks", webhook_integrations: [attrs()]}
      )
      |> json_response(201)

    form_id = response["data"]["id"]
    [webhook] = response["data"]["webhook_integrations"]
    assert Map.keys(webhook) |> Enum.sort() == ~w(enabled has_signing_secret id url)
    assert webhook["has_signing_secret"] == true
    refute Jason.encode!(response) =~ @secret
    assert Repo.get!(WebhookIntegration, webhook["id"]).signing_secret == @secret

    update = %{id: webhook["id"], enabled: false, url: "https://hooks.vendor.com/changed"}

    updated =
      put(conn, form_path(conn, :update, form_id), form: %{webhook_integrations: [update]})
      |> json_response(200)

    assert hd(updated["data"]["webhook_integrations"])["enabled"] == false
    assert Repo.get!(WebhookIntegration, webhook["id"]).signing_secret == @secret

    refute Jason.encode!(get(conn, form_path(conn, :show, form_id)) |> json_response(200)) =~
             @secret

    rotated = String.duplicate("r", 32)

    put(conn, form_path(conn, :update, form_id),
      form: %{webhook_integrations: [Map.put(update, :signing_secret, rotated)]}
    )
    |> json_response(200)

    assert Repo.get!(WebhookIntegration, webhook["id"]).signing_secret == rotated

    put(conn, form_path(conn, :update, form_id), form: %{webhook_integrations: []})
    |> json_response(200)

    assert Repo.get(WebhookIntegration, webhook["id"]) == nil
  end

  test "rejects incomplete, unsafe and excessive integrations with no secrets in errors", %{
    conn: conn
  } do
    for webhooks <- [
          [Map.delete(attrs(), :signing_secret)],
          [%{attrs() | signing_secret: "short"}],
          [%{attrs() | url: "https://127.0.0.1"}],
          List.duplicate(attrs(), 4)
        ] do
      response =
        post(conn, form_path(conn, :create),
          form: %{name: "Invalid", webhook_integrations: webhooks}
        )
        |> json_response(422)

      assert response["error"]["errors"]["webhook_integrations"]
      refute Jason.encode!(response) =~ @secret
    end
  end

  test "rejects excessive lists and indexed maps before any DNS resolution", %{conn: conn} do
    hooks = List.duplicate(attrs(), 4)

    indexed =
      hooks |> Enum.with_index() |> Map.new(fn {hook, index} -> {to_string(index), hook} end)

    for input <- [hooks, indexed] do
      response =
        post(conn, form_path(conn, :create),
          form: %{name: "Too many", webhook_integrations: input}
        )
        |> json_response(422)

      assert response["error"]["errors"]["webhook_integrations"] == [
               "should have at most 3 item(s)"
             ]

      refute_receive {:resolved, _}
    end
  end

  test "omitted and malformed webhook associations never resolve destinations", %{conn: conn} do
    post(conn, form_path(conn, :create), form: %{name: "No hooks"}) |> json_response(201)

    for input <- [nil, "invalid", true, 42] do
      response =
        post(conn, form_path(conn, :create),
          form: %{name: "Malformed", webhook_integrations: input}
        )
        |> json_response(422)

      assert response["error"]["errors"]["webhook_integrations"]
    end

    refute_receive {:resolved, _}
  end

  test "foreign integration IDs and forms cannot be modified", %{
    conn: conn,
    user: user,
    team: team
  } do
    {:ok, own} = Forms.create_form(%{name: "Own"}, user, team)
    foreign = insert(:form)

    hook =
      Repo.insert!(
        %WebhookIntegration{
          form_id: foreign.id,
          integration_type: :webhook,
          enabled: false,
          url: "https://hooks.vendor.com",
          signing_secret: @secret
        },
        log: false
      )

    response =
      put(conn, form_path(conn, :update, own.id),
        form: %{webhook_integrations: [Map.put(attrs(), :id, hook.id)]}
      )
      |> json_response(422)

    assert response["error"]["errors"]["webhook_integrations"]

    put(conn, form_path(conn, :update, foreign.id), form: %{webhook_integrations: []})
    |> json_response(403)

    assert Repo.get!(WebhookIntegration, hook.id).signing_secret == @secret
  end

  test "enabling unchanged URLs rechecks DNS and disabling survives DNS failure", %{
    user: user,
    team: team
  } do
    {:ok, form} =
      Forms.create_form(
        %{name: "DNS", webhook_integrations: [%{attrs() | enabled: false}]},
        user,
        team
      )

    [hook] = form.webhook_integrations
    Application.put_env(:form_delegate, :webhook_test_addresses, {:ok, [{127, 0, 0, 1}]})

    assert {:error, _} =
             Forms.update_form(form, %{webhook_integrations: [%{id: hook.id, enabled: true}]})

    # A previously enabled endpoint can always be disabled during an outage.
    Repo.update!(Ecto.Changeset.change(hook, enabled: true), log: false)
    form = Forms.get_form!(form.id)
    Application.put_env(:form_delegate, :webhook_test_addresses, {:error, :timeout})

    assert {:ok, disabled} =
             Forms.update_form(form, %{webhook_integrations: [%{id: hook.id, enabled: false}]})

    refute hd(disabled.webhook_integrations).enabled
  end

  describe "delivery history and retry" do
    setup %{conn: conn, user: user, team: team} do
      fixture = delivery_fixture(user, team)
      path = retry_path(conn, team.id, fixture.submission.id, fixture.receipt.id)
      Map.put(fixture, :path, path)
    end

    test "the list and permalink show only safe history, even after removal", ctx do
      %{conn: conn, team: team, submission: submission, form: form, hook: hook, receipt: receipt} =
        ctx

      list = team_submission_path(conn, :index, team.id)
      show = team_submission_path(conn, :show, team.id, submission.id)

      read = fn can_retry ->
        [row] = get(conn, list) |> json_response(200) |> Map.fetch!("data")
        assert row == get(conn, show) |> json_response(200) |> Map.fetch!("data")
        assert row["form"] == %{"id" => form.id, "name" => form.name}
        assert row["delivery_state"] == "failed"

        assert row["deliveries"] == [
                 %{
                   "id" => receipt.id,
                   "integration_type" => "webhook",
                   "destination_label" => "hooks.vendor.com",
                   "state" => "failed",
                   "attempts" => 20,
                   "max_attempts" => 20,
                   "last_attempt_at" => DateTime.to_iso8601(receipt.last_attempt_at),
                   "error_code" => "retries_exhausted",
                   "response_status" => 503,
                   "can_retry" => can_retry
                 }
               ]
      end

      read.(true)

      Oban.Testing.with_testing_mode(:manual, fn ->
        disabled = hook |> Ecto.Changeset.change(enabled: false) |> Repo.update!()
        read.(false)
        assert_conflict(conn, ctx.path, "INTEGRATION_DISABLED")
        Repo.delete!(disabled)
        assert is_nil(Repo.reload!(receipt).form_integration_id)
        read.(false)
        assert_conflict(conn, ctx.path, "INTEGRATION_REMOVED")
        refute_enqueued(worker: SubmissionIntegrations)
      end)
    end

    test "an edited retry destination is separate from the historical host and has no URL details",
         ctx do
      show = team_submission_path(ctx.conn, :show, ctx.team.id, ctx.submission.id)

      edited =
        ctx.hook
        |> Ecto.Changeset.change(url: "https://next.vendor.com/private?secret=key")
        |> Repo.update!()

      [row] = (get(ctx.conn, show) |> json_response(200))["data"]["deliveries"]
      assert row["can_retry"]
      assert row["destination_label"] == "hooks.vendor.com"
      assert row["retry_destination_label"] == "next.vendor.com"
      refute Jason.encode!(row) =~ "private"
      refute Jason.encode!(row) =~ "secret"

      edited |> Ecto.Changeset.change(enabled: false) |> Repo.update!()
      [disabled] = (get(ctx.conn, show) |> json_response(200))["data"]["deliveries"]
      refute disabled["can_retry"]
      refute Map.has_key?(disabled, "retry_destination_label")
    end

    test "a non-billing teammate queues exactly one targeted retry in the active generation",
         ctx do
      %{team: team, submission: submission, form: form, hook: hook, receipt: receipt} = ctx
      member = insert(:user)
      Repo.insert!(%Membership{user_id: member.id, team_id: team.id, is_billing_account: false})
      {:ok, jwt, _} = FormDelegateWeb.Guardian.encode_and_sign(member)
      conn = put_req_header(build_conn(), "authorization", "bearer: " <> jwt)

      # A request authorized before deletion cannot run across a restore.
      loaded = DeliveryLog.get_submission(team, submission.id)
      form |> Ecto.Changeset.change(deletion_generation: 1) |> Repo.update!()

      Oban.Testing.with_testing_mode(:manual, fn ->
        assert {:error, :not_found} = DeliveryLog.retry(team, loaded, receipt.id)
        assert response(post(conn, ctx.path), 202) == ""
        assert_conflict(conn, ctx.path, "DELIVERY_NOT_FAILED")
        assert [job] = all_enqueued(worker: SubmissionIntegrations)
        retry = Repo.reload!(receipt)
        assert retry.retry_token
        assert is_nil(retry.failed_at)
        assert retry.last_failure_at == receipt.failed_at
        assert retry.deletion_generation == 1
        assert retry.attempts == receipt.attempts
        assert retry.last_attempt_at == receipt.last_attempt_at
        assert retry.error_code == receipt.error_code
        assert retry.response_status == receipt.response_status

        assert job.args == %{
                 "submission_id" => submission.id,
                 "form_id" => form.id,
                 "deletion_generation" => 1,
                 "integration_id" => hook.id,
                 "delivery_id" => receipt.id,
                 "starting_attempts" => %{hook.id => receipt.attempts},
                 "retry_token" => retry.retry_token
               }

        show = team_submission_path(conn, :show, team.id, submission.id)

        assert %{
                 "data" => %{
                   "delivery_state" => "retrying",
                   "deliveries" => [%{"can_retry" => false}]
                 }
               } =
                 get(conn, show) |> json_response(200)

        # Exercise the actual HTTP-created job against the local test transport.
        assert :ok = SubmissionIntegrations.perform(job)
        assert_receive {:webhook_request, %{uri: %{host: "hooks.vendor.com"}}, _, _}
        assert :ok = SubmissionIntegrations.perform(job)
        refute_received {:webhook_request, _, _, _}
        assert_conflict(conn, ctx.path, "DELIVERY_NOT_FAILED")

        [delivered] = (get(conn, show) |> json_response(200))["data"]["deliveries"]
        assert delivered["id"] == receipt.id
        assert delivered["state"] == "delivered"
        assert delivered["attempts"] == 21
        assert delivered["response_status"] == 204
        assert is_nil(delivered["error_code"])
        assert Repo.reload!(receipt).last_failure_at == receipt.failed_at
        list = team_submission_path(conn, :index, team.id)
        assert %{"data" => []} = get(conn, list, %{"delivery" => "failed"}) |> json_response(200)
      end)
    end

    test "a manual retry warns current members only after nine new webhook failures", ctx do
      Application.put_env(:form_delegate, :webhook_test_response, {:ok, 503})

      Oban.Testing.with_testing_mode(:manual, fn ->
        assert response(post(ctx.conn, ctx.path), 202) == ""
        assert [job] = all_enqueued(worker: SubmissionIntegrations)

        # An execution that never reached the webhook does not count.
        for attempt <- 2..9 do
          assert {:error, _} = SubmissionIntegrations.perform(%{job | attempt: attempt})
          refute_enqueued(worker: DeliveryFailureEmail)
        end

        assert {:error, _} = SubmissionIntegrations.perform(%{job | attempt: 10})
        assert Repo.reload!(ctx.receipt).attempts == 29
        assert [warning] = all_enqueued(worker: DeliveryFailureEmail)

        # A delayed warning uses current membership and the latest safe reason.
        admin = insert(:user)

        Repo.insert!(%Membership{
          user_id: admin.id,
          team_id: ctx.team.id,
          is_billing_account: true
        })

        Repo.delete!(ctx.membership)
        Application.put_env(:form_delegate, :webhook_test_response, {:error, :timeout})
        assert {:error, _} = SubmissionIntegrations.perform(%{job | attempt: 11})
        assert :ok = DeliveryFailureEmail.perform(warning)
        assert_receive {:delivered_email, email}
        assert Enum.map(email.to, &elem(&1, 1)) == [admin.email]
        assert email.text_body =~ "is failing (timeout)"
        assert email.text_body =~ "/submissions/#{ctx.team.id}/#{ctx.submission.id}"
        refute_received {:delivered_email, _}
      end)
    end

    test "pending, retrying, interrupted and delivered receipts cannot retry", ctx do
      %{conn: conn, team: team, submission: submission, receipt: receipt} = ctx
      show = team_submission_path(conn, :show, team.id, submission.id)

      Oban.Testing.with_testing_mode(:manual, fn ->
        for {state, attrs} <- [
              {"pending", [attempts: 0, failed_at: nil]},
              {"retrying", [attempts: 1]},
              {"held", [interrupted: true]},
              {"delivered", [delivered_at: DateTime.utc_now()]}
            ] do
          receipt |> Repo.reload!() |> Ecto.Changeset.change(attrs) |> Repo.update!()

          assert %{
                   "data" => %{
                     "delivery_state" => ^state,
                     "deliveries" => [%{"can_retry" => false}]
                   }
                 } =
                   get(conn, show) |> json_response(200)

          assert_conflict(conn, ctx.path, "DELIVERY_NOT_FAILED")
        end

        refute_enqueued(worker: SubmissionIntegrations)
      end)
    end

    test "held submissions override failures and include enabled destinations awaiting approval",
         ctx do
      %{conn: conn, team: team, form: form, submission: submission} = ctx
      email_integration(form, true)

      Repo.insert!(%Delivery{
        submission_id: submission.id,
        integration_type: "webhook",
        destination_label: "old.vendor.com",
        attempts: 1,
        delivered_at: DateTime.utc_now()
      })

      show = team_submission_path(conn, :show, team.id, submission.id)
      # Adding a destination cannot create a pending delivery on a past submission.
      assert %{
               "data" => %{
                 "delivery_state" => "failed",
                 "deliveries" => [%{"state" => "failed"}, %{"state" => "delivered"}]
               }
             } =
               get(conn, show) |> json_response(200)

      Oban.Testing.with_testing_mode(:manual, fn ->
        for changes <- [
              [moderation_status: :pending],
              [moderation_status: :review],
              [moderation_status: :spam],
              [moderation_status: :accepted, flagged_at: ~N[2026-01-01 00:00:00]]
            ] do
          submission |> Repo.reload!() |> Ecto.Changeset.change(changes) |> Repo.update!()
          assert_conflict(conn, ctx.path, "SUBMISSION_HELD")

          assert %{
                   "data" => %{
                     "delivery_state" => "held",
                     "deliveries" => [
                       %{"state" => "held", "can_retry" => false, "attempts" => 20},
                       %{"state" => "delivered", "can_retry" => false},
                       %{
                         "state" => "held",
                         "can_retry" => false,
                         "attempts" => 0,
                         "id" => nil,
                         "integration_type" => "email",
                         "destination_label" => "Postmark"
                       }
                     ]
                   }
                 } = get(conn, show) |> json_response(200)
        end

        refute_enqueued(worker: SubmissionIntegrations)
      end)
    end

    test "marking a previously queued item spam does not suggest delivery to later integrations",
         ctx do
      email_integration(ctx.form, true)

      ctx.submission
      |> Ecto.Changeset.change(
        moderation_status: :spam,
        integrations_enqueued_at: DateTime.utc_now()
      )
      |> Repo.update!()

      show = team_submission_path(ctx.conn, :show, ctx.team.id, ctx.submission.id)
      [row] = (get(ctx.conn, show) |> json_response(200))["data"]["deliveries"]
      assert row["id"] == ctx.receipt.id
      assert row["state"] == "held"
      refute row["can_retry"]
    end

    test "missing, foreign, mismatched and deleted resources cannot enqueue", ctx do
      %{conn: conn, team: team, submission: submission, form: form, receipt: receipt} = ctx
      {owner, other_team, _} = insert_user_with_membership()
      foreign = delivery_fixture(owner, other_team)
      sibling = insert(:submission, form: form, moderation_status: :accepted)
      # A 16-byte binary casts as a raw UUID but is invalid as a URL identifier.
      raw_uuid = String.duplicate("a", 16)

      Oban.Testing.with_testing_mode(:manual, fn ->
        for {team_id, submission_id, id} <- [
              {other_team.id, foreign.submission.id, foreign.receipt.id},
              {team.id, foreign.submission.id, foreign.receipt.id},
              {team.id, submission.id, foreign.receipt.id},
              {team.id, sibling.id, receipt.id},
              {team.id, submission.id, "invalid"},
              {team.id, submission.id, "9223372036854775808"},
              {team.id, raw_uuid, receipt.id},
              {raw_uuid, submission.id, receipt.id},
              {team.id, "invalid", receipt.id},
              {"invalid", submission.id, receipt.id}
            ] do
          assert_missing(conn, retry_path(conn, team_id, submission_id, id))
        end

        # The authorizer's site-admin override never bypasses the path's team.
        admin = insert(:user, is_admin: true)
        Repo.insert!(%Membership{user_id: admin.id, team_id: team.id})
        {:ok, jwt, _} = FormDelegateWeb.Guardian.encode_and_sign(admin)
        admin_conn = put_req_header(build_conn(), "authorization", "bearer: " <> jwt)

        assert_missing(
          admin_conn,
          retry_path(conn, team.id, foreign.submission.id, foreign.receipt.id)
        )

        # Even a receipt that references another form's live integration is ineligible.
        mismatched =
          Repo.insert!(%Delivery{
            submission_id: sibling.id,
            form_integration_id: foreign.hook.id,
            failed_at: DateTime.utc_now()
          })

        assert_missing(conn, retry_path(conn, team.id, sibling.id, mismatched.id))

        hidden =
          submission |> Ecto.Changeset.change(deleted_at: DateTime.utc_now()) |> Repo.update!()

        assert_missing(conn, ctx.path)
        hidden |> Ecto.Changeset.change(deleted_at: nil) |> Repo.update!()

        form
        |> Ecto.Changeset.change(deleted_at: DateTime.utc_now(), deletion_generation: 1)
        |> Repo.update!()

        assert_missing(conn, ctx.path)
        assert Repo.reload!(receipt).failed_at == receipt.failed_at
        refute_enqueued(worker: SubmissionIntegrations)
      end)
    end

    test "a queue error rolls back the failure and token", ctx do
      start_supervised!(
        {Oban,
         name: FailingEngine,
         repo: Repo,
         engine: FailingEngine,
         testing: :manual,
         queues: false,
         plugins: false,
         peer: false}
      )

      Oban.Testing.with_testing_mode(:manual, fn ->
        loaded = DeliveryLog.get_submission(ctx.team, ctx.submission.id)

        assert {:error, :delivery_retry_unavailable} =
                 DeliveryLog.retry(ctx.team, loaded, ctx.receipt.id, FailingEngine)

        assert Repo.reload!(ctx.receipt) == ctx.receipt
        refute_enqueued(worker: SubmissionIntegrations)
      end)
    end

    test "the overview retains the last failure after success and ignores deleted submissions",
         ctx do
      %{conn: conn, team: team, form: form, hook: hook, receipt: receipt} = ctx
      email = email_integration(form, false)
      success = DateTime.add(receipt.failed_at, 1)
      path = team_form_path(conn, :show, team.id, form.id)
      summary = fn -> (get(conn, path) |> json_response(200))["data"]["delivery_summary"] end
      failure_time = DateTime.to_iso8601(receipt.failed_at)

      assert Enum.find(summary.(), &(&1["form_integration_id"] == hook.id))["last_failure_at"] ==
               failure_time

      receipt
      |> Ecto.Changeset.change(
        failed_at: nil,
        last_failure_at: receipt.failed_at,
        delivered_at: success
      )
      |> Repo.update!()

      hidden = insert(:submission, form: form, deleted_at: DateTime.utc_now())
      later = DateTime.add(success, 60)

      Repo.insert!(%Delivery{
        submission_id: hidden.id,
        form_integration_id: hook.id,
        delivered_at: later,
        last_failure_at: later
      })

      assert Map.new(summary.(), &{&1["form_integration_id"], &1}) == %{
               hook.id => %{
                 "form_integration_id" => hook.id,
                 "integration_type" => "webhook",
                 "destination_label" => "hooks.vendor.com",
                 "last_failure_at" => failure_time,
                 "last_success_at" => DateTime.to_iso8601(success)
               },
               email.id => %{
                 "form_integration_id" => email.id,
                 "integration_type" => "email",
                 "destination_label" => "Postmark",
                 "last_failure_at" => nil,
                 "last_success_at" => nil
               }
             }
    end
  end

  defp delivery_fixture(user, team) do
    {:ok, form} =
      Forms.create_form(
        %{
          name: "Deliveries",
          webhook_integrations: [attrs()],
          callback_success_url: "https://thanks.vendor.com/private"
        },
        user,
        team
      )

    [hook] = form.webhook_integrations
    submission = insert(:submission, form: form, moderation_status: :accepted)
    now = DateTime.utc_now()

    receipt =
      Repo.insert!(%Delivery{
        submission_id: submission.id,
        form_integration_id: hook.id,
        integration_type: "webhook",
        destination_label: "hooks.vendor.com",
        attempts: 20,
        failed_at: now,
        last_attempt_at: now,
        response_status: 503,
        error_code: "retries_exhausted",
        last_error: "provider_delivery_failed",
        provider_message_id: "private-message-id"
      })

    %{form: form, hook: hook, submission: submission, receipt: receipt}
  end

  defp email_integration(form, enabled) do
    Repo.insert!(%EmailIntegration{
      form_id: form.id,
      enabled: enabled,
      integration_type: :email,
      email_provider: :postmark
    })
  end

  defp retry_path(conn, team_id, submission_id, id) do
    team_submission_delivery_retry_path(conn, :retry_delivery, team_id, submission_id, id)
  end

  defp assert_conflict(conn, path, type) do
    assert %{"error" => %{"code" => 409, "type" => ^type, "message" => message}} =
             post(conn, path) |> json_response(409)

    assert is_binary(message) and message != ""
  end

  defp assert_missing(conn, path) do
    assert %{"error" => %{"code" => 404, "type" => "PAGE_NOT_FOUND"}} =
             post(conn, path) |> json_response(404)
  end
end
