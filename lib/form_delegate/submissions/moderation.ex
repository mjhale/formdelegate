defmodule FormDelegate.Submissions.Moderation do
  @moduledoc "Persists classification and recoverable moderation before integration delivery."
  import Ecto.Query
  alias Ecto.Changeset
  alias FormDelegate.Forms.Form
  alias FormDelegate.Jobs.SubmissionIntegrations
  alias FormDelegate.{Repo, Submissions}
  alias FormDelegate.Submissions.{SpamClassifier, Submission}

  def classify(%Submission{} = submission) do
    Repo.transaction(fn ->
      current = lock_current!(submission)

      if current.moderation_status == :pending do
        fingerprint = SpamClassifier.fingerprint(current)

        decision =
          SpamClassifier.classify(
            current,
            signals(current, fingerprint),
            current.form.spam_filter_mode
          )

        current
        |> persist(decision.status, %{
          spam_assessment: decision.assessment,
          content_fingerprint: fingerprint
        })
        |> enqueue_if_allowed()
      else
        current
      end
    end)
  end

  def review(%Submission{} = submission, verdict, reviewer_id)
      when verdict in [:approved, :spam] do
    Repo.transaction(fn ->
      current = lock_current!(submission)

      if verdict == :approved do
        Submissions.mark_reviewed_read(current, reviewer_id)
      end

      current
      |> persist(verdict, %{reviewed_at: DateTime.utc_now(), reviewed_by_id: reviewer_id})
      |> enqueue_if_allowed()
    end)
  end

  # A held job may already have been queued before the owner marked it as spam.
  # Clear its reservation so a later approval can enqueue a replacement.
  def prepare_delivery(id, generation) do
    Repo.transaction(fn ->
      case locked_submission(id) do
        %Submission{form: %Form{deletion_generation: ^generation}} = submission ->
          if delivery_allowed?(submission) do
            {:deliver, submission}
          else
            submission |> Changeset.change(integrations_enqueued_at: nil) |> Repo.update!()
            :held
          end

        # Never release a reservation or resume delivery for an old job,
        # even when its form has since been restored.
        _ ->
          :held
      end
    end)
  end

  def delivery_allowed?(submission) do
    is_nil(submission.flagged_at) and
      submission.moderation_status in [:accepted, :approved, :unclassified]
  end

  defp lock_current!(submission) do
    current = locked_submission(submission.id) || Repo.rollback(:not_found)

    # Classification happens after intake commits. A restore in between must
    # not turn an old request into a fresh delivery.
    if match?(%Form{}, submission.form) and
         submission.form.deletion_generation != current.form.deletion_generation do
      Repo.rollback(:not_found)
    end

    current
  end

  # Lock both the submission and its active parent. The form lock also
  # serializes per-form duplicate checks across app nodes.
  defp locked_submission(id) do
    Repo.one(
      from [s, form] in Submissions.visible_query(),
        where: s.id == ^id,
        lock: "FOR NO KEY UPDATE",
        preload: [
          :attachments,
          :flagged_type,
          form:
            {form, [:webhook_integrations, email_integrations: [:email_integration_recipients]]}
        ]
    )
  end

  defp persist(submission, status, attrs) do
    spam? = status == :spam

    flagged_type =
      if spam?, do: Submissions.get_or_create_flagged_type(%{type: "spam"}), else: nil

    submission
    |> Changeset.change(
      Map.merge(attrs, %{
        moderation_status: status,
        flagged_at:
          if(spam?, do: NaiveDateTime.utc_now() |> NaiveDateTime.truncate(:second), else: nil)
      })
    )
    |> Changeset.put_assoc(:flagged_type, flagged_type)
    |> Repo.update!()
  end

  defp enqueue_if_allowed(submission) do
    if delivery_allowed?(submission) and is_nil(submission.integrations_enqueued_at) do
      args = %{
        submission_id: submission.id,
        form_id: submission.form_id,
        deletion_generation: submission.form.deletion_generation
      }

      case args |> SubmissionIntegrations.new() |> Oban.insert() do
        {:ok, _job} ->
          submission
          |> Changeset.change(integrations_enqueued_at: DateTime.utc_now())
          |> Repo.update!()

        {:error, reason} ->
          Repo.rollback(reason)
      end
    else
      submission
    end
  end

  defp signals(submission, fingerprint) do
    since = DateTime.add(DateTime.utc_now(), -600, :second)

    recent =
      from s in Submission,
        where: is_nil(s.deleted_at),
        where:
          s.form_id == ^submission.form_id and s.id != ^submission.id and s.inserted_at >= ^since

    duplicates =
      Repo.aggregate(from(s in recent, where: s.content_fingerprint == ^fingerprint), :count)

    burst =
      if submission.sender_ip in [nil, ""] do
        0
      else
        minute = DateTime.add(DateTime.utc_now(), -60, :second)

        Repo.aggregate(
          from(s in recent,
            where: s.sender_ip == ^submission.sender_ip and s.inserted_at >= ^minute
          ),
          :count
        )
      end

    %{duplicates: duplicates, recent_from_ip: burst}
  end
end
