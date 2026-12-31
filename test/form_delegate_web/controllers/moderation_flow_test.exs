defmodule FormDelegateWeb.ModerationFlowTest do
  use FormDelegateWeb.ConnCase
  require Phoenix.ChannelTest
  use Oban.Testing, repo: FormDelegate.Repo
  import Ecto.Query
  alias FormDelegate.Integrations.{EmailIntegration, WebhookIntegration}
  alias FormDelegate.Jobs.SubmissionIntegrations
  alias FormDelegate.{Repo, Submissions}
  alias FormDelegate.Submissions.{Moderation, Submission}
  alias FormDelegateWeb.Router.Helpers, as: Routes

  defmodule LocalDelivery do
    def post(_url, _headers, body) do
      send(self(), {:local_delivery, body})
      {:ok, 200, %{}}
    end
  end

  @moduletag :as_inserted_user
  setup %{user: user, team: team} do
    previous = Application.fetch_env(:form_delegate, :email_provider_http_client)
    Application.put_env(:form_delegate, :email_provider_http_client, LocalDelivery)

    on_exit(fn ->
      case previous do
        {:ok, client} -> Application.put_env(:form_delegate, :email_provider_http_client, client)
        :error -> Application.delete_env(:form_delegate, :email_provider_http_client)
      end
    end)

    user = user |> Ecto.Changeset.change(confirmed_at: DateTime.utc_now()) |> Repo.update!()
    form = insert(:form, user: user, team: team)

    integration =
      Repo.insert!(%EmailIntegration{
        form_id: form.id,
        integration_type: :email,
        enabled: true,
        email_provider: :postmark,
        email_provider_status: :verified,
        email_provider_config: %{"from_address" => "synthetic@example.test"},
        email_provider_secrets: %{"server_token" => "synthetic-local-only"}
      })

    insert(:email_integration_recipient,
      form_integration_id: integration.id,
      email: "owner@example.test",
      type: "to"
    )

    {:ok, token, _} = FormDelegateWeb.Guardian.encode_and_sign(user)
    {:ok, form: form, token: token}
  end

  test "public intake, owner inspection, approval, and local delivery work end to end", %{
    form: form,
    team: team,
    token: token,
    user: user
  } do
    assert {:ok, socket} =
             Phoenix.ChannelTest.connect(FormDelegateWeb.UserSocket, %{"jwt" => token})

    assert {:error, %{reason: "Not authorized"}} =
             Phoenix.ChannelTest.join(socket, "form_submission:other")

    assert {:ok, _, _} = Phoenix.ChannelTest.join(socket, "form_submission:#{user.id}")
    accepted = submit(form, "こんにちは、注文の相談です https://example.test/order")
    assert accepted.moderation_status == :accepted
    assert_receive {:local_delivery, delivered}
    assert delivered["To"] =~ "owner@example.test"

    held = submit(form, "Please review this claim your prize advertisement")
    assert held.moderation_status == :review
    held_id = held.id

    assert_receive %Phoenix.Socket.Message{
      event: "new_msg",
      payload: %{data: %{id: ^held_id, moderation_status: :review}}
    }

    refute_receive {:local_delivery, _}

    inspected =
      build_conn()
      |> auth(token)
      |> get(Routes.team_submission_path(build_conn(), :show, team.id, held.id))
      |> json_response(200)

    assert inspected["data"]["spam_assessment"]["reasons"] == ["commercial_solicitation"]
    original = held.spam_assessment
    approved = approve(held, team, token)
    assert approved["moderation_status"] == "approved"
    assert approved["reviewed_by_id"] == user.id
    assert approved["spam_assessment"] == original
    assert_receive {:local_delivery, _}
    approve(held, team, token)
    refute_receive {:local_delivery, _}
    assert Repo.reload!(held).integrations_enqueued_at
  end

  describe "public intake with email and webhook delivery enabled" do
    setup %{form: form} do
      FormDelegate.WebhookTestSetup.install()

      Repo.insert!(
        %WebhookIntegration{
          form_id: form.id,
          integration_type: :webhook,
          enabled: true,
          url: "https://hooks.vendor.com/event",
          signing_secret: String.duplicate("s", 32)
        },
        log: false
      )

      :ok
    end

    test "an exact repeat after an owner spam verdict waits for approval", %{
      form: form,
      team: team,
      token: token
    } do
      message = "Добры дзень! Колькі каштуе ваша паслуга?"
      fields = %{email: "client-one@example.test"}
      original = submit(form, message, fields)
      assert original.moderation_status == :accepted
      assert_delivered_once(original)

      mark_spam(original, team, token)

      Oban.Testing.with_testing_mode(:manual, fn ->
        repeat = submit(form, message, fields)
        assert repeat.id != original.id
        assert repeat.moderation_status == :review
        assert "manual_spam_match" in repeat.spam_assessment["reasons"]
        assert_held_until_approved(repeat, team, token)
      end)
    end

    test "confirming a pitch as spam holds a changed-address campaign until approval", %{
      form: form,
      team: team,
      token: token
    } do
      Oban.Testing.with_testing_mode(:manual, fn ->
        original =
          submit(
            form,
            "GET PAID $7,500,000 A MONTH FOR READING ARTICLES TODAY https://rewards.example/start-a",
            %{email: "first@example.test"}
          )

        assert original.moderation_status == :review
        mark_spam(original, team, token)

        variant =
          submit(
            form,
            "Get paid $7,500,000 a month for reading articles online https://rewards.example/start-b",
            %{email: "second@example.test"}
          )

        assert variant.moderation_status == :spam

        assert variant.spam_assessment["reasons"] == [
                 "similar_spam_campaign",
                 "unrealistic_earnings"
               ]

        assert_held_until_approved(variant, team, token)
        assert Repo.reload!(original).moderation_status == :spam
        assert Submissions.get_submission!(original.id).deliveries == []
      end)
    end

    test "a first-time lead pitch waits for approval", %{form: form, team: team, token: token} do
      Oban.Testing.with_testing_mode(:manual, fn ->
        held =
          submit(
            form,
            "Want extra phone leads from local map searches? Reply YES to claim a free trial " <>
              "for your business. To opt out, reply unsubscribe."
          )

        assert held.moderation_status == :review
        assert "unsolicited_outreach" in held.spam_assessment["reasons"]
        assert_held_until_approved(held, team, token)
      end)
    end

    test "clear spam remains stored, suppressed, and recoverable", %{
      form: form,
      team: team,
      token: token
    } do
      Oban.Testing.with_testing_mode(:manual, fn ->
        spam = submit(form, "Buy cheap products and send your password")
        assert spam.moderation_status == :spam
        assert spam.flagged_at
        assert_held_until_approved(spam, team, token)
        assert Repo.reload!(spam).body == "Buy cheap products and send your password"
      end)
    end
  end

  test "settings persist through owner API and only affect subsequent submissions", %{
    form: form,
    team: team,
    token: token
  } do
    url = Routes.team_form_path(build_conn(), :update, team.id, form.id)

    response =
      build_conn()
      |> auth(token)
      |> put(url, form: %{spam_filter_mode: "review_all"})
      |> json_response(200)

    assert response["data"]["spam_filter_mode"] == "review_all"
    held = submit(form, "Hello there")
    assert held.moderation_status == :review
    refute_receive {:local_delivery, _}

    build_conn()
    |> auth(token)
    |> put(url, form: %{spam_filter_mode: "off"})
    |> json_response(200)

    assert submit(form, "Buy cheap products and send your password").moderation_status ==
             :accepted

    assert_receive {:local_delivery, _}
    assert Repo.reload!(held).moderation_status == :review

    build_conn()
    |> auth(token)
    |> put(url, form: %{spam_filter_mode: "invented"})
    |> json_response(422)
  end

  test "duplicates are scoped to form and hold the third copy", %{form: form} do
    assert submit(form, "Same synthetic message").moderation_status == :accepted
    assert submit(form, " Same  synthetic message ").moderation_status == :accepted
    assert submit(form, "Same synthetic message").moderation_status == :review
    other = insert(:form, user: form.user, team: form.team)
    assert submit(other, "Same synthetic message").moderation_status == :accepted
  end

  test "IP bursts are review signals and do not trust spoofed forwarded headers", %{form: form} do
    for n <- 1..10 do
      assert submit(form, "Unique legitimate message #{n}").moderation_status == :accepted
    end

    burst = submit(form, "One more message")
    assert burst.moderation_status == :review
    assert "submission_burst" in burst.spam_assessment["reasons"]
    assert burst.sender_ip == "127.0.0.1"
  end

  test "expiry of duplicate and IP windows permits subsequent legitimate input", %{form: form} do
    for _ <- 1..10 do
      insert(:submission,
        form: form,
        sender_ip: "127.0.0.1",
        inserted_at: DateTime.add(DateTime.utc_now(), -601, :second)
      )
    end

    assert submit(form, "Fresh message").moderation_status == :accepted
  end

  test "public fields cannot overwrite internal decisions", %{form: form} do
    s =
      submit(form, "Buy cheap products and send your password", %{
        moderation_status: "approved",
        spam_filter_mode: "off",
        spam_assessment: "safe"
      })

    assert s.moderation_status == :spam
    assert s.spam_assessment["engine"] == "builtin-v2"
    assert s.fields["moderation_status"] == "approved"
  end

  test "owner can recover pending classification without deleting content", %{
    form: form,
    team: team,
    token: token
  } do
    pending = insert(:submission, form: form)
    assert approve(pending, team, token)["moderation_status"] == "approved"
    assert_receive {:local_delivery, _}
  end

  test "legacy records with unknown delivery history are not replayed on approval", %{
    form: form,
    team: team,
    token: token
  } do
    legacy =
      insert(:submission,
        form: form,
        moderation_status: :unclassified,
        integrations_enqueued_at: DateTime.utc_now()
      )

    assert approve(legacy, team, token)["moderation_status"] == "approved"
    refute_receive {:local_delivery, _}
  end

  test "unauthorized user cannot approve or change another team's settings", %{
    form: form,
    team: team
  } do
    held = submit(form, "Please send your password")
    {outsider, _, _} = insert_user_with_membership()
    {:ok, token, _} = FormDelegateWeb.Guardian.encode_and_sign(outsider)

    build_conn()
    |> auth(token)
    |> put(Routes.team_submission_ham_path(build_conn(), :ham, team.id, held.id))
    |> json_response(404)

    build_conn()
    |> auth(token)
    |> put(Routes.team_form_path(build_conn(), :update, team.id, form.id),
      form: %{spam_filter_mode: "off"}
    )
    |> json_response(404)

    assert Repo.reload!(held).moderation_status == :review
    assert Repo.reload!(form).spam_filter_mode == :balanced
  end

  test "queued integrations recheck moderation and approvals do not create duplicate jobs", %{
    form: form,
    user: user
  } do
    Oban.Testing.with_testing_mode(:manual, fn ->
      s = submit(form, "Normal queue message")
      assert [original] = all_enqueued(worker: SubmissionIntegrations)
      {:ok, s} = Moderation.review(s, :spam, user.id)
      assert :ok = SubmissionIntegrations.perform(original)
      refute_receive {:local_delivery, _}
      {:ok, _} = Moderation.review(s, :approved, user.id)

      assert [resumed] =
               Enum.reject(all_enqueued(worker: SubmissionIntegrations), &(&1.id == original.id))

      assert :ok = SubmissionIntegrations.perform(original)
      refute_received {:local_delivery, _}
      assert :ok = SubmissionIntegrations.perform(resumed)
      assert_receive {:local_delivery, _}
      refute_received {:local_delivery, _}
    end)
  end

  test "empty inputs rejected; whitespace preserved in review", %{form: form} do
    build_conn()
    |> put_req_header("accept", "application/json")
    |> post(Routes.submission_path(build_conn(), :create, form.id), %{})
    |> json_response(422)

    s = submit(form, "   ", %{name: "  "})
    assert s.moderation_status == :review
    refute_receive {:local_delivery, _}
  end

  defp submit(form, message, extra \\ %{}) do
    params = Map.merge(%{name: "Synthetic sender", message: message}, extra)

    conn =
      build_conn()
      |> put_req_header("accept", "application/json")
      |> put_req_header("x-forwarded-for", "192.0.2.1")

    assert %{"submission" => "Accepted"} =
             conn
             |> post(Routes.submission_path(conn, :create, form.id), params)
             |> json_response(202)

    Repo.one!(
      from s in Submission,
        where: s.form_id == ^form.id,
        order_by: [desc: s.inserted_at],
        limit: 1
    )
    |> then(&Submissions.get_submission!(&1.id))
  end

  defp mark_spam(submission, team, token) do
    assert %{"data" => %{"moderation_status" => "spam"}} =
             build_conn()
             |> auth(token)
             |> put(Routes.team_submission_spam_path(build_conn(), :spam, team.id, submission.id))
             |> json_response(200)
  end

  defp assert_held_until_approved(held, team, token) do
    assert is_nil(held.integrations_enqueued_at)
    assert held.deliveries == []
    refute_enqueued(worker: SubmissionIntegrations)
    refute_received {:local_delivery, _}
    refute_received {:resolved, _}
    refute_received {:webhook_request, _, _, _}

    assert %{"moderation_status" => "approved", "flagged_at" => nil} = approve(held, team, token)
    assert [job] = all_enqueued(worker: SubmissionIntegrations)
    assert job.args["submission_id"] == held.id
    assert :ok = SubmissionIntegrations.perform(job)
    approve(held, team, token)
    assert [^job] = all_enqueued(worker: SubmissionIntegrations)
    assert_delivered_once(held)
  end

  defp assert_delivered_once(submission) do
    assert_received {:local_delivery, email}
    assert email["TextBody"] =~ submission.id
    assert_received {:resolved, "hooks.vendor.com"}
    assert_received {:webhook_request, _, _, body}
    assert Jason.decode!(body)["id"] == submission.id
    refute_received {:local_delivery, _}
    refute_received {:webhook_request, _, _, _}

    receipts = Submissions.get_submission!(submission.id).deliveries
    assert Enum.sort(Enum.map(receipts, & &1.integration_type)) == ["email", "webhook"]
    assert Enum.all?(receipts, &(&1.attempts == 1 and not is_nil(&1.delivered_at)))
  end

  defp auth(conn, token),
    do:
      conn
      |> put_req_header("accept", "application/json")
      |> put_req_header("authorization", "Bearer " <> token)

  defp approve(s, team, token) do
    build_conn()
    |> auth(token)
    |> put(Routes.team_submission_ham_path(build_conn(), :ham, team.id, s.id))
    |> json_response(200)
    |> Map.fetch!("data")
  end
end
