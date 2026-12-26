defmodule FormDelegate.Jobs.PurgeSubmissionTest do
  use FormDelegate.DataCase
  use Oban.Testing, repo: FormDelegate.Repo

  alias FormDelegate.Jobs.PurgeSubmission
  alias FormDelegate.Submissions.{Attachment, Submission}

  defmodule S3Client do
    @behaviour ExAws.Request.HttpClient

    @impl true
    def request(:delete, url, _body, _headers, opts) do
      send(opts[:owner], {:delete, URI.parse(url).path})
      {:ok, %{status_code: opts[:status], headers: [], body: ""}}
    end
  end

  setup do
    previous_s3 = Application.fetch_env!(:ex_aws, :s3)
    previous_bucket = Application.fetch_env!(:waffle, :bucket)
    previous_storage = Application.fetch_env!(:waffle, :storage)

    on_exit(fn ->
      Application.put_env(:ex_aws, :s3, previous_s3)
      Application.put_env(:waffle, :bucket, previous_bucket)
      Application.put_env(:waffle, :storage, previous_storage)
    end)

    Application.put_env(:waffle, :bucket, "test-bucket")
    Application.put_env(:waffle, :storage, Waffle.Storage.S3)
  end

  test "a job for an active submission leaves the row and its files alone" do
    respond_with(204)
    submission = FormDelegate.Factory.insert(:submission)
    attachment = insert_attachment(submission, "resume")

    assert :ok = perform_job(PurgeSubmission, %{submission_id: submission.id})
    refute_received {:delete, _}
    assert Repo.get(Submission, submission.id)
    assert Repo.get(Attachment, attachment.id)
  end

  test "refuses to delete outside the submission's directory" do
    respond_with(204)
    submission = FormDelegate.Factory.insert(:submission, deleted_at: DateTime.utc_now())
    attachment = insert_attachment(submission, "../other")

    assert {:error, :attachment_delete_failed} =
             perform_job(PurgeSubmission, %{submission_id: submission.id})

    refute_received {:delete, _}
    assert Repo.get(Attachment, attachment.id)
  end

  test "retains the storage key after S3 denies deletion and purges it on retry" do
    respond_with(403)

    submission = FormDelegate.Factory.insert(:submission, deleted_at: DateTime.utc_now())
    attachment = insert_attachment(submission, "resume")

    args = %{submission_id: submission.id}
    path = "/test-bucket/uploads/submissions/#{submission.id}/resume/stored.pdf"
    assert {:error, :attachment_delete_failed} = perform_job(PurgeSubmission, args)
    assert_received {:delete, ^path}
    assert Repo.reload!(submission).deleted_at
    assert Repo.reload!(attachment).file.file_name == "stored.pdf"

    respond_with(204)
    assert :ok = perform_job(PurgeSubmission, args)
    assert_received {:delete, ^path}
    refute Repo.get(Submission, submission.id)
    refute Repo.get(Attachment, attachment.id)

    assert :ok = perform_job(PurgeSubmission, args)
    refute_received {:delete, _}
  end

  defp insert_attachment(submission, field_name) do
    Repo.insert!(%Attachment{
      submission_id: submission.id,
      field_name: field_name,
      file: %{file_name: "stored.pdf", updated_at: nil},
      file_name: "original.pdf",
      file_size: 7
    })
  end

  defp respond_with(status) do
    Application.put_env(:ex_aws, :s3,
      http_client: S3Client,
      http_opts: [owner: self(), status: status],
      scheme: "https://",
      host: "storage.example.test",
      region: "us-east-1",
      access_key_id: "synthetic-key",
      secret_access_key: "synthetic-secret"
    )
  end
end
