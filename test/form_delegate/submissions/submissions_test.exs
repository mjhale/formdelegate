defmodule FormDelegate.SubmissionsTest do
  use FormDelegate.DataCase, async: true

  import FormDelegate.Factory

  alias FormDelegate.Submissions
  alias FormDelegate.Submissions.{Moderation, SpamClassifier, Submission}

  test "activity uses UTC dates when the database timezone crosses the date boundary" do
    now = DateTime.utc_now()
    today = DateTime.to_date(now)
    timezone = if now.hour < 12, do: "Etc/GMT+12", else: "Etc/GMT-14"
    Repo.query!("SELECT set_config('TimeZone', $1, true)", [timezone])
    assert %{rows: [[database_today]]} = Repo.query!("SELECT CURRENT_DATE")
    refute database_today == today

    form = insert(:form)
    insert(:submission, form: form, inserted_at: now)
    insert(:submission)

    for activity <- [
          Submissions.get_submission_activity_of_user(form.user),
          Submissions.get_submission_activity_of_team(form.team)
        ] do
      assert %{submission_count: 1} = Enum.find(activity, &(&1.day == today))
      assert length(activity) == 366
    end
  end

  test "increments the correct form once for each persisted submission" do
    form = insert(:form)
    other_form = insert(:form)

    assert {:ok, first} =
             Submissions.create_submission(%{"form_id" => form.id, "body" => "First"})

    assert first.form.submission_count == 1
    assert Repo.reload!(form).submission_count == 1

    assert {:ok, _second} =
             Submissions.create_submission(%{form_id: form.id, body: "Second"})

    assert Repo.reload!(form).submission_count == 2
    assert Repo.reload!(other_form).submission_count == 0
  end

  test "submissions awaiting purge cannot be classified or trigger duplicate and burst holds" do
    form = insert(:form)
    current = insert(:submission, form: form, sender_ip: "192.0.2.1", moderation_status: :pending)

    [deleted | _] =
      insert_list(10, :submission,
        form: form,
        sender_ip: current.sender_ip,
        content_fingerprint: SpamClassifier.fingerprint(current),
        deleted_at: DateTime.utc_now()
      )

    assert {:ok, %{moderation_status: :accepted}} = Moderation.classify(current)
    assert {:error, :not_found} = Moderation.classify(deleted)
  end

  test "invalid submissions do not increment the form count" do
    form = insert(:form)

    assert {:error, %Ecto.Changeset{}} = Submissions.create_submission(%{form_id: form.id})
    assert Repo.reload!(form).submission_count == 0
    assert Repo.aggregate(Submission, :count) == 0
  end

  test "an attachment validation failure rolls back the insert and count together" do
    form = insert(:form)

    assert {:error, %Ecto.Changeset{}} =
             Submissions.create_submission(%{
               "form_id" => form.id,
               "body" => "Invalid attachment",
               "attachments" => [%{}]
             })

    assert Repo.reload!(form).submission_count == 0
    assert Repo.aggregate(Submission, :count) == 0
  end

  test "editing a submission does not count it again" do
    form = insert(:form)
    {:ok, submission} = Submissions.create_submission(%{form_id: form.id, body: "Original"})

    assert {:ok, _updated} = Submissions.update_submission(submission, %{body: "Edited"})
    assert Repo.reload!(form).submission_count == 1
  end
end
