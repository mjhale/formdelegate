defmodule FormDelegate.Jobs.PurgeForm do
  @moduledoc """
  Claims a deletion, removes its stored files, then deletes the form and its
  dependents. A failed attempt leaves the claim and all remaining keys intact.
  """
  use Oban.Worker, queue: :default, max_attempts: 10

  import Ecto.Query
  require Logger

  alias FormDelegate.{Forms, Repo}
  alias FormDelegate.Forms.Form
  alias FormDelegate.Submissions.{Attachment, AttachmentStorage, Submission}

  @batch_size 100

  @impl Oban.Worker
  def perform(
        %Oban.Job{
          args: %{
            "team_id" => team_id,
            "form_id" => form_id,
            "deletion_generation" => generation
          }
        } = job
      ) do
    case Forms.claim_purge(team_id, form_id, generation) do
      :stale -> :ok
      {:snooze, _} = early -> early
      {:ok, form} -> purge(form, job)
    end
  rescue
    error ->
      log_if_exhausted(job)
      reraise error, __STACKTRACE__
  end

  defp purge(form, job) do
    # Include even independently deleted submissions still awaiting their
    # own cleanup. The claim is committed before any storage request.
    query =
      from a in Attachment,
        join: s in Submission,
        on: s.id == a.submission_id,
        where: s.form_id == ^form.id,
        order_by: a.id,
        limit: @batch_size

    case delete_files(query, nil) do
      :ok ->
        Repo.delete_all(
          from f in Form,
            where:
              f.id == ^form.id and f.team_id == ^form.team_id and
                f.deletion_generation == ^form.deletion_generation and
                not is_nil(f.deleted_at) and not is_nil(f.purge_started_at)
        )

        :ok

      {:error, _} = error ->
        log_if_exhausted(job)
        error
    end
  end

  # Use a cursor rather than offsets: a concurrent submission purge can
  # remove attachment rows from earlier pages while we're deleting files.
  defp delete_files(query, after_id) do
    page = if after_id, do: where(query, [a], a.id > ^after_id), else: query

    case Repo.all(page) do
      [] ->
        :ok

      attachments ->
        with :ok <- AttachmentStorage.delete_files(attachments) do
          delete_files(query, List.last(attachments).id)
        end
    end
  end

  defp log_if_exhausted(%{attempt: attempt, max_attempts: max_attempts, args: args})
       when attempt >= max_attempts do
    Logger.error(
      "FD: Form purge exhausted retries for form_id=#{args["form_id"]} generation=#{args["deletion_generation"]}"
    )
  end

  defp log_if_exhausted(_job), do: :ok
end
