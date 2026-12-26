defmodule FormDelegate.Jobs.PurgeSubmission do
  @moduledoc """
  Removes a deleted submission's stored files, then the submission itself.

  The row stays until its files are gone, so a storage failure retries with
  the attachment records still there to say what is left to remove.
  """
  use Oban.Worker, queue: :default, max_attempts: 10

  import Ecto.Query

  alias FormDelegate.Repo
  alias FormDelegate.Submissions.Submission
  alias FormDelegate.Uploaders.SubmissionAttachment

  @impl Oban.Worker
  def perform(%Oban.Job{args: %{"submission_id" => submission_id}}) do
    query =
      from s in Submission,
        where: s.id == ^submission_id and not is_nil(s.deleted_at),
        preload: [:attachments]

    case Repo.one(query) do
      nil ->
        :ok

      %Submission{} = submission ->
        if Enum.all?(submission.attachments, &delete_file/1) do
          Repo.delete!(submission)
          :ok
        else
          {:error, :attachment_delete_failed}
        end
    end
  end

  defp delete_file(%{file: nil}), do: true

  defp delete_file(attachment) do
    # The uploader keeps slashes in field names. Never leave this submission's directory.
    ".." not in Path.split(attachment.field_name) and
      delete_original({attachment.file, attachment})
  end

  # Waffle.delete/1 discards adapter errors, and its S3 adapter also discards
  # ExAws errors. Use the uploader's original key but check the actual result.
  defp delete_original(scope) do
    case SubmissionAttachment.__storage() do
      Waffle.Storage.S3 ->
        bucket =
          case SubmissionAttachment.bucket(scope) do
            {:system, name} -> System.fetch_env!(name)
            bucket -> bucket
          end

        key = Waffle.Storage.S3.s3_key(SubmissionAttachment, :original, scope)
        match?({:ok, _}, ExAws.request(ExAws.S3.delete_object(bucket, key)))

      storage ->
        # A previous attempt may already have removed some of the files.
        storage.delete(SubmissionAttachment, :original, scope) in [:ok, {:error, :enoent}]
    end
  end
end
