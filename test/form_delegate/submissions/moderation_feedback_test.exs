defmodule FormDelegate.Submissions.ModerationFeedbackTest do
  use FormDelegate.DataCase, async: true
  import FormDelegate.Factory
  alias FormDelegate.Submissions.{Moderation, Submission}

  @message "Could you tell me the price?"
  @pitch "Reserve a featured listing in our regional guide for independent bookstores this week! " <>
           "https://directory.example/sale?ref=one"
  @variant "RESERVE a featured listing in our regional guide for independent bookstores today. " <>
             "https://tracking.example/click/other"

  setup do
    {user, team, _} = insert_user_with_membership()
    {:ok, form: insert(:form, user: user, team: team)}
  end

  test "the latest human verdict for a repeat wins, even on another copy", %{form: form} do
    first = classify(form, @message)
    second = classify(form, @message)
    review(second, :spam)

    assert %{moderation_status: :review, spam_assessment: %{"reasons" => ["manual_spam_match"]}} =
             classify(form, @message)

    review(first, :approved)
    assert classify(form, @message).moderation_status == :accepted
    review(first, :spam)
    assert classify(form, @message).moderation_status == :review
  end

  test "a manual decision on a pending submission works even without an existing fingerprint", %{
    form: form
  } do
    pending = candidate(form, @message, "first")
    assert is_nil(pending.content_fingerprint)
    review(pending, :spam)
    assert classify(form, @message).moderation_status == :review
  end

  test "does not generalize from a sender, a shared subject, or an automatic decision", %{
    form: form
  } do
    reviewed = classify(form, @message)
    review(reviewed, :spam)
    assert classify(form, "Is your shop open?").moderation_status == :accepted
    assert classify(form, @message, "other").moderation_status == :accepted

    automatic = classify(form, @pitch)

    automatic
    |> change(moderation_status: :spam, reviewed_at: DateTime.utc_now())
    |> Repo.update!()

    assert classify(form, @pitch).moderation_status == :accepted
    assert classify(form, @variant, "new").moderation_status == :accepted
  end

  test "deleted submissions do not contribute feedback", %{form: form} do
    reviewed = classify(form, @pitch) |> review(:spam)
    reviewed |> change(deleted_at: DateTime.utc_now()) |> Repo.update!()
    assert classify(form, @pitch).moderation_status == :accepted
  end

  test "approvals suppress learned evidence without overriding independent risk signals", %{
    form: form
  } do
    body = "Buy cheap gadgets and enter your password"
    classify(form, body) |> review(:approved)

    assert %{moderation_status: :spam, spam_assessment: %{"reasons" => reasons}} =
             classify(form, body)

    assert reasons == ["commercial_solicitation", "credential_request"]
  end

  test "off and review-all still control delivery when a manual match exists", %{form: form} do
    classify(form, @message) |> review(:spam)
    form |> change(spam_filter_mode: :off) |> Repo.update!()

    assert %{moderation_status: :accepted, spam_assessment: %{"reasons" => ["filter_disabled"]}} =
             classify(form, @message)

    form |> change(spam_filter_mode: :review_all) |> Repo.update!()

    assert %{moderation_status: :review, spam_assessment: %{"reasons" => reasons}} =
             classify(form, @message)

    assert "review_all" in reasons
  end

  defp candidate(form, body, sender) do
    insert(:submission,
      form: form,
      fields: %{"name" => sender, "email" => "#{sender}@example.test", "message" => body},
      sender: sender,
      body: body,
      inserted_at: DateTime.add(DateTime.utc_now(), -2, :day)
    )
  end

  defp classify(form, body, sender \\ "first") do
    assert {:ok, %Submission{} = result} = Moderation.classify(candidate(form, body, sender))
    result
  end

  defp review(submission, verdict) do
    assert {:ok, reviewed} = Moderation.review(submission, verdict, submission.form.user_id)
    reviewed
  end
end
