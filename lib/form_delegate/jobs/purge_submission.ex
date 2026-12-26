defmodule FormDelegate.Jobs.PurgeSubmission do
  @moduledoc """
  Removes a deleted submission's stored files, then the submission itself.

  The row stays until its files are gone, so a storage failure retries with
  the attachment records still there to say what is left to remove.
  """
  use Oban.Worker, queue: :default, max_attempts: 10

  import Ecto.Query

  alias FormDelegate.Repo
  alias FormDelegate.Submissions.{AttachmentStorage, Submission}

  @impl Oban.Worker
  def perform(%Oban.Job{args: %{"submission_id" => submission_id}}) do
    query =
      from s in Submission,
        where: s.id == ^submission_id and not is_nil(s.deleted_at)

    case Repo.one(preload(query, :attachments)) do
      nil ->
        :ok

      %Submission{} = submission ->
        with :ok <- AttachmentStorage.delete_files(submission.attachments) do
          # The form's purge can finish between the file and row deletions.
          Repo.delete_all(query)
          :ok
        end
    end
  end
end
