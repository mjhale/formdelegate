defmodule FormDelegate.Submissions.ModerationFeedback do
  @moduledoc """
  Uses current human decisions on this form. An approval cancels matching
  feedback, never the independent content, duplicate or burst checks.
  """
  import Ecto.Query

  alias FormDelegate.Repo
  alias FormDelegate.Submissions.Submission

  def match(submission, fingerprint) do
    reviewed =
      from s in Submission,
        where: s.form_id == ^submission.form_id and s.id != ^submission.id,
        where:
          is_nil(s.deleted_at) and not is_nil(s.reviewed_at) and not is_nil(s.reviewed_by_id),
        where: s.moderation_status in [:spam, :approved],
        order_by: [desc: s.reviewed_at, desc: s.id]

    exact =
      from s in reviewed,
        where: s.content_fingerprint == ^fingerprint,
        select: s.moderation_status,
        limit: 1

    case Repo.one(exact) do
      :spam -> :exact
      _ -> nil
    end
  end
end
