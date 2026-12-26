defmodule FormDelegate.Jobs.SubmissionIntegrations do
  @moduledoc "Deliver each integration with durable receipts and retryable failures."
  use Oban.Worker, queue: :submission_integrations
  import Ecto.Query
  alias Ecto.Changeset

  alias FormDelegate.Integrations.{
    EmailDispatcher,
    EmailIntegration,
    WebhookDispatcher,
    WebhookIntegration
  }

  alias FormDelegate.{Repo, Submissions}
  alias FormDelegate.Submissions.{Delivery, Moderation}
  alias FormDelegateWeb.Mailers.NewSubmissionMailer
  require Logger

  @job_timeout_ms 120_000

  @impl Oban.Worker
  def timeout(_job), do: @job_timeout_ms

  @impl Oban.Worker
  def perform(%Oban.Job{args: %{"submission_id" => submission_id} = args}) do
    # Jobs queued before form deletion was introduced belong to generation zero.
    generation = Map.get(args, "deletion_generation", 0)

    case Moderation.prepare_delivery(submission_id, generation) do
      {:ok, {:deliver, submission}} ->
        deliver_integrations(submission, generation)

      {:ok, :held} ->
        :ok

      {:error, reason} ->
        {:error, reason}
    end
  end

  defp deliver_integrations(submission, generation) do
    (submission.form.email_integrations ++ submission.form.webhook_integrations)
    |> Enum.filter(& &1.enabled)
    |> Enum.sort_by(& &1.id)
    |> Enum.reduce_while(:ok, fn integration, result ->
      delivery_result(deliver_once(submission.id, generation, integration), result)
    end)
  end

  defp delivery_result(:ok, result), do: {:cont, result}
  defp delivery_result(:held, _result), do: {:halt, :ok}

  defp delivery_result({:error, _} = error, _result), do: {:cont, error}

  defp deliver_once(submission_id, generation, integration) do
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
            deliver_current_integration(submission_id, integration)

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

  defp deliver_current_integration(submission_id, integration) do
    case current_integration(integration) do
      nil -> :ok
      current -> deliver_unless_completed(submission_id, current)
    end
  end

  defp deliver_unless_completed(submission_id, integration) do
    receipt =
      Repo.get_by(Delivery, submission_id: submission_id, form_integration_id: integration.id) ||
        Repo.insert!(%Delivery{submission_id: submission_id, form_integration_id: integration.id})

    if receipt.delivered_at || receipt.failed_at,
      do: :ok,
      else: attempt_delivery(Submissions.get_submission!(submission_id), integration, receipt)
  end

  defp current_integration(%WebhookIntegration{} = integration) do
    Repo.one(
      from i in WebhookIntegration,
        where:
          i.id == ^integration.id and i.form_id == ^integration.form_id and
            i.integration_type == :webhook and i.enabled == true,
        lock: "FOR SHARE"
    )
  end

  defp current_integration(%EmailIntegration{} = integration) do
    Repo.one(
      from i in EmailIntegration,
        where:
          i.id == ^integration.id and i.form_id == ^integration.form_id and
            i.integration_type == :email and i.enabled == true,
        lock: "FOR SHARE"
    )
    |> case do
      nil -> nil
      current -> Repo.preload(current, :email_integration_recipients)
    end
  end

  defp attempt_delivery(submission, integration, receipt) do
    case dispatch(integration, submission) do
      {:ok, result} ->
        receipt
        |> Changeset.change(
          attempts: receipt.attempts + 1,
          delivered_at: DateTime.utc_now(),
          last_error: nil,
          provider_message_id: Map.get(result, :id)
        )
        |> Repo.update!()

        :ok

      {:error, {:permanent, _reason}} ->
        receipt
        |> Changeset.change(
          attempts: receipt.attempts + 1,
          failed_at: DateTime.utc_now(),
          last_error: "provider_permanent_failure"
        )
        |> Repo.update!()

        :ok

      {:error, _reason} ->
        receipt
        |> Changeset.change(
          attempts: receipt.attempts + 1,
          last_error: "provider_delivery_failed"
        )
        |> Repo.update!()

        Logger.warning(
          "FD: Integration delivery failed integration_id=#{integration.id}; retry required"
        )

        {:error, {:provider_delivery_failed, integration.id}}
    end
  end

  defp dispatch(%WebhookIntegration{} = integration, submission) do
    case WebhookDispatcher.deliver(integration, submission) do
      :ok -> {:ok, %{}}
      error -> error
    end
  end

  defp dispatch(%EmailIntegration{} = integration, submission) do
    email = submission_email(integration, submission)

    case EmailDispatcher.deliver_submission_email(integration, email) do
      {:ok, result} -> {:ok, result}
      {:error, _reason} = error -> error
    end
  end

  defp submission_email(integration, submission) do
    recipients =
      Enum.group_by(integration.email_integration_recipients, & &1.type, &{&1.name, &1.email})

    NewSubmissionMailer.new_submission_email(submission, recipients)
  end
end
