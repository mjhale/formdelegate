defmodule FormDelegate.Jobs.SubmissionIntegrations do
  @moduledoc "Deliver each integration with durable receipts and retryable failures."
  use Oban.Worker, queue: :submission_integrations, max_attempts: 20
  import Ecto.Query
  alias Ecto.Changeset

  alias FormDelegate.Integrations.{
    EmailDispatcher,
    EmailIntegration,
    WebhookDispatcher,
    WebhookIntegration
  }

  alias FormDelegate.{Repo, Submissions}
  alias FormDelegate.Jobs.DeliveryFailureEmail
  alias FormDelegate.Submissions.{Delivery, Moderation}
  alias FormDelegateWeb.Mailers.NewSubmissionMailer
  require Logger

  @job_timeout_ms 120_000
  @warning_attempt 3

  @impl Oban.Worker
  def timeout(_job), do: @job_timeout_ms

  @impl Oban.Worker
  def perform(%Oban.Job{args: %{"submission_id" => submission_id} = args} = job)
      when is_binary(submission_id) do
    # Jobs queued before form deletion was introduced belong to generation zero.
    generation = args["deletion_generation"] || 0

    case Moderation.prepare_delivery(submission_id, generation) do
      {:ok, {:deliver, submission}} ->
        deliver_integrations(submission, job)

      {:ok, :held} ->
        :ok

      {:error, reason} ->
        {:error, reason}
    end
  end

  def perform(%Oban.Job{}), do: :ok

  defp deliver_integrations(submission, job) do
    (submission.form.email_integrations ++ submission.form.webhook_integrations)
    |> Enum.filter(&target?(&1, job.args))
    |> Enum.sort_by(& &1.id)
    |> Enum.reduce_while(:ok, fn integration, result ->
      delivery_result(deliver_once(submission, integration, job), result)
    end)
  end

  defp target?(integration, %{
         "form_id" => form_id,
         "deletion_generation" => generation,
         "integration_id" => id,
         "delivery_id" => delivery_id,
         "retry_token" => token
       })
       when is_integer(generation) and is_integer(delivery_id) and is_binary(token),
       do: integration.id == id and integration.form_id == form_id

  # A partial retry must never fall through to the legacy all-destinations job.
  defp target?(_, args)
       when is_map_key(args, "integration_id") or is_map_key(args, "delivery_id") or
              is_map_key(args, "retry_token"),
       do: false

  defp target?(integration, args) do
    ids = args["integration_ids"]

    (is_nil(args["form_id"]) or args["form_id"] == integration.form_id) and
      (is_nil(ids) or (is_list(ids) and integration.id in ids))
  end

  defp delivery_result(:ok, result), do: {:cont, result}
  defp delivery_result(:held, _result), do: {:halt, :ok}

  defp delivery_result({:error, _} = error, _result), do: {:cont, error}

  defp deliver_once(submission, integration, job) do
    submission_id = submission.id
    generation = submission.form.deletion_generation

    # Serialize each attempt with owner moderation and other workers. Successful
    # integrations commit independently, so a later failure does not replay them.
    # A provider success followed by a DB/process crash can still be ambiguous;
    # Resend keys help for 24 hours; retries after that window can duplicate mail.
    Repo.transaction(
      fn ->
        # A lifecycle transition locks the form FOR UPDATE. Hold a key-share
        # lock through dispatch so it waits for this attempt, while a new
        # submission can still increment the form's count.
        submission =
          Repo.one(
            from [s, form] in Submissions.visible_query(),
              where: s.id == ^submission_id and form.deletion_generation == ^generation,
              lock: fragment("FOR UPDATE OF ? FOR KEY SHARE OF ?", s, form)
          )

        cond do
          # Deleted between integrations: stop without delivering the rest.
          is_nil(submission) ->
            :held

          Moderation.delivery_allowed?(submission) ->
            deliver_current_integration(submission_id, generation, integration, job)

          true ->
            submission |> Changeset.change(integrations_enqueued_at: nil) |> Repo.update!()
            :held
        end
      end,
      # Provider calls must not outlive the connection checkout and then lose a
      # successful receipt. Oban bounds the whole job before this deadline.
      timeout: @job_timeout_ms + 30_000
    )
    |> case do
      {:ok, result} -> result
      {:error, reason} -> {:error, reason}
    end
  end

  defp deliver_current_integration(submission_id, generation, integration, job) do
    with %{} = current <- current_integration(integration),
         %Delivery{
           delivered_at: nil,
           failed_at: nil,
           interrupted: false,
           deletion_generation: ^generation
         } = receipt <-
           current_receipt(submission_id, generation, current, job.args),
         true <- receipt.retry_token == (job.args["retry_token"] || job.args["reservation_token"]),
         true <- is_nil(job.args["delivery_id"]) or receipt.id == job.args["delivery_id"] do
      if current.enabled do
        attempt_delivery(Submissions.get_submission!(submission_id), current, receipt, job)
      else
        Moderation.interrupt_disabled(receipt)
      end
    else
      _ -> :ok
    end
  end

  defp current_receipt(submission_id, generation, integration, args) do
    receipt =
      Repo.get_by(Delivery, submission_id: submission_id, form_integration_id: integration.id)

    # Only legacy jobs predate pending receipts. Never recreate a missing retry target.
    if is_nil(receipt) and integration.enabled and is_nil(args["integration_ids"]) and
         is_nil(args["delivery_id"]) do
      Repo.insert!(%Delivery{
        submission_id: submission_id,
        form_integration_id: integration.id,
        deletion_generation: generation
      })
    else
      receipt
    end
  end

  defp current_integration(%WebhookIntegration{} = integration) do
    Repo.one(
      from i in WebhookIntegration,
        where:
          i.id == ^integration.id and i.form_id == ^integration.form_id and
            i.integration_type == :webhook,
        lock: "FOR SHARE"
    )
  end

  defp current_integration(%EmailIntegration{} = integration) do
    Repo.one(
      from i in EmailIntegration,
        where:
          i.id == ^integration.id and i.form_id == ^integration.form_id and
            i.integration_type == :email,
        lock: "FOR SHARE"
    )
    |> case do
      nil -> nil
      current -> Repo.preload(current, :email_integration_recipients)
    end
  end

  defp attempt_delivery(submission, integration, receipt, job) do
    outcome = dispatch(integration, submission)
    now = DateTime.utc_now()

    attempt =
      receipt
      |> Changeset.change(Delivery.snapshot(integration))
      |> Changeset.change(attempts: receipt.attempts + 1, last_attempt_at: now)

    case outcome do
      {:ok, result} ->
        attempt
        |> Changeset.change(
          delivered_at: now,
          last_error: nil,
          error_code: nil,
          response_status: result[:response_status],
          retry_token: nil,
          provider_message_id: Map.get(result, :id)
        )
        |> Repo.update!()

        :ok

      {:error, {kind, code, status}} ->
        permanent? = kind == :permanent
        exhausted? = (job.attempt || 0) >= (job.max_attempts || __opts__()[:max_attempts])

        last_error =
          if permanent?, do: "provider_permanent_failure", else: "provider_delivery_failed"

        failure = Changeset.change(attempt, last_error: last_error, response_status: status)

        if permanent? or exhausted? do
          failure
          |> Changeset.change(
            failed_at: now,
            last_failure_at: now,
            error_code: if(permanent?, do: code, else: "retries_exhausted"),
            retry_token: nil
          )
          |> Repo.update!()
          |> DeliveryFailureEmail.enqueue!()
        else
          receipt = failure |> Changeset.change(error_code: code) |> Repo.update!()

          if failures_in_run(receipt, job) == @warning_attempt,
            do: DeliveryFailureEmail.enqueue!(receipt)

          Logger.warning(
            "FD: Integration delivery failed integration_id=#{integration.id}; retry required"
          )
        end

        if permanent?, do: :ok, else: {:error, {:provider_delivery_failed, integration.id}}
    end
  end

  # An earlier destination can time out before this one is reached. Count
  # only attempts recorded on this receipt since the current reservation.
  defp failures_in_run(receipt, job) do
    case get_in(job.args, ["starting_attempts", receipt.form_integration_id]) do
      # Older jobs lack a starting count. Only reserved jobs can have prior runs.
      nil when is_nil(receipt.retry_token) -> receipt.attempts
      nil -> job.attempt
      starting_attempts -> receipt.attempts - starting_attempts
    end
  end

  defp dispatch(%WebhookIntegration{} = integration, submission) do
    WebhookDispatcher.deliver(integration, submission)
  end

  defp dispatch(%EmailIntegration{} = integration, submission) do
    EmailDispatcher.deliver_submission_email(
      integration,
      submission_email(integration, submission)
    )
  end

  defp submission_email(integration, submission) do
    recipients =
      Enum.group_by(integration.email_integration_recipients, & &1.type, &{&1.name, &1.email})

    NewSubmissionMailer.new_submission_email(submission, recipients)
  end
end
