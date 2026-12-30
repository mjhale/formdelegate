defmodule FormDelegate.Jobs.DeliveryFailureEmail do
  @moduledoc "Alerts a form's team to retrying and failed deliveries through platform mail."
  use Oban.Worker,
    queue: :mailer,
    max_attempts: 5,
    unique: [
      period: 3_600,
      # A queued warning must not absorb a terminal alert. The send limit
      # in lock_destination still applies across states and generations.
      keys: [:integration_id, :deletion_generation, :state],
      states: [:available, :scheduled, :executing, :retryable, :completed]
    ]

  import Ecto.Query
  alias FormDelegate.Integrations.FormIntegration
  alias FormDelegate.Memberships.Membership
  alias FormDelegate.{Repo, Submissions, Teams}
  alias FormDelegate.Submissions.Delivery
  alias FormDelegateWeb.MailService
  alias FormDelegateWeb.Mailers.DeliveryFailureMailer

  # Each recipient can take a full provider timeout. As in SubmissionIntegrations,
  # stop the worker before the connection expires and releases the row locks.
  @job_timeout_ms 120_000

  @impl Oban.Worker
  def timeout(_job), do: @job_timeout_ms

  def enqueue!(%Delivery{} = receipt) do
    state = Delivery.state(receipt)

    # Compare all arguments for warnings. If one delivery recovers, another
    # delivery or retry reservation may still need its own warning.
    opts = if state == "retrying", do: [unique: [keys: []]], else: []

    %{
      integration_id: receipt.form_integration_id,
      delivery_id: receipt.id,
      deletion_generation: receipt.deletion_generation,
      state: state,
      retry_token: receipt.retry_token
    }
    |> new(opts)
    |> Oban.insert!()
  end

  @impl Oban.Worker
  def perform(%Oban.Job{args: args} = job) do
    # Jobs queued before early warnings were always terminal alerts.
    state = Map.get(args, "state", "failed")

    # Keep the worker's lock order through the platform send. A manual retry
    # may have cleared the failure while the alert was waiting for the lock.
    Repo.transaction(
      fn ->
        with {submission_id, form, delivery_id} <- lock_submission(job),
             %Delivery{} = receipt <- lock_destination(job, submission_id, form.id, delivery_id),
             ^state <- Delivery.state(receipt, receipt.interrupted),
             true <- receipt.retry_token == args["retry_token"],
             [_ | _] = recipients <- recipients(form) do
          deliver(job, recipients, form, receipt)
        else
          # A skipped job must not use the completed-job uniqueness window.
          _ -> {:cancel, :no_delivery_alert_due}
        end
      end,
      timeout: @job_timeout_ms + 30_000
    )
    |> case do
      {:ok, result} -> result
      {:error, reason} -> {:error, reason}
    end
  end

  defp lock_submission(%Oban.Job{args: args, inserted_at: inserted_at}) do
    target =
      if args["state"] == "retrying" do
        # Warnings link to this specific submission.
        dynamic([_, _, d], d.id == ^args["delivery_id"])
      else
        # A terminal alert can represent another failure in the same batch
        # if its original receipt disappeared or recovered.
        since = inserted_at || DateTime.utc_now()

        dynamic(
          [_, _, d],
          not is_nil(d.failed_at) and (d.id == ^args["delivery_id"] or d.failed_at >= ^since)
        )
      end

    Repo.one(
      from [s, form] in Submissions.inbox_query(),
        join: d in Delivery,
        on: d.submission_id == s.id,
        where: d.form_integration_id == ^args["integration_id"],
        where: form.deletion_generation == ^args["deletion_generation"],
        where: d.deletion_generation == form.deletion_generation,
        where: is_nil(d.delivered_at),
        where: ^target,
        order_by: [desc: d.id == ^args["delivery_id"], desc: d.failed_at],
        limit: 1,
        lock: fragment("FOR UPDATE OF ? FOR KEY SHARE OF ?", s, form),
        select: {s.id, map(form, [:id, :name, :team_id, :user_id]), d.id}
    )
  end

  # Oban deduplicates by enqueue time. Delayed jobs can still run back to back.
  defp lock_destination(%Oban.Job{args: args, meta: meta}, submission_id, form_id, delivery_id) do
    cutoff = DateTime.add(DateTime.utc_now(), -3_600, :second)
    due = dynamic([i], is_nil(i.delivery_alerted_at) or i.delivery_alerted_at <= ^cutoff)

    # Only the job that partially sent this alert may finish it within the hour.
    due =
      if timestamp = meta["partial_alert_at"] do
        partial_at = DateTime.from_unix!(timestamp, :microsecond)
        dynamic([i], ^due or i.delivery_alerted_at == ^partial_at)
      else
        due
      end

    Repo.one(
      from i in FormIntegration,
        join: d in Delivery,
        on: d.form_integration_id == i.id,
        where: i.id == ^args["integration_id"] and i.form_id == ^form_id,
        where: d.id == ^delivery_id and d.submission_id == ^submission_id,
        where: d.deletion_generation == ^args["deletion_generation"],
        where: i.enabled or not is_nil(d.failed_at),
        where: ^due,
        lock: fragment("FOR UPDATE OF ?", i),
        select:
          struct(d, [
            :form_integration_id,
            :submission_id,
            :attempts,
            :interrupted,
            :retry_token,
            :delivered_at,
            :failed_at,
            :destination_label,
            :error_code
          ])
    )
  end

  defp recipients(form) do
    # A removed member may still be recorded as the form's creator.
    owner =
      Repo.all(
        from m in Membership,
          join: u in assoc(m, :user),
          where: m.team_id == ^form.team_id and m.user_id == ^form.user_id,
          select: u.email
      )

    Enum.uniq_by(Teams.list_billing_admin_emails(form.team_id) ++ owner, &String.downcase/1)
  end

  defp deliver(job, recipients, form, receipt) do
    build = &DeliveryFailureMailer.delivery_failure_email(&1, form, receipt)

    case MailService.deliver_job_to_each(recipients, job, build) do
      :ok ->
        record_alert(receipt)
        :ok

      {:partial, reason} ->
        alerted_at = record_alert(receipt)
        meta = Map.put(job.meta, "partial_alert_at", DateTime.to_unix(alerted_at, :microsecond))
        {:ok, _} = Oban.update_job(job, %{meta: meta})
        {:error, reason}

      failure ->
        failure
    end
  end

  defp record_alert(receipt) do
    now = DateTime.utc_now()

    from(i in FormIntegration, where: i.id == ^receipt.form_integration_id)
    |> Repo.update_all(set: [delivery_alerted_at: now])

    now
  end
end
