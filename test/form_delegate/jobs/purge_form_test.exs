defmodule FormDelegate.Jobs.PurgeFormTest do
  use FormDelegate.DataCase
  use Oban.Testing, repo: FormDelegate.Repo

  import ExUnit.CaptureLog
  import FormDelegate.Factory

  alias FormDelegate.{BillingCounts, Forms}
  alias FormDelegate.Forms.Form
  alias FormDelegate.Jobs.{PurgeForm, PurgeSubmission}
  alias FormDelegate.Submissions.{Attachment, Submission}

  defmodule Storage do
    def delete(_uploader, :original, {_file, attachment}) do
      send(self(), {:delete, attachment.id})
      if callback = Process.delete(:on_first_delete), do: callback.()
      Process.get({:delete_result, attachment.id}, :ok)
    end
  end

  setup do
    previous = Application.fetch_env!(:waffle, :storage)
    Application.put_env(:waffle, :storage, Storage)
    on_exit(fn -> Application.put_env(:waffle, :storage, previous) end)

    form = insert(:form)
    submission = insert(:submission, form: form)
    args = %{team_id: form.team_id, form_id: form.id, deletion_generation: 1}

    {:ok, form: form, submission: submission, args: args}
  end

  test "early and stale jobs never touch storage", %{
    args: args,
    form: form,
    submission: submission
  } do
    file = attachment(submission, "upload")

    Oban.Testing.with_testing_mode(:manual, fn ->
      assert {:ok, _} = Forms.delete_form(form.team, form)
      assert {:snooze, seconds} = perform_job(PurgeForm, args)
      assert seconds > 0
      assert {:ok, restored} = Forms.restore_form(form.team, form.id, 1)
      assert :ok = perform_job(PurgeForm, args)
      assert {:ok, _} = Forms.delete_form(form.team, restored)
      assert {:ok, _} = Forms.purge_form(form.team, form.id, 2)
      assert :ok = perform_job(PurgeForm, args)

      assert :ok =
               perform_job(PurgeForm, %{args | team_id: insert(:team).id, deletion_generation: 2})
    end)

    refute_received {:delete, _}
    assert Repo.get(Attachment, file.id)
    assert Repo.reload!(form).deletion_generation == 2
  end

  test "a partial failure retains every key and claim through a safe retry", %{
    args: args,
    form: form,
    submission: submission
  } do
    [first, second] =
      Enum.sort_by([attachment(submission, "a"), attachment(submission, "b")], & &1.id)

    sibling = insert(:form, team: form.team)
    other = attachment(insert(:submission, form: sibling), "other")
    expire(form)
    period = BillingCounts.current_period_for_team!(form.team_id)
    assert period.storage_count == 21

    Process.put(:on_first_delete, fn ->
      assert Repo.reload!(form).purge_started_at
      assert Repo.reload!(period).storage_count == 7
    end)

    Process.put({:delete_result, second.id}, {:error, :eacces})
    assert {:error, :attachment_delete_failed} = perform_job(PurgeForm, args)
    assert_received {:delete, first_id}
    assert_received {:delete, second_id}
    assert [first_id, second_id] == [first.id, second.id]
    assert Repo.reload!(first).file.file_name == "stored.pdf"
    assert Repo.reload!(second).file.file_name == "stored.pdf"
    assert Repo.reload!(submission).form_id == form.id
    assert {:error, :stale_form_deletion} = Forms.restore_form(form.team, form.id, 1)

    Process.put({:delete_result, first.id}, {:error, :enoent})
    Process.delete({:delete_result, second.id})
    assert :ok = perform_job(PurgeForm, args)
    assert_received {:delete, ^first_id}
    assert_received {:delete, ^second_id}
    refute Repo.get(Form, form.id)
    refute Repo.get(Submission, submission.id)
    refute Repo.get(Attachment, first.id)
    refute Repo.get(Attachment, second.id)
    assert Repo.get(Attachment, other.id)
    assert Repo.reload!(period).storage_count == 7
    assert :ok = perform_job(PurgeForm, args)
    refute_received {:delete, _}
  end

  @tag :tmp_dir
  test "removes the actual local file and tolerates an already missing file", %{
    args: args,
    form: form,
    submission: submission,
    tmp_dir: root
  } do
    previous = Application.fetch_env(:waffle, :storage_dir_prefix)
    Application.put_env(:waffle, :storage, Waffle.Storage.Local)
    Application.put_env(:waffle, :storage_dir_prefix, root)

    on_exit(fn ->
      case previous do
        {:ok, prefix} -> Application.put_env(:waffle, :storage_dir_prefix, prefix)
        :error -> Application.delete_env(:waffle, :storage_dir_prefix)
      end
    end)

    attachment(submission, "upload")
    attachment(submission, "missing")
    path = Path.join([root, "uploads/submissions", submission.id, "upload", "stored.pdf"])
    File.mkdir_p!(Path.dirname(path))
    File.write!(path, "private")
    expire(form)

    assert :ok = perform_job(PurgeForm, args)
    refute File.exists?(path)
    refute Repo.get(Form, form.id)
  end

  test "Delete now cleans multiple batches and individually deleted submissions", %{
    args: args,
    form: form,
    submission: submission
  } do
    independent = insert(:submission, form: form, deleted_at: DateTime.utc_now())
    files = for index <- 1..101, do: attachment(submission, "upload-#{index}")
    deleted_file = attachment(independent, "old")

    Oban.Testing.with_testing_mode(:manual, fn ->
      assert {:ok, _} = Forms.delete_form(form.team, form)
      assert {:ok, _} = Forms.purge_form(form.team, form.id, 1)
      assert :ok = perform_job(PurgeForm, args)
    end)

    for %{id: id} <- [deleted_file | files], do: assert_received({:delete, ^id})
    refute Repo.get(Form, form.id)
    refute Repo.get(Submission, independent.id)
    assert :ok = perform_job(PurgeSubmission, %{submission_id: independent.id})
    refute_received {:delete, _}
  end

  test "the submission worker tolerates a form purge finishing first", %{
    args: args,
    form: form,
    submission: submission
  } do
    file = attachment(submission, "upload")
    Repo.update!(change(submission, deleted_at: DateTime.utc_now()))
    expire(form)

    Process.put(:on_first_delete, fn ->
      Process.put({:delete_result, file.id}, {:error, :enoent})
      assert :ok = perform_job(PurgeForm, args)
    end)

    assert :ok = perform_job(PurgeSubmission, %{submission_id: submission.id})
    refute Repo.get(Form, form.id)
    refute Repo.get(Submission, submission.id)
    refute Repo.get(Attachment, file.id)
  end

  test "unsafe paths retain the key and surface an exhausted purge", %{
    args: args,
    form: form,
    submission: submission
  } do
    file = attachment(submission, "../private")
    expire(form)

    log =
      capture_log(fn ->
        assert {:error, :attachment_delete_failed} = perform_job(PurgeForm, args, attempt: 10)
      end)

    assert log =~ "Form purge exhausted retries"
    assert log =~ form.id
    refute log =~ file.field_name
    refute_received {:delete, _}
    assert Repo.get(Attachment, file.id)
    assert Repo.reload!(form).purge_started_at
  end

  defp expire(form) do
    Repo.update!(
      change(form, deleted_at: DateTime.add(DateTime.utc_now(), -7, :day), deletion_generation: 1)
    )
  end

  defp attachment(submission, field_name) do
    Repo.insert!(%Attachment{
      submission_id: submission.id,
      field_name: field_name,
      file: %{file_name: "stored.pdf", updated_at: nil},
      file_name: "original.pdf",
      file_size: 7
    })
  end
end
