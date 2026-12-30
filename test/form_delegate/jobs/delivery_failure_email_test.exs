defmodule FormDelegate.Jobs.DeliveryFailureEmailTest do
  use FormDelegate.DataCase
  use Bamboo.Test
  import FormDelegate.Factory

  alias FormDelegate.Integrations.{EmailIntegration, FormIntegration, WebhookIntegration}
  alias FormDelegate.Jobs.DeliveryFailureEmail
  alias FormDelegate.Memberships.Membership
  alias FormDelegate.Submissions.Delivery
  alias FormDelegateWeb.MailService

  setup context do
    {owner, team, membership} = insert_user_with_membership([], is_billing_account: false)
    form = insert(:form, user: owner, team: team, name: "Contact & quotes")
    submission = insert(:submission, form: form, moderation_status: :accepted)
    integration = webhook(form)
    receipt = failure(submission, integration, context[:warning])
    job = receipt |> enqueue() |> Repo.reload!()

    %{
      form: form,
      membership: membership,
      submission: submission,
      integration: integration,
      receipt: receipt,
      job: job
    }
  end

  describe "early warnings" do
    @describetag :warning

    test "sends the owner and billing admins the reason and submission permalink", ctx do
      admins = for _ <- 1..2, do: add_member(ctx.form.team_id, true)
      add_member(ctx.form.team_id, false)
      assert :ok = DeliveryFailureEmail.perform(ctx.job)
      [email | _] = emails = each_alone([ctx.form.user.email | admins])
      assert email.subject == "Form Delegate is retrying delivery of a submission"
      assert Enum.uniq_by(emails, &{&1.subject, &1.text_body, &1.html_body}) == [email]

      base = String.trim_trailing(Application.fetch_env!(:form_delegate, :frontend_url), "/")
      link = "#{base}/submissions/#{ctx.form.team_id}/#{ctx.submission.id}"
      assert email.html_body =~ ~s(href="#{link}")
      assert email.text_body =~ ctx.form.name
      assert email.html_body =~ "Contact &amp; quotes"

      for body <- [email.text_body, email.html_body] do
        assert body =~ "saved a submission"
        assert body =~ "hooks.vendor.com"
        assert body =~ "is failing (timeout)"
        assert body =~ "keep retrying automatically for several days"
        assert body =~ "check the destination"
        assert body =~ link
        refute body =~ "delivery=failed"
        refute body =~ "retry failed deliveries"
        refute body =~ "private-value"
        refute body =~ ctx.submission.body
      end

      assert Repo.get!(FormIntegration, ctx.integration.id).delivery_alerted_at
      assert_no_emails_delivered()
    end

    test "cancels after delivery, terminal failure, interruption or a new run", ctx do
      delivered = Repo.update!(change(ctx.receipt, delivered_at: DateTime.utc_now()))
      assert {:cancel, :no_delivery_alert_due} = DeliveryFailureEmail.perform(ctx.job)
      failed = Repo.update!(change(delivered, delivered_at: nil, failed_at: DateTime.utc_now()))
      assert {:cancel, :no_delivery_alert_due} = DeliveryFailureEmail.perform(ctx.job)
      interrupted = Repo.update!(change(failed, failed_at: nil, interrupted: true))
      assert {:cancel, :no_delivery_alert_due} = DeliveryFailureEmail.perform(ctx.job)

      next_run =
        Repo.update!(change(interrupted, interrupted: false, retry_token: Ecto.UUID.generate()))

      refute enqueue(next_run).conflict?
      assert {:cancel, :no_delivery_alert_due} = DeliveryFailureEmail.perform(ctx.job)
      assert_no_emails_delivered()
      assert is_nil(Repo.get!(FormIntegration, ctx.integration.id).delivery_alerted_at)
    end

    test "cancels for a disabled destination, held or deleted submission, or stale generation",
         ctx do
      disabled = Repo.update!(change(ctx.integration, enabled: false))
      assert {:cancel, :no_delivery_alert_due} = DeliveryFailureEmail.perform(ctx.job)
      Repo.update!(change(disabled, enabled: true))
      held = Repo.update!(change(ctx.submission, moderation_status: :review))
      assert {:cancel, :no_delivery_alert_due} = DeliveryFailureEmail.perform(ctx.job)

      deleted =
        Repo.update!(change(held, moderation_status: :accepted, deleted_at: DateTime.utc_now()))

      assert {:cancel, :no_delivery_alert_due} = DeliveryFailureEmail.perform(ctx.job)
      Repo.update!(change(deleted, deleted_at: nil))
      Repo.update!(change(ctx.form, deletion_generation: 1))
      assert {:cancel, :no_delivery_alert_due} = DeliveryFailureEmail.perform(ctx.job)
      assert_no_emails_delivered()
    end

    test "a recovered delivery cannot swallow another pending warning", ctx do
      assert enqueue(ctx.receipt).conflict?
      other = insert(:submission, form: ctx.form, moderation_status: :accepted)
      warning = failure(other, ctx.integration, true) |> enqueue()
      refute warning.conflict?

      Repo.update!(change(ctx.receipt, delivered_at: DateTime.utc_now(), retry_token: nil))
      assert {:cancel, :no_delivery_alert_due} = DeliveryFailureEmail.perform(ctx.job)
      assert :ok = DeliveryFailureEmail.perform(Repo.reload!(warning))
      assert_receive {:delivered_email, email}
      assert email.text_body =~ "/submissions/#{ctx.form.team_id}/#{other.id}"
      assert_no_emails_delivered()
    end

    test "a pending warning cannot absorb a terminal alert for the same delivery", ctx do
      failed = Repo.update!(change(ctx.receipt, failed_at: DateTime.utc_now(), retry_token: nil))
      terminal = enqueue(failed)
      refute terminal.conflict?
      assert {:cancel, :no_delivery_alert_due} = DeliveryFailureEmail.perform(ctx.job)
      assert :ok = DeliveryFailureEmail.perform(Repo.reload!(terminal))
      assert_receive {:delivered_email, email}
      assert email.subject == "Form Delegate could not deliver a submission"
      assert_no_emails_delivered()
    end

    test "a recent terminal send suppresses a warning for the same integration", ctx do
      other = insert(:submission, form: ctx.form, moderation_status: :accepted)
      terminal = failure(other, ctx.integration) |> enqueue() |> Repo.reload!()
      assert :ok = DeliveryFailureEmail.perform(terminal)
      assert_receive {:delivered_email, _}
      assert {:cancel, :no_delivery_alert_due} = DeliveryFailureEmail.perform(ctx.job)
      assert_no_emails_delivered()
    end

    test "a terminal alert can send once the warning's hour has passed", ctx do
      assert :ok = DeliveryFailureEmail.perform(ctx.job)
      assert_receive {:delivered_email, _}
      warning = Repo.update!(change(ctx.job, state: "completed"))

      other = insert(:submission, form: ctx.form, moderation_status: :accepted)
      early = failure(other, ctx.integration) |> enqueue() |> Repo.reload!()
      assert {:cancel, :no_delivery_alert_due} = DeliveryFailureEmail.perform(early)
      Repo.update!(change(early, state: "cancelled"))
      assert_no_emails_delivered()

      destination = Repo.get!(FormIntegration, ctx.integration.id)
      past = DateTime.add(DateTime.utc_now(), -3_601, :second)
      Repo.update!(change(warning, inserted_at: past))
      Repo.update!(change(destination, delivery_alerted_at: past))
      failed = Repo.update!(change(ctx.receipt, failed_at: DateTime.utc_now(), retry_token: nil))
      terminal = enqueue(failed)
      refute terminal.conflict?
      assert :ok = DeliveryFailureEmail.perform(Repo.reload!(terminal))
      assert_receive {:delivered_email, email}
      assert email.subject == "Form Delegate could not deliver a submission"
      assert email.text_body =~ "delivery=failed"
      assert_no_emails_delivered()
    end
  end

  test "platform mail uses only current team admins, owner and safe receipt details", ctx do
    %{form: form, job: job, integration: integration} = ctx
    admins = for _ <- 1..2, do: add_member(form.team_id, true)
    add_member(form.team_id, false)
    {outsider, other_team, _} = insert_user_with_membership()

    assert job.queue == "mailer"

    assert job.args == %{
             "integration_id" => integration.id,
             "delivery_id" => ctx.receipt.id,
             "deletion_generation" => 0,
             "state" => "failed",
             "retry_token" => nil
           }

    args =
      Map.merge(job.args, %{
        "team_id" => other_team.id,
        "recipients" => [outsider.email],
        "destination_label" => "private-value"
      })

    Repo.update!(change(integration, url: "https://changed.vendor.com/private-value"))
    assert :ok = DeliveryFailureEmail.perform(%{job | args: args})
    [email | _] = emails = each_alone([form.user.email | admins])
    assert email.from == {"Form Delegate", "hello@formdelegate.com"}
    keys = Enum.map(emails, & &1.private[:resend_key])
    assert Enum.all?(keys, &String.starts_with?(&1, "platform/#{job.worker}/#{job.id}/"))
    assert Enum.uniq(keys) == keys

    assert email.text_body =~ form.name
    assert email.html_body =~ "Contact &amp; quotes"

    for body <- [email.text_body, email.html_body] do
      assert body =~ "hooks.vendor.com"
      assert body =~ "retries_exhausted"
      refute body =~ "private-value"
      refute body =~ ctx.submission.body
      refute body =~ other_team.id
    end

    base = String.trim_trailing(Application.fetch_env!(:form_delegate, :frontend_url), "/")
    link = "#{base}/submissions?delivery=failed&form%5B%5D=#{form.id}&teamId=#{form.team_id}"
    assert email.text_body =~ link
    assert email.html_body =~ String.replace(link, "&", "&amp;")
    assert_no_emails_delivered()
  end

  test "jobs queued before warnings still send the terminal alert", %{job: job} do
    legacy = %{job | args: Map.drop(job.args, ["state", "retry_token"])}
    assert :ok = DeliveryFailureEmail.perform(legacy)
    assert_receive {:delivered_email, email}
    assert email.subject == "Form Delegate could not deliver a submission"
  end

  test "an owner who is also an admin gets one copy even if the destination is now disabled",
       ctx do
    Repo.update!(change(ctx.membership, is_billing_account: true))
    Repo.update!(change(ctx.integration, enabled: false))
    assert :ok = DeliveryFailureEmail.perform(ctx.job)
    assert_receive {:delivered_email, email}
    assert Enum.map(email.to, &elem(&1, 1)) == [ctx.form.user.email]

    for body <- [email.text_body, email.html_body] do
      assert body =~ "You can retry failed deliveries only if the destination is enabled."
    end

    assert_no_emails_delivered()
  end

  test "a former owner is excluded and an empty recipient list consumes no send", ctx do
    Repo.delete!(ctx.membership)
    assert {:cancel, :no_delivery_alert_due} = DeliveryFailureEmail.perform(ctx.job)
    assert_no_emails_delivered()
    assert is_nil(Repo.get!(FormIntegration, ctx.integration.id).delivery_alerted_at)

    admin = add_member(ctx.form.team_id, true)
    assert :ok = DeliveryFailureEmail.perform(ctx.job)
    assert_receive {:delivered_email, email}
    assert Enum.map(email.to, &elem(&1, 1)) == [admin]
  end

  test "completed jobs deduplicate for an hour and a delayed send starts its own hour", ctx do
    other = insert(:submission, form: ctx.form, moderation_status: :approved)
    receipt = failure(other, ctx.integration)
    assert :ok = DeliveryFailureEmail.perform(ctx.job)
    assert_receive {:delivered_email, _}
    job = Repo.update!(change(ctx.job, state: "completed"))
    duplicate = enqueue(receipt)
    assert duplicate.conflict?
    assert duplicate.id == job.id

    past = DateTime.add(DateTime.utc_now(), -3_601, :second)
    Repo.update!(change(job, inserted_at: past))
    delayed = enqueue(receipt)
    refute delayed.conflict?
    assert {:cancel, :no_delivery_alert_due} = DeliveryFailureEmail.perform(Repo.reload!(delayed))
    assert_no_emails_delivered()

    destination = Repo.get!(FormIntegration, ctx.integration.id)
    assert destination.delivery_alerted_at
    Repo.update!(change(destination, delivery_alerted_at: past))
    assert :ok = DeliveryFailureEmail.perform(Repo.reload!(delayed))
    assert_receive {:delivered_email, _}
  end

  test "a stale queued alert cannot absorb a new failure after restoration", ctx do
    current = enqueue_after_restore(ctx)
    refute current.conflict?
    assert {:cancel, :no_delivery_alert_due} = DeliveryFailureEmail.perform(ctx.job)
    assert_no_emails_delivered()
    assert :ok = DeliveryFailureEmail.perform(Repo.reload!(current))
    assert_receive {:delivered_email, _}
    assert_no_emails_delivered()
  end

  test "restoration does not reset the hourly limit after a successful send", ctx do
    assert :ok = DeliveryFailureEmail.perform(ctx.job)
    assert_receive {:delivered_email, _}
    current = enqueue_after_restore(ctx)
    refute current.conflict?
    assert {:cancel, :no_delivery_alert_due} = DeliveryFailureEmail.perform(Repo.reload!(current))
    assert_no_emails_delivered()
  end

  test "a visible failure coalesced behind a deleted one still alerts", ctx do
    another = insert(:submission, form: ctx.form, moderation_status: :accepted)
    current = failure(another, ctx.integration)
    current = Repo.update!(change(current, error_code: "auth"))
    assert enqueue(current).conflict?
    Repo.update!(change(ctx.submission, deleted_at: DateTime.utc_now()))

    assert :ok = DeliveryFailureEmail.perform(ctx.job)
    assert_receive {:delivered_email, email}
    assert email.text_body =~ "(auth)"
    refute email.text_body =~ "retries_exhausted"
    assert_no_emails_delivered()
  end

  test "a skipped alert neither revives older failures nor suppresses the next failure", ctx do
    older = insert(:submission, form: ctx.form, moderation_status: :accepted)
    old_receipt = failure(older, ctx.integration)

    Repo.update!(
      change(old_receipt, failed_at: DateTime.add(ctx.job.inserted_at, -7_200, :second))
    )

    Repo.update!(change(ctx.receipt, failed_at: nil))

    assert {:cancel, :no_delivery_alert_due} = DeliveryFailureEmail.perform(ctx.job)
    assert_no_emails_delivered()
    Repo.update!(change(ctx.job, state: "cancelled"))

    another = insert(:submission, form: ctx.form, moderation_status: :approved)
    job = failure(another, ctx.integration) |> enqueue()
    refute job.conflict?
    assert :ok = DeliveryFailureEmail.perform(Repo.reload!(job))
    assert_receive {:delivered_email, _}
    assert_no_emails_delivered()
  end

  test "another integration can alert independently through platform mail", ctx do
    assert :ok = DeliveryFailureEmail.perform(ctx.job)
    assert_receive {:delivered_email, _}

    mail =
      Repo.insert!(%EmailIntegration{
        form_id: ctx.form.id,
        enabled: true,
        integration_type: :email,
        email_provider: :postmark,
        email_provider_secrets: %{"server_token" => "private-value"}
      })

    other = failure(ctx.submission, mail) |> enqueue()
    refute other.conflict?
    assert :ok = DeliveryFailureEmail.perform(Repo.reload!(other))
    assert_receive {:delivered_email, email}
    assert email.text_body =~ "Postmark"
    refute email.text_body =~ "private-value"
  end

  test "skips held and deleted submissions", ctx do
    held = Repo.update!(change(ctx.submission, moderation_status: :review))
    assert {:cancel, :no_delivery_alert_due} = DeliveryFailureEmail.perform(ctx.job)
    Repo.update!(change(held, moderation_status: :accepted, deleted_at: DateTime.utc_now()))
    assert {:cancel, :no_delivery_alert_due} = DeliveryFailureEmail.perform(ctx.job)
    assert_no_emails_delivered()
  end

  test "skips deleted forms and stale generations even after restoration", %{form: form, job: job} do
    deleted = Repo.update!(change(form, deleted_at: DateTime.utc_now()))
    assert {:cancel, :no_delivery_alert_due} = DeliveryFailureEmail.perform(job)
    Repo.update!(change(deleted, deleted_at: nil, deletion_generation: 1))
    assert {:cancel, :no_delivery_alert_due} = DeliveryFailureEmail.perform(job)

    assert {:cancel, :no_delivery_alert_due} =
             DeliveryFailureEmail.perform(put_in(job.args["deletion_generation"], 1))

    assert_no_emails_delivered()
  end

  test "skips retried, delivered and removed receipts", ctx do
    retrying = Repo.update!(change(ctx.receipt, failed_at: nil))
    assert {:cancel, :no_delivery_alert_due} = DeliveryFailureEmail.perform(ctx.job)
    delivered = Repo.update!(change(retrying, delivered_at: DateTime.utc_now()))
    assert {:cancel, :no_delivery_alert_due} = DeliveryFailureEmail.perform(ctx.job)
    Repo.delete!(delivered)
    assert {:cancel, :no_delivery_alert_due} = DeliveryFailureEmail.perform(ctx.job)
    assert_no_emails_delivered()
  end

  test "requires the same integration on the same form and skips removed destinations", %{
    job: job,
    receipt: receipt
  } do
    foreign = webhook(insert(:form))
    mismatched = put_in(job.args["integration_id"], foreign.id)
    assert {:cancel, :no_delivery_alert_due} = DeliveryFailureEmail.perform(mismatched)
    Repo.update!(change(receipt, form_integration_id: foreign.id))
    assert {:cancel, :no_delivery_alert_due} = DeliveryFailureEmail.perform(mismatched)
    Repo.delete!(foreign)
    assert {:cancel, :no_delivery_alert_due} = DeliveryFailureEmail.perform(mismatched)
    assert_no_emails_delivered()
  end

  defmodule UnavailableMailer do
    def handle_config(config), do: config
    def deliver(_email, _config), do: {:error, {:retryable, :unavailable}}
  end

  test "a platform failure retries without consuming the hourly send", ctx do
    previous = Application.fetch_env!(:form_delegate, MailService)
    on_exit(fn -> Application.put_env(:form_delegate, MailService, previous) end)
    Application.put_env(:form_delegate, MailService, adapter: UnavailableMailer)
    assert {:error, :unavailable} = DeliveryFailureEmail.perform(ctx.job)
    assert is_nil(Repo.get!(FormIntegration, ctx.integration.id).delivery_alerted_at)
  end

  defmodule ResendTransport do
    def post(_url, headers, %{"to" => [address]} = body) do
      send(self(), {:resend, headers, body})

      case Process.get({:refuse, address}) do
        nil -> {:ok, 200, %{"id" => "accepted"}, []}
        status -> {:ok, status, %{}, []}
      end
    end
  end

  describe "per-recipient Resend requests" do
    setup ctx do
      keys = [MailService, :resend_http_client]
      previous = Enum.map(keys, &{&1, Application.fetch_env(:form_delegate, &1)})

      on_exit(fn ->
        for {key, value} <- previous do
          case value do
            {:ok, config} -> Application.put_env(:form_delegate, key, config)
            :error -> Application.delete_env(:form_delegate, key)
          end
        end
      end)

      Application.put_env(:form_delegate, :resend_http_client, ResendTransport)

      Application.put_env(:form_delegate, MailService,
        adapter: FormDelegateWeb.ResendAdapter,
        api_key: "synthetic-key",
        from: "Form Delegate <hello@mail.example.test>"
      )

      %{admin: add_member(ctx.form.team_id, true), owner: ctx.form.user.email}
    end

    @tag :warning
    test "a partial send blocks another alert but lets the same job retry with stable keys",
         ctx do
      Oban.Testing.with_testing_mode(:manual, fn ->
        Process.put({:refuse, ctx.admin}, 429)
        assert %{failure: 1, success: 0} = Oban.drain_queue(queue: :mailer)
        first = resend_keys(ctx.job, [ctx.admin, ctx.owner])
        assert Repo.get!(FormIntegration, ctx.integration.id).delivery_alerted_at

        other = insert(:submission, form: ctx.form, moderation_status: :accepted)
        warning = failure(other, ctx.integration, true) |> DeliveryFailureEmail.enqueue!()
        refute warning.conflict?
        assert %{cancelled: 1} = Oban.drain_queue(queue: :mailer)
        refute_received {:resend, _, _}

        # Adding an admin moves the owner to a different position in the list.
        new_admin = add_member(ctx.form.team_id, true)
        Process.delete({:refuse, ctx.admin})
        assert %{success: 1} = Oban.drain_queue(queue: :mailer, with_scheduled: true)
        retry = resend_keys(ctx.job, [ctx.admin, new_admin, ctx.owner])
        assert Map.take(retry, [ctx.admin, ctx.owner]) == first

        # The old partial-send timestamp cannot bypass the completed send.
        assert :ok = Oban.retry_job(ctx.job)
        assert %{cancelled: 1} = Oban.drain_queue(queue: :mailer)
        refute_received {:resend, _, _}
      end)
    end

    test "a permanent refusal does not hold back an accepted copy", ctx do
      Process.put({:refuse, ctx.admin}, 422)
      assert :ok = DeliveryFailureEmail.perform(ctx.job)
      resend_keys(ctx.job, [ctx.admin, ctx.owner])
      assert Repo.get!(FormIntegration, ctx.integration.id).delivery_alerted_at
    end

    test "when nobody accepts, retry only if at least one refusal is transient", ctx do
      Process.put({:refuse, ctx.admin}, 422)
      Process.put({:refuse, ctx.owner}, 429)
      assert {:error, :resend_unavailable} = DeliveryFailureEmail.perform(ctx.job)
      first = resend_keys(ctx.job, [ctx.admin, ctx.owner])
      assert is_nil(Repo.get!(FormIntegration, ctx.integration.id).delivery_alerted_at)

      Process.put({:refuse, ctx.owner}, 422)
      assert {:cancel, "resend_http_422"} = DeliveryFailureEmail.perform(ctx.job)
      assert resend_keys(ctx.job, [ctx.admin, ctx.owner]) == first
      assert is_nil(Repo.get!(FormIntegration, ctx.integration.id).delivery_alerted_at)
    end
  end

  defp resend_keys(job, addresses) do
    keys =
      for _ <- addresses, into: %{} do
        assert_received {:resend, headers, %{"to" => [address]} = body}
        refute Map.has_key?(body, "cc")
        refute Map.has_key?(body, "bcc")
        {"idempotency-key", key} = List.keyfind(headers, "idempotency-key", 0)
        assert String.starts_with?(key, "platform/#{job.worker}/#{job.id}/")

        for recipient <- addresses do
          refute key =~ recipient
          refute body["html"] =~ recipient
          refute body["text"] =~ recipient
        end

        {address, key}
      end

    refute_received {:resend, _, _}
    assert Enum.sort(Map.keys(keys)) == Enum.sort(addresses)
    assert length(Enum.uniq(Map.values(keys))) == length(addresses)
    keys
  end

  # Every recipient gets a copy addressed to them alone.
  defp each_alone(addresses) do
    emails =
      for _ <- addresses do
        assert_receive {:delivered_email, email}
        email
      end

    assert Enum.sort(Enum.map(emails, fn %{to: [{_, address}]} -> address end)) ==
             Enum.sort(addresses)

    assert Enum.all?(emails, &(&1.cc in [nil, []] and &1.bcc in [nil, []]))
    assert_no_emails_delivered()
    emails
  end

  defp add_member(team_id, admin?) do
    user = insert(:user)
    Repo.insert!(%Membership{user_id: user.id, team_id: team_id, is_billing_account: admin?})
    user.email
  end

  defp webhook(form) do
    Repo.insert!(%WebhookIntegration{
      form_id: form.id,
      enabled: true,
      integration_type: :webhook,
      url: "https://hooks.vendor.com/private-value?token=private-value",
      signing_secret: String.duplicate("private-value", 4)
    })
  end

  defp failure(submission, integration, warning? \\ false) do
    attrs =
      if warning? do
        [attempts: 3, error_code: "timeout", retry_token: Ecto.UUID.generate()]
      else
        [attempts: 20, failed_at: DateTime.utc_now(), error_code: "retries_exhausted"]
      end

    %Delivery{
      submission_id: submission.id,
      form_integration_id: integration.id,
      deletion_generation: submission.form.deletion_generation
    }
    |> change(Delivery.snapshot(integration))
    |> change(attrs)
    |> Repo.insert!()
  end

  defp enqueue_after_restore(ctx) do
    restored = Repo.update!(change(ctx.form, deletion_generation: 1))
    submission = insert(:submission, form: restored, moderation_status: :accepted)
    failure(submission, ctx.integration) |> enqueue()
  end

  defp enqueue(receipt) do
    Oban.Testing.with_testing_mode(:manual, fn -> DeliveryFailureEmail.enqueue!(receipt) end)
  end
end
