defmodule FormDelegate.Jobs.SubmissionWebhooksTest do
  use FormDelegate.DataCase
  use Oban.Testing, repo: FormDelegate.Repo
  import FormDelegate.Factory
  alias FormDelegate.Forms
  alias FormDelegate.Integrations.WebhookIntegration
  alias FormDelegate.Jobs.{DeliveryFailureEmail, SubmissionIntegrations}
  alias FormDelegate.Submissions.{Delivery, Moderation}

  defmodule EmailHTTP do
    def post(_url, _headers, _body) do
      send(Application.fetch_env!(:form_delegate, :webhook_test_owner), :email_delivered)
      {:ok, 200, %{}}
    end
  end

  setup do
    FormDelegate.WebhookTestSetup.install()
    form = insert(:form)

    integration =
      Repo.insert!(
        %WebhookIntegration{
          form_id: form.id,
          integration_type: :webhook,
          enabled: true,
          url: "https://hooks.vendor.com/event?token=private",
          signing_secret: String.duplicate("s", 32)
        },
        log: false
      )

    submission = insert(:submission, form: form, moderation_status: :accepted)

    {:ok,
     integration: integration,
     submission: submission,
     job: %Oban.Job{args: %{"submission_id" => submission.id}}}
  end

  test "records only the latest safe webhook category, HTTP status and host", %{
    job: job,
    submission: submission
  } do
    public = {:ok, [{93, 184, 215, 14}]}

    for {addresses, response, code, status} <- [
          {public, {:ok, 429}, "http_4xx", 429},
          {public, {:ok, 503}, "http_5xx", 503},
          {public, {:ok, 302}, "rejected", 302},
          {public, {:error, :timeout}, "timeout", nil},
          {public, {:error, {:closed, "private"}}, "connection", nil},
          {{:error, :timeout}, nil, "timeout", nil},
          {{:error, :nxdomain}, nil, "dns", nil},
          {{:ok, []}, nil, "dns", nil}
        ] do
      Application.put_env(:form_delegate, :webhook_test_addresses, addresses)
      Application.put_env(:form_delegate, :webhook_test_response, response)
      assert {:error, {:provider_delivery_failed, _}} = SubmissionIntegrations.perform(job)

      if is_nil(response) do
        refute_received {:webhook_request, _, _, _}
      else
        assert_received {:webhook_request, _, _, _}
      end

      receipt = Repo.get_by!(Delivery, submission_id: submission.id)
      assert receipt.integration_type == "webhook"
      assert receipt.destination_label == "hooks.vendor.com"
      assert receipt.error_code == code
      assert receipt.response_status == status
      assert receipt.last_attempt_at
      assert is_nil(receipt.last_failure_at)
      assert Delivery.state(receipt) == "retrying"
      refute inspect(receipt) =~ "private"
    end
  end

  for status <- [400, 404, 410, 499] do
    test "HTTP #{status} fails on the first attempt", %{job: job, submission: submission} do
      status = unquote(status)
      Application.put_env(:form_delegate, :webhook_test_response, {:ok, status})

      Oban.Testing.with_testing_mode(:manual, fn ->
        assert :ok = SubmissionIntegrations.perform(%{job | attempt: 1})
        assert_receive {:webhook_request, _, _, _}
        assert_permanent_failure(submission, "http_4xx", status, 1)
      end)
    end
  end

  test "408, 425 and 429 keep retrying until a 403 stops delivery", %{submission: submission} do
    Oban.Testing.with_testing_mode(:manual, fn ->
      assert {:ok, _} = Moderation.review(submission, :approved, submission.form.user.id)
      assert [job] = all_enqueued(worker: SubmissionIntegrations)
      assert is_binary(job.args["reservation_token"])

      for {status, attempt} <- Enum.with_index([408, 425, 429], 1) do
        Application.put_env(:form_delegate, :webhook_test_response, {:ok, status})

        assert {:error, {:provider_delivery_failed, _}} =
                 SubmissionIntegrations.perform(%{job | attempt: attempt})

        assert_receive {:webhook_request, _, _, _}
        receipt = Repo.get_by!(Delivery, submission_id: submission.id)
        assert Delivery.state(receipt) == "retrying"
        assert receipt.attempts == attempt
        assert receipt.retry_token == job.args["reservation_token"]
        assert receipt.error_code == "http_4xx"
        assert receipt.response_status == status
        refute_enqueued(worker: DeliveryFailureEmail)
      end

      Application.put_env(:form_delegate, :webhook_test_response, {:ok, 403})
      assert :ok = SubmissionIntegrations.perform(%{job | attempt: 4})
      assert_receive {:webhook_request, _, _, _}
      failed = assert_permanent_failure(submission, "http_4xx", 403, 4)
      assert is_nil(failed.retry_token)

      Application.put_env(:form_delegate, :webhook_test_response, {:ok, 204})
      assert :ok = SubmissionIntegrations.perform(%{job | attempt: 5})
      refute_received {:webhook_request, _, _, _}
      assert Repo.reload!(failed) == failed
    end)
  end

  test "the final Oban attempt retains the status and enqueues one failure alert", %{
    job: job,
    submission: submission,
    integration: integration
  } do
    assert SubmissionIntegrations.__opts__()[:max_attempts] == 20
    Application.put_env(:form_delegate, :webhook_test_response, {:ok, 502})

    Oban.Testing.with_testing_mode(:manual, fn ->
      assert {:error, _} = SubmissionIntegrations.perform(%{job | attempt: 19})
      assert_receive {:webhook_request, _, _, _}
      refute_enqueued(worker: DeliveryFailureEmail)
      last = %{job | attempt: 20}
      assert {:error, _} = SubmissionIntegrations.perform(last)
      assert_receive {:webhook_request, _, _, _}
      failed = Repo.get_by!(Delivery, submission_id: submission.id)
      assert Delivery.state(failed) == "failed"
      assert failed.error_code == "retries_exhausted"
      assert failed.response_status == 502
      assert failed.last_failure_at == failed.failed_at
      assert failed.last_attempt_at == failed.failed_at
      assert failed.attempts == 2

      assert :ok = SubmissionIntegrations.perform(last)
      refute_received {:webhook_request, _, _, _}
      assert Repo.reload!(failed) == failed
      assert [alert] = all_enqueued(worker: DeliveryFailureEmail)
      assert alert.args["integration_id"] == integration.id
      assert alert.args["delivery_id"] == failed.id
      assert alert.args["deletion_generation"] == 0

      Repo.delete!(integration, log: false)
      retained = Repo.reload!(failed)
      assert is_nil(retained.form_integration_id)
      assert retained.destination_label == "hooks.vendor.com"
      assert Delivery.state(retained) == "failed"
    end)
  end

  test "an outstanding webhook retry cannot resume after a delete and restore", %{
    job: job,
    submission: submission
  } do
    form = submission.form
    job = %{job | args: Map.put(job.args, "deletion_generation", 0)}
    Application.put_env(:form_delegate, :webhook_test_response, {:ok, 503})
    assert {:error, _} = SubmissionIntegrations.perform(job)
    assert_receive {:webhook_request, _, _, _}
    receipt = Repo.get_by!(Delivery, submission_id: submission.id)

    Oban.Testing.with_testing_mode(:manual, fn ->
      assert {:ok, _} = Forms.delete_form(form.team, form)
      assert {:ok, _} = Forms.restore_form(form.team, form.id, 1)
    end)

    Application.put_env(:form_delegate, :webhook_test_response, {:ok, 204})
    assert :ok = SubmissionIntegrations.perform(job)
    refute_receive {:webhook_request, _, _, _}
    assert Repo.reload!(receipt) == receipt
  end

  test "failed webhook retries, writes receipts, and never repeats known success", %{
    job: job,
    submission: submission
  } do
    Application.put_env(:form_delegate, :webhook_test_response, {:ok, 503})
    assert {:error, {:provider_delivery_failed, _}} = SubmissionIntegrations.perform(job)
    assert_receive {:webhook_request, _, _, _}
    receipt = Repo.get_by!(Delivery, submission_id: submission.id)
    assert receipt.attempts == 1 and receipt.delivered_at == nil
    assert receipt.last_error == "provider_delivery_failed"
    Application.put_env(:form_delegate, :webhook_test_response, {:ok, 204})
    assert :ok = SubmissionIntegrations.perform(job)
    assert_receive {:webhook_request, _, _, _}
    assert :ok = SubmissionIntegrations.perform(job)
    refute_receive {:webhook_request, _, _, _}
    receipt = Repo.reload!(receipt)
    assert receipt.attempts == 2 and not is_nil(receipt.delivered_at)
    assert receipt.last_error == nil
    assert receipt.response_status == 204
    assert receipt.last_attempt_at == receipt.delivered_at
    assert is_nil(receipt.error_code)
  end

  test "email continues alongside a failing webhook and its success is not replayed", %{
    job: job,
    submission: submission
  } do
    previous = Application.fetch_env(:form_delegate, :email_provider_http_client)
    Application.put_env(:form_delegate, :email_provider_http_client, EmailHTTP)

    on_exit(fn ->
      case previous do
        {:ok, value} -> Application.put_env(:form_delegate, :email_provider_http_client, value)
        :error -> Application.delete_env(:form_delegate, :email_provider_http_client)
      end
    end)

    email =
      Repo.insert!(
        %FormDelegate.Integrations.EmailIntegration{
          form_id: submission.form_id,
          integration_type: :email,
          enabled: true,
          email_provider: :postmark,
          email_provider_status: :verified,
          email_provider_config: %{"from_address" => "sender@vendor.com"},
          email_provider_secrets: %{"server_token" => "synthetic"}
        },
        log: false
      )

    insert(:email_integration_recipient,
      form_integration_id: email.id,
      type: "to",
      email: "receiver@vendor.com"
    )

    Application.put_env(:form_delegate, :webhook_test_response, {:ok, 503})
    assert {:error, _} = SubmissionIntegrations.perform(job)
    assert_receive :email_delivered
    assert_receive {:webhook_request, _, _, _}
    Application.put_env(:form_delegate, :webhook_test_response, {:ok, 204})
    assert :ok = SubmissionIntegrations.perform(job)
    assert_receive {:webhook_request, _, _, _}
    refute_receive :email_delivered
  end

  test "moderation holds delivery and approval releases unfinished delivery", %{
    job: job,
    submission: submission
  } do
    for status <- [:pending, :review, :spam] do
      submission |> Ecto.Changeset.change(moderation_status: status) |> Repo.update!()
      assert :ok = SubmissionIntegrations.perform(job)
      refute_receive {:webhook_request, _, _, _}
    end

    assert Repo.aggregate(Delivery, :count) == 0
    assert {:ok, _} = Moderation.review(submission, :approved, submission.form.user.id)
    assert_receive {:webhook_request, _, _, _}
    assert :ok = SubmissionIntegrations.perform(job)
    refute_receive {:webhook_request, _, _, _}
  end

  test "disabled and removed endpoints are not contacted", %{
    job: job,
    integration: integration
  } do
    integration |> Ecto.Changeset.change(enabled: false) |> Repo.update!(log: false)
    assert :ok = SubmissionIntegrations.perform(job)
    refute_receive {:webhook_request, _, _, _}
    Repo.delete!(integration, log: false)
    assert :ok = SubmissionIntegrations.perform(job)
    refute_receive {:webhook_request, _, _, _}
  end

  test "one unsafe DNS answer fails delivery without a request", %{
    job: job,
    submission: submission
  } do
    Application.put_env(
      :form_delegate,
      :webhook_test_addresses,
      {:ok, [{93, 184, 215, 14}, {169, 254, 169, 254}]}
    )

    Oban.Testing.with_testing_mode(:manual, fn ->
      assert :ok = SubmissionIntegrations.perform(%{job | attempt: 1})
      assert_received {:resolved, "hooks.vendor.com"}
      refute_received {:webhook_request, _, _, _}
      failed = assert_permanent_failure(submission, "unsafe_destination", nil, 1)

      Application.put_env(:form_delegate, :webhook_test_addresses, {:ok, [{93, 184, 215, 14}]})
      assert :ok = SubmissionIntegrations.perform(%{job | attempt: 2})
      refute_received {:resolved, _}
      refute_received {:webhook_request, _, _, _}
      assert Repo.reload!(failed) == failed
    end)
  end

  defp assert_permanent_failure(submission, code, status, attempts) do
    receipt = Repo.get_by!(Delivery, submission_id: submission.id)
    assert Delivery.state(receipt) == "failed"
    assert receipt.integration_type == "webhook"
    assert receipt.attempts == attempts
    assert receipt.last_error == "provider_permanent_failure"
    assert receipt.error_code == code
    assert receipt.response_status == status
    assert receipt.last_failure_at == receipt.failed_at
    assert receipt.last_attempt_at == receipt.failed_at
    assert receipt.destination_label == "hooks.vendor.com"
    refute inspect(receipt) =~ "private"

    assert [alert] = all_enqueued(worker: DeliveryFailureEmail)
    assert alert.args["state"] == "failed"
    assert alert.args["integration_id"] == receipt.form_integration_id
    assert alert.args["delivery_id"] == receipt.id
    refute inspect(alert.args) =~ "private"
    receipt
  end
end
