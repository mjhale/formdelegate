defmodule FormDelegate.Submissions.DeliveryLog do
  @moduledoc "Customer-visible delivery history and targeted retries."
  import Ecto.Query

  alias FormDelegate.Forms.Form
  alias FormDelegate.Integrations.FormIntegration
  alias FormDelegate.Jobs.SubmissionIntegrations
  alias FormDelegate.{Repo, Submissions}
  alias FormDelegate.Submissions.{Delivery, Moderation, Submission}
  alias FormDelegate.Teams.Team

  def entries(%Submission{deliveries: receipts, form: form} = submission)
      when is_list(receipts) do
    held? = not Moderation.delivery_allowed?(submission)
    destinations = Map.new(integrations(form), &{&1.id, &1})

    # A held submission can have no receipts yet. Only show destinations it
    # would use on approval, keeping any actual receipts as the history.
    waiting =
      if held? and is_nil(submission.integrations_enqueued_at) do
        recorded = MapSet.new(receipts, & &1.form_integration_id)

        for {id, %{enabled: true}} <- destinations, not MapSet.member?(recorded, id) do
          %Delivery{form_integration_id: id}
        end
      else
        []
      end

    for receipt <- receipts ++ waiting do
      destination = destinations[receipt.form_integration_id]
      available? = match?(%{enabled: true}, destination) and matches?(receipt, destination)

      interrupted? =
        is_nil(receipt.failed_at) and
          (receipt.interrupted or not available? or
             receipt.deletion_generation != form.deletion_generation)

      state = Delivery.state(receipt, held? or interrupted?)

      snapshot(receipt, destination)
      |> Map.merge(%{
        id: receipt.id,
        state: state,
        attempts: receipt.attempts,
        max_attempts: SubmissionIntegrations.__opts__()[:max_attempts],
        last_attempt_at: receipt.last_attempt_at,
        error_code: receipt.error_code,
        response_status: receipt.response_status,
        can_retry: state == "failed" and available?
      })
      |> put_retry_destination(destination)
    end
  end

  # Intake broadcasts can arrive without preloaded receipts.
  def entries(%Submission{}), do: []

  def rollup(entries) do
    Enum.find(~w(failed held retrying pending delivered), fn state ->
      Enum.any?(entries, &(&1.state == state))
    end)
  end

  defp snapshot(%Delivery{destination_label: nil}, destination) when not is_nil(destination),
    do: Delivery.snapshot(destination)

  defp snapshot(receipt, _destination),
    do: Map.take(receipt, [:integration_type, :destination_label])

  # A saved edit can change where a retry will go. Keep the previous attempt
  # intact and expose only the current host or provider when it differs.
  defp put_retry_destination(%{can_retry: true} = entry, destination) do
    label = Delivery.snapshot(destination).destination_label

    if label == entry.destination_label,
      do: entry,
      else: Map.put(entry, :retry_destination_label, label)
  end

  defp put_retry_destination(entry, _destination), do: entry

  defp integrations(form), do: form.email_integrations ++ form.webhook_integrations

  def summary(%Form{} = form) do
    times =
      from([s, f] in Submissions.visible_query(),
        join: d in Delivery,
        on: d.submission_id == s.id,
        where: f.id == ^form.id and not is_nil(d.form_integration_id),
        group_by: d.form_integration_id,
        select:
          {d.form_integration_id,
           %{
             last_success_at: type(max(d.delivered_at), :utc_datetime_usec),
             last_failure_at:
               type(max(coalesce(d.last_failure_at, d.failed_at)), :utc_datetime_usec)
           }}
      )
      |> Repo.all()
      |> Map.new()

    for integration <- integrations(form) do
      integration
      |> Delivery.snapshot()
      |> Map.put(:form_integration_id, integration.id)
      |> Map.merge(Map.get(times, integration.id, %{last_success_at: nil, last_failure_at: nil}))
    end
  end

  @doc "Load just the visible submission and its form for authorization."
  def get_submission(%Team{} = team, id) do
    Repo.one(
      from [s, form] in Submissions.visible_query(),
        where: s.id == ^id and form.team_id == ^team.id,
        preload: [form: form]
    )
  end

  def retry(%Team{} = team, %Submission{} = loaded, delivery_id, oban \\ Oban) do
    Repo.transaction(fn ->
      # Match the worker's lock order. Recheck visibility and the generation
      # after authorization, then serialize clicks with attempts and edits.
      submission =
        Repo.one(
          from [s, form] in Submissions.visible_query(),
            where:
              s.id == ^loaded.id and form.id == ^loaded.form_id and form.team_id == ^team.id and
                form.deletion_generation == ^loaded.form.deletion_generation,
            lock: fragment("FOR UPDATE OF ? FOR KEY SHARE OF ?", s, form)
        ) || Repo.rollback(:not_found)

      destination = lock_destination(submission, delivery_id)

      receipt =
        Repo.one(
          from d in Delivery,
            where: d.id == ^delivery_id and d.submission_id == ^submission.id,
            lock: "FOR UPDATE"
        ) || Repo.rollback(:not_found)

      cond do
        not Moderation.delivery_allowed?(submission) -> Repo.rollback(:submission_held)
        Delivery.state(receipt) != "failed" -> Repo.rollback(:delivery_not_failed)
        is_nil(receipt.form_integration_id) -> Repo.rollback(:integration_removed)
        not matches?(receipt, destination) -> Repo.rollback(:not_found)
        not destination.enabled -> Repo.rollback(:integration_disabled)
        true -> enqueue!(receipt, loaded.form, oban)
      end
    end)
  end

  defp lock_destination(submission, delivery_id) do
    Repo.one(
      from i in FormIntegration,
        join: d in Delivery,
        on: d.form_integration_id == i.id,
        where:
          i.form_id == ^submission.form_id and d.id == ^delivery_id and
            d.submission_id == ^submission.id,
        select: map(i, [:id, :enabled, :integration_type]),
        lock: fragment("FOR SHARE OF ?", i)
    )
  end

  defp matches?(receipt, %{id: id, integration_type: type}) when type in [:webhook, :email] do
    id == receipt.form_integration_id and receipt.integration_type in [nil, Atom.to_string(type)]
  end

  defp matches?(_, _), do: false

  defp enqueue!(receipt, form, oban) do
    retry =
      receipt
      |> Ecto.Changeset.change(
        failed_at: nil,
        last_failure_at: receipt.last_failure_at || receipt.failed_at,
        deletion_generation: form.deletion_generation,
        retry_token: Ecto.UUID.generate()
      )
      |> Repo.update!()

    job =
      SubmissionIntegrations.new(%{
        submission_id: retry.submission_id,
        form_id: form.id,
        deletion_generation: retry.deletion_generation,
        integration_id: retry.form_integration_id,
        delivery_id: retry.id,
        starting_attempts: %{retry.form_integration_id => retry.attempts},
        retry_token: retry.retry_token
      })

    case Oban.insert(oban, job) do
      {:ok, inserted} -> inserted
      {:error, _reason} -> Repo.rollback(:delivery_retry_unavailable)
    end
  end
end
