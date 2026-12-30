defmodule FormDelegate.Jobs.SubmissionIntegrationsTest do
  use FormDelegate.DataCase
  use Oban.Testing, repo: FormDelegate.Repo

  # Mirrors @warning_attempt in SubmissionIntegrations.
  @warning_attempt 9

  import FormDelegate.Factory

  alias FormDelegate.{Forms, Repo, Submissions}
  alias FormDelegate.Integrations.EmailIntegration
  alias FormDelegate.Jobs.{DeliveryFailureEmail, SubmissionIntegrations}
  alias FormDelegate.Submissions.{Delivery, Moderation}

  defmodule LocalHTTP do
    def post(_url, _headers, body) do
      send(self(), {:attempt, body["From"]})
      if callback = Process.delete(:on_first_attempt), do: callback.()

      if (body["From"] == "second@example.test" and Process.get(:fail_second, false)) or
           body["From"] == Process.get(:fail_sender),
         do: {:error, :synthetic_failure},
         else: Process.get(:provider_response, {:ok, 200, %{}})
    end
  end

  setup do
    previous = Application.get_env(:form_delegate, :email_provider_http_client)
    Application.put_env(:form_delegate, :email_provider_http_client, LocalHTTP)

    on_exit(fn ->
      if previous,
        do: Application.put_env(:form_delegate, :email_provider_http_client, previous),
        else: Application.delete_env(:form_delegate, :email_provider_http_client)
    end)

    form = insert(:form)

    for {id, sender} <- [
          {"00000000-0000-4000-8000-000000000001", "first@example.test"},
          {"00000000-0000-4000-8000-000000000002", "second@example.test"}
        ] do
      integration =
        Repo.insert!(%EmailIntegration{
          id: id,
          form_id: form.id,
          enabled: true,
          integration_type: :email,
          email_provider: :postmark,
          email_provider_status: :verified,
          email_provider_config: %{"from_address" => sender},
          email_provider_secrets: %{"server_token" => "synthetic"}
        })

      insert(:email_integration_recipient,
        form_integration_id: integration.id,
        email: "synthetic@example.test",
        type: "to"
      )
    end

    s =
      insert(:submission,
        form: form,
        moderation_status: :accepted,
        integrations_enqueued_at: DateTime.utc_now()
      )

    {:ok, submission: s, job: %Oban.Job{args: %{"submission_id" => s.id}}}
  end

  test "approval reserves enabled destinations and a retry cannot pick up a new one", %{
    submission: submission
  } do
    [first, second] = Repo.all(from i in EmailIntegration, order_by: i.id)
    disabled = Repo.update!(change(second, enabled: false))
    held = insert(:submission, form: submission.form, moderation_status: :review)

    Oban.Testing.with_testing_mode(:manual, fn ->
      assert {:ok, _} = Moderation.review(held, :approved, submission.form.user_id)
      assert [job] = all_enqueued(worker: SubmissionIntegrations)
      assert job.args["integration_ids"] == [first.id]
      assert [receipt] = Repo.all(Delivery)
      assert receipt.submission_id == held.id
      assert receipt.form_integration_id == first.id
      assert receipt.integration_type == "email"
      assert receipt.destination_label == "Postmark"
      assert receipt.attempts == 0
      assert is_nil(receipt.last_attempt_at)
      assert Delivery.state(receipt) == "pending"

      Process.put(:fail_sender, "first@example.test")
      assert {:error, _} = SubmissionIntegrations.perform(job)
      assert_received {:attempt, "first@example.test"}
      Repo.update!(change(disabled, enabled: true))
      Process.delete(:fail_sender)
      assert :ok = SubmissionIntegrations.perform(job)
      assert_received {:attempt, "first@example.test"}
      refute_received {:attempt, _}
      assert Repo.aggregate(Delivery, :count) == 1
      assert Repo.reload!(receipt).delivered_at
    end)
  end

  test "re-enabling does not send, but a fresh approval resumes only the interrupted destination",
       %{submission: s} do
    fresh = insert(:submission, form: s.form, moderation_status: :review)

    Oban.Testing.with_testing_mode(:manual, fn ->
      assert {:ok, _} = Moderation.review(fresh, :approved, s.form.user_id)
      assert [job] = all_enqueued(worker: SubmissionIntegrations)
      [first, _] = Repo.all(from i in EmailIntegration, order_by: i.id)
      disabled = Repo.update!(change(first, enabled: false))
      Process.put(:fail_second, true)
      assert {:error, _} = SubmissionIntegrations.perform(job)
      assert_received {:attempt, "second@example.test"}
      receipt = Repo.get_by!(Delivery, form_integration_id: first.id)
      assert receipt.interrupted
      assert receipt.deletion_generation == 0
      assert receipt.attempts == 0
      Repo.update!(change(disabled, enabled: true))
      assert {:error, _} = SubmissionIntegrations.perform(job)
      assert_received {:attempt, "second@example.test"}
      refute_received {:attempt, _}
      assert Repo.reload!(receipt) == receipt

      assert {:ok, held} = Moderation.review(fresh, :spam, s.form.user_id)
      assert {:ok, approved} = Moderation.review(held, :approved, s.form.user_id)
      assert {:ok, _} = Moderation.review(approved, :approved, s.form.user_id)

      assert [resumed] =
               Enum.reject(all_enqueued(worker: SubmissionIntegrations), &(&1.id == job.id))

      assert resumed.args["integration_ids"] == [first.id]
      refute Repo.reload!(receipt).interrupted

      # The older batch still lists both IDs. Its last attempt must not
      # consume the destination now reserved by the new approval.
      Process.delete(:fail_second)
      Process.put(:fail_sender, "first@example.test")
      assert :ok = SubmissionIntegrations.perform(%{job | attempt: job.max_attempts})
      assert_received {:attempt, "second@example.test"}
      refute_received {:attempt, _}
      assert Repo.reload!(receipt).attempts == 0

      Process.delete(:fail_sender)
      assert :ok = SubmissionIntegrations.perform(resumed)
      assert_received {:attempt, "first@example.test"}
      assert Repo.reload!(receipt).delivered_at
      refute_received {:attempt, _}
      refute_enqueued(worker: DeliveryFailureEmail)
    end)
  end

  test "approval cannot revive interrupted work from before form deletion", %{submission: s} do
    [first, _] = Repo.all(from i in EmailIntegration, order_by: i.id)

    receipt =
      Repo.insert!(%Delivery{
        submission_id: s.id,
        form_integration_id: first.id,
        interrupted: true,
        deletion_generation: 0
      })

    Oban.Testing.with_testing_mode(:manual, fn ->
      assert {:ok, held} = Moderation.review(s, :spam, s.form.user_id)
      assert {:ok, _} = Forms.delete_form(s.form.team, s.form)
      assert {:ok, restored} = Forms.restore_form(s.form.team, s.form.id, 1)
      assert {:ok, _} = Moderation.review(%{held | form: restored}, :approved, s.form.user_id)
      assert Repo.reload!(receipt) == receipt
      refute_enqueued(worker: SubmissionIntegrations)
      refute_received {:attempt, _}
    end)
  end

  test "only the matching manual job can attempt the reserved receipt", %{submission: s} do
    {job, receipt} = retry_job(s)
    args = job.args
    old = %{"submission_id" => s.id, "integration_ids" => [receipt.form_integration_id]}

    for invalid <- [
          old,
          Map.delete(args, "retry_token"),
          Map.put(args, "retry_token", Ecto.UUID.generate()),
          Map.put(args, "delivery_id", receipt.id + 1),
          Map.put(args, "form_id", Ecto.UUID.generate()),
          Map.put(args, "deletion_generation", 1)
        ] do
      assert :ok = SubmissionIntegrations.perform(%{job | args: invalid})
    end

    refute_received {:attempt, _}
    assert Repo.reload!(receipt) == receipt
    Process.put(:fail_sender, "first@example.test")
    assert {:error, _} = SubmissionIntegrations.perform(job)
    assert_received {:attempt, "first@example.test"}
    retrying = Repo.reload!(receipt)
    assert retrying.retry_token == receipt.retry_token
    assert retrying.attempts == 21
    assert is_nil(retrying.failed_at)
    assert :ok = SubmissionIntegrations.perform(%{job | args: old})
    refute_received {:attempt, _}
    Process.delete(:fail_sender)
    assert :ok = SubmissionIntegrations.perform(job)
    assert_received {:attempt, "first@example.test"}
    assert :ok = SubmissionIntegrations.perform(job)
    refute_received {:attempt, _}
    assert [delivered] = Repo.all(Delivery)
    assert delivered.delivered_at
    assert delivered.attempts == 22
    assert delivered.last_failure_at == receipt.last_failure_at
    assert is_nil(delivered.retry_token)
    assert is_nil(delivered.error_code)

    Repo.delete!(delivered)
    assert :ok = SubmissionIntegrations.perform(job)
    refute_received {:attempt, _}
    assert Repo.all(Delivery) == []
  end

  test "disabling a manual retry restores its prior failure without an attempt or alert", %{
    submission: s
  } do
    {job, receipt} = retry_job(s)
    first = Repo.get!(EmailIntegration, receipt.form_integration_id)
    Repo.update!(change(first, enabled: false))

    Oban.Testing.with_testing_mode(:manual, fn ->
      assert :ok = SubmissionIntegrations.perform(job)
      refute_received {:attempt, _}
      failed = Repo.reload!(receipt)
      assert failed.failed_at == receipt.last_failure_at
      assert failed.attempts == receipt.attempts
      assert is_nil(failed.retry_token)
      refute_enqueued(worker: DeliveryFailureEmail)
    end)
  end

  test "email records safe categories without HTTP status or provider text", %{job: job} do
    for {response, category} <- [
          {{:ok, 401, %{"message" => "private"}}, "auth"},
          {{:ok, 422, %{"message" => "private"}}, "rejected"},
          {{:error, :timeout}, "timeout"},
          {{:error, :nxdomain}, "dns"},
          {{:error, "private"}, "connection"}
        ] do
      Process.put(:provider_response, response)
      assert {:error, _} = SubmissionIntegrations.perform(job)
      assert [_, _] = receipts = Repo.all(Delivery)

      for receipt <- receipts do
        assert receipt.error_code == category
        assert is_nil(receipt.response_status)
        assert is_nil(receipt.last_failure_at)
        refute inspect(receipt) =~ "private"
      end
    end
  end

  test "approval restores a prior failure when an interrupted retry was disabled on hold", %{
    submission: s
  } do
    {job, receipt} = retry_job(s)
    [first, second] = Repo.all(from i in EmailIntegration, order_by: i.id)

    Oban.Testing.with_testing_mode(:manual, fn ->
      assert {:ok, held} = Moderation.review(s, :spam, s.form.user_id)
      assert :ok = SubmissionIntegrations.perform(job)
      assert is_nil(Repo.reload!(s).integrations_enqueued_at)
      disabled = Repo.update!(change(first, enabled: false))
      assert {:ok, _} = Moderation.review(held, :approved, s.form.user_id)
      assert [approval] = all_enqueued(worker: SubmissionIntegrations)
      assert approval.args["integration_ids"] == [second.id]
      assert Repo.reload!(receipt).failed_at == receipt.last_failure_at
      Repo.update!(change(disabled, enabled: true))
      assert :ok = SubmissionIntegrations.perform(approval)
      assert_received {:attempt, "second@example.test"}
      refute_received {:attempt, _}
      refute_enqueued(worker: DeliveryFailureEmail)
    end)
  end

  test "deletion drops queued mail permanently and new approvals use the restored generation", %{
    job: legacy_job,
    submission: submission
  } do
    form = submission.form
    queued = %{legacy_job | args: Map.put(legacy_job.args, "deletion_generation", 0)}

    Oban.Testing.with_testing_mode(:manual, fn ->
      assert {:ok, _} = Forms.delete_form(form.team, form)
      assert :ok = SubmissionIntegrations.perform(queued)
      assert {:error, :not_found} = Moderation.review(submission, :approved, form.user_id)
      refute_enqueued(worker: SubmissionIntegrations)
      assert {:ok, restored} = Forms.restore_form(form.team, form.id, 1)
      assert :ok = SubmissionIntegrations.perform(queued)
      assert :ok = SubmissionIntegrations.perform(legacy_job)
      refute_received {:attempt, _}
      assert Repo.aggregate(Delivery, :count) == 0

      assert Repo.reload!(submission).integrations_enqueued_at ==
               submission.integrations_enqueued_at

      fresh = insert(:submission, form: restored, moderation_status: :review)
      assert {:ok, _} = Moderation.review(fresh, :approved, form.user_id)
      assert [job] = all_enqueued(worker: SubmissionIntegrations)
      assert job.args["submission_id"] == fresh.id
      assert job.args["deletion_generation"] == 1
      assert :ok = SubmissionIntegrations.perform(job)
      assert_received {:attempt, "first@example.test"}
      assert_received {:attempt, "second@example.test"}
    end)
  end

  test "a deletion and restore between providers drops the next attempt and retains the receipt",
       %{job: job, submission: submission} do
    form = submission.form

    Oban.Testing.with_testing_mode(:manual, fn ->
      # Change the generation during the first simulated provider call so
      # the next attempt must reload it even though the form is active.
      Process.put(:on_first_attempt, fn ->
        assert {:ok, _} = Forms.delete_form(form.team, form)
        assert {:ok, _} = Forms.restore_form(form.team, form.id, 1)
      end)

      assert :ok = SubmissionIntegrations.perform(job)
      assert_received {:attempt, "first@example.test"}
      refute_received {:attempt, _}
      assert :ok = SubmissionIntegrations.perform(job)
      refute_received {:attempt, _}
      assert [receipt] = Repo.all(Delivery)
      assert receipt.delivered_at
      assert receipt.attempts == 1
    end)
  end

  test "only the ninth consecutive retryable failure in a reserved batch warns", %{submission: s} do
    held = insert(:submission, form: s.form, moderation_status: :review)

    Oban.Testing.with_testing_mode(:manual, fn ->
      assert {:ok, _} = Moderation.review(held, :approved, s.form.user_id)
    end)

    assert [job] = all_enqueued(worker: SubmissionIntegrations)
    assert job.args["reservation_token"]
    assert_warns_once(job, @warning_attempt)
  end

  test "a resumed batch counts only failures recorded in this reservation", %{submission: s} do
    [first, _] = Repo.all(from i in EmailIntegration, order_by: i.id)
    held = insert(:submission, form: s.form, moderation_status: :review)

    receipt =
      Repo.insert!(%Delivery{
        submission_id: held.id,
        form_integration_id: first.id,
        attempts: 2,
        interrupted: true
      })

    Oban.Testing.with_testing_mode(:manual, fn ->
      assert {:ok, _} = Moderation.review(held, :approved, s.form.user_id)
    end)

    assert [job] = all_enqueued(worker: SubmissionIntegrations)
    assert job.args["starting_attempts"][first.id] == receipt.attempts
    # Execution one ended before this destination recorded an attempt.
    assert_warns_once(job, receipt.attempts + @warning_attempt, 2)
  end

  test "a legacy job counts only failures of a destination enabled partway through", %{job: job} do
    [_, second] = Repo.all(from i in EmailIntegration, order_by: i.id)
    disabled = Repo.update!(change(second, enabled: false))

    Oban.Testing.with_testing_mode(:manual, fn ->
      fail_twice(job)
      Repo.update!(change(disabled, enabled: true))
      Process.delete(:fail_sender)
      Process.put(:fail_second, true)

      for attempt <- 3..(@warning_attempt + 1) do
        assert {:error, _} = SubmissionIntegrations.perform(%{job | attempt: attempt})
        refute_enqueued(worker: DeliveryFailureEmail)
      end

      assert {:error, _} =
               SubmissionIntegrations.perform(%{job | attempt: @warning_attempt + 2})

      assert [alert] = all_enqueued(worker: DeliveryFailureEmail)
      assert alert.args["integration_id"] == second.id
      assert alert.args["state"] == "retrying"
      assert Repo.get!(Delivery, alert.args["delivery_id"]).attempts == @warning_attempt
    end)
  end

  test "a manual retry queued without a starting count still warns on its ninth failure", %{
    submission: s
  } do
    {job, receipt} = retry_job(s)
    assert_warns_once(job, receipt.attempts + @warning_attempt)
  end

  test "a permanent failure on attempt three enqueues only a terminal alert", %{job: job} do
    Oban.Testing.with_testing_mode(:manual, fn ->
      fail_twice(job)
      [first, _] = Repo.all(from i in EmailIntegration, order_by: i.id)
      Repo.update!(change(first, email_provider: :resend, email_provider_secrets: %{}))

      assert :ok = SubmissionIntegrations.perform(%{job | attempt: 3})
      assert [alert] = all_enqueued(worker: DeliveryFailureEmail)
      assert alert.args["state"] == "failed"

      assert Repo.get!(Delivery, alert.args["delivery_id"]).last_error ==
               "provider_permanent_failure"
    end)
  end

  test "exhausting retries on attempt three enqueues only a terminal alert", %{job: job} do
    Oban.Testing.with_testing_mode(:manual, fn ->
      job = %{job | max_attempts: 3}
      fail_twice(job)
      assert {:error, _} = SubmissionIntegrations.perform(%{job | attempt: 3})
      assert [alert] = all_enqueued(worker: DeliveryFailureEmail)
      assert alert.args["state"] == "failed"
      assert Repo.get!(Delivery, alert.args["delivery_id"]).error_code == "retries_exhausted"
    end)
  end

  test "returns a retryable error and retries only failed integrations", %{
    job: job,
    submission: s
  } do
    Process.put(:fail_second, true)
    assert {:error, {:provider_delivery_failed, _}} = SubmissionIntegrations.perform(job)
    assert_receive {:attempt, "first@example.test"}
    assert_receive {:attempt, "second@example.test"}
    Process.put(:fail_second, false)
    assert :ok = SubmissionIntegrations.perform(job)
    refute_receive {:attempt, "first@example.test"}
    assert_receive {:attempt, "second@example.test"}
    assert :ok = SubmissionIntegrations.perform(job)
    refute_receive {:attempt, _}

    receipts =
      Repo.all(
        from d in Delivery, where: d.submission_id == ^s.id, order_by: d.form_integration_id
      )

    assert Enum.map(receipts, & &1.attempts) == [1, 2]
    assert Enum.all?(receipts, & &1.delivered_at)
    assert Enum.all?(receipts, &is_nil(&1.last_error))
  end

  test "marking a failed delivery as spam prevents retry and approval resumes only unfinished work",
       %{job: job, submission: s} do
    Process.put(:fail_second, true)
    assert {:error, _} = SubmissionIntegrations.perform(job)
    assert_receive {:attempt, "first@example.test"}
    assert_receive {:attempt, "second@example.test"}
    user_id = s.form.user.id
    assert {:ok, held} = Moderation.review(Submissions.get_submission!(s.id), :spam, user_id)
    assert :ok = SubmissionIntegrations.perform(job)
    refute_receive {:attempt, _}
    assert is_nil(Repo.reload!(s).integrations_enqueued_at)
    Process.put(:fail_second, false)
    assert {:ok, _} = Moderation.review(held, :approved, user_id)
    assert_receive {:attempt, "second@example.test"}
    refute_receive {:attempt, "first@example.test"}
  end

  test "a failing first integration does not prevent delivery to later integrations", %{job: job} do
    Process.put(:fail_sender, "first@example.test")
    assert {:error, _} = SubmissionIntegrations.perform(job)
    assert_receive {:attempt, "first@example.test"}
    assert_receive {:attempt, "second@example.test"}
    Process.delete(:fail_sender)
    assert :ok = SubmissionIntegrations.perform(job)
    assert_receive {:attempt, "first@example.test"}
    refute_receive {:attempt, "second@example.test"}
  end

  test "pending and review submissions never reach a provider", %{job: job, submission: s} do
    for status <- [:pending, :review, :spam] do
      s |> Ecto.Changeset.change(moderation_status: status) |> Repo.update!()
      assert :ok = SubmissionIntegrations.perform(job)
      refute_receive {:attempt, _}
    end

    assert Repo.aggregate(Delivery, :count) == 0
  end

  defp fail_twice(job, first_attempt \\ 1), do: fail_without_alert(job, first_attempt, 2)

  defp fail_without_alert(job, first_attempt, count) do
    Process.put(:fail_sender, "first@example.test")

    for attempt <- first_attempt..(first_attempt + count - 1) do
      assert {:error, _} = SubmissionIntegrations.perform(%{job | attempt: attempt})
      refute_enqueued(worker: DeliveryFailureEmail)
    end
  end

  defp assert_warns_once(job, expected_attempts, first_attempt \\ 1) do
    Oban.Testing.with_testing_mode(:manual, fn ->
      fail_without_alert(job, first_attempt, @warning_attempt - 1)
      warning_at = first_attempt + @warning_attempt - 1
      assert {:error, _} = SubmissionIntegrations.perform(%{job | attempt: warning_at})
      assert [alert] = all_enqueued(worker: DeliveryFailureEmail)
      assert alert.args["state"] == "retrying"
      receipt = Repo.get!(Delivery, alert.args["delivery_id"])
      assert receipt.attempts == expected_attempts
      assert Delivery.state(receipt) == "retrying"
      assert alert.args["retry_token"] == receipt.retry_token

      # Release uniqueness so an unwanted repeat alert would be visible.
      Repo.update!(change(alert, state: "cancelled"))
      assert {:error, _} = SubmissionIntegrations.perform(%{job | attempt: warning_at + 1})
      refute_enqueued(worker: DeliveryFailureEmail)
    end)
  end

  defp retry_job(submission) do
    [first, _] = Repo.all(from i in EmailIntegration, order_by: i.id)
    failure = DateTime.utc_now()

    receipt =
      Repo.insert!(%Delivery{
        submission_id: submission.id,
        form_integration_id: first.id,
        attempts: 20,
        last_failure_at: failure,
        last_attempt_at: failure,
        error_code: "retries_exhausted",
        retry_token: Ecto.UUID.generate()
      })

    args = %{
      "submission_id" => submission.id,
      "form_id" => submission.form_id,
      "deletion_generation" => 0,
      "integration_id" => first.id,
      "delivery_id" => receipt.id,
      "retry_token" => receipt.retry_token
    }

    {%Oban.Job{args: args, attempt: 1}, receipt}
  end
end
