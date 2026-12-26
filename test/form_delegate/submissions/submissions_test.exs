defmodule FormDelegate.SubmissionsTest do
  use FormDelegate.DataCase, async: true

  import FormDelegate.Factory

  alias FormDelegate.Forms
  alias FormDelegate.Submissions
  alias FormDelegate.Submissions.{Moderation, SpamClassifier, Submission}

  describe "submissions of a deleted form" do
    setup do
      {user, team, _membership} = insert_user_with_membership()
      form = insert(:form, user: user, team: team, submission_count: 1)
      submission = insert(:submission, form: form, sender: "Hidden sender")
      assert Submissions.mark_read(team, user, [submission.id], false) == 1

      deleted =
        form |> change(deleted_at: DateTime.utc_now(), deletion_generation: 1) |> Repo.update!()

      {:ok, user: user, team: team, form: form, submission: submission, deleted: deleted}
    end

    test "hides forms, search results and both activity series while keeping active siblings", %{
      user: user,
      team: team,
      form: form
    } do
      sibling = insert(:form, user: user, team: team)
      kept = insert(:submission, form: sibling, sender: "Visible sender")

      assert Enum.map(Forms.list_forms_of_user(user), & &1.id) == [sibling.id]
      assert Enum.map(Forms.list_forms_of_team(team), & &1.id) == [sibling.id]
      assert_raise Ecto.NoResultsError, fn -> Forms.get_form!(form.id) end
      assert {:error, :not_found} = Forms.update_form(form, %{name: "Late edit"})
      assert Repo.reload!(form).name == form.name

      assert Enum.map(Submissions.list_submissions_of_user(user, %{}).entries, & &1.id) == [
               kept.id
             ]

      query = %{"query" => "Hidden sender"}
      assert Submissions.list_search_submissions_of_user(user, query).entries == []
      assert {:ok, %{entries: []}} = Submissions.list_search_submissions_of_team(team, query)

      assert {:ok, %{entries: []}} =
               Submissions.list_submissions_of_team(team, %{"form" => [form.id]})

      for activity <- [
            Submissions.get_submission_activity_of_user(user),
            Submissions.get_submission_activity_of_team(team)
          ] do
        assert length(activity) == 366
        assert Enum.sum(Enum.map(activity, & &1.submission_count)) == 1
      end
    end

    test "blocks permalink, read state, intake, edits and moderation without changing the child",
         %{
           user: user,
           team: team,
           form: form,
           submission: submission
         } do
      assert_raise Ecto.NoResultsError, fn -> Submissions.get_submission!(submission.id) end
      assert_raise Ecto.NoResultsError, fn -> Submissions.put_read(submission, user) end
      assert Submissions.mark_read(team, user, [submission.id], true) == 0
      assert Submissions.mark_reviewed_read(submission, user.id) == 0
      refute Submissions.visible?(submission)

      assert {:error, :not_found} =
               Submissions.create_submission(%{form_id: form.id, body: "Late"})

      assert {:error, :not_found} =
               Submissions.update_submission(submission, %{body: "Late edit"})

      assert {:error, :not_found} = Submissions.flag_submission(submission, %{flagged_at: nil})
      assert {:error, :not_found} = Moderation.classify(submission)

      for decision <- [:approved, :spam] do
        assert {:error, :not_found} = Moderation.review(submission, decision, user.id)
      end

      assert Repo.reload!(form).submission_count == 1

      assert %{deleted_at: nil, moderation_status: :pending, reviewed_at: nil} =
               Repo.reload!(submission)

      refute Repo.get_by!(FormDelegate.Submissions.SubmissionRead,
               user_id: user.id,
               submission_id: submission.id
             ).read
    end

    test "rejects an edit moving a visible submission to a hidden form", %{form: form} do
      other = insert(:submission)

      for attrs <- [%{"form_id" => form.id}, %{form_id: form.id}] do
        assert {:error, changeset} = Submissions.update_submission(other, attrs)
        assert "cannot be changed" in errors_on(changeset).form_id
      end

      assert Repo.reload!(other).form_id == other.form_id
    end

    test "a quick restore cannot revive a pending classification or broadcast", %{
      deleted: deleted,
      submission: submission
    } do
      deleted |> change(deleted_at: nil) |> Repo.update!()
      assert {:error, :not_found} = Moderation.classify(submission)
      refute Submissions.visible?(submission)
      assert Submissions.visible?(Submissions.get_submission!(submission.id))

      assert %{moderation_status: :pending, integrations_enqueued_at: nil} =
               Repo.reload!(submission)
    end
  end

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
