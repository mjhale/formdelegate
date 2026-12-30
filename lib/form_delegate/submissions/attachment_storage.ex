defmodule FormDelegate.Submissions.AttachmentStorage do
  @moduledoc "Checked, repeatable deletion of stored submission files."

  alias FormDelegate.Uploaders.SubmissionAttachment

  # The uploader preserves slashes. Keep both uploads and cleanup inside the
  # submission's directory, including when reading older attachment records.
  def safe_field_name?(name), do: is_binary(name) and ".." not in Path.split(name)

  def delete_files(attachments) do
    if Enum.all?(attachments, &delete_file/1), do: :ok, else: {:error, :attachment_delete_failed}
  end

  defp delete_file(%{file: nil}), do: true

  defp delete_file(attachment) do
    safe_field_name?(attachment.field_name) and delete_original({attachment.file, attachment})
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
