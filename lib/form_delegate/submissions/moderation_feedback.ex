defmodule FormDelegate.Submissions.ModerationFeedback do
  @moduledoc """
  Uses current human decisions on this form. An approval cancels matching
  feedback, never the independent content, duplicate or burst checks.
  """
  import Ecto.Query

  alias FormDelegate.Repo
  alias FormDelegate.Submissions.{SpamCampaign, Submission}

  @campaign_limit 40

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

    # A full match, including the sender and every field, is more specific
    # than a resemblance to another message. No time cutoff for exact repeats.
    case Repo.one(exact) do
      :spam -> :exact
      :approved -> nil
      nil -> campaign_match(reviewed, SpamCampaign.signature(submission.body))
    end
  end

  defp campaign_match(_reviewed, nil), do: nil

  defp campaign_match(reviewed, signature) do
    # Cap both the number and size of bodies read while intake holds the form
    # lock. Neither the matched submission nor its text leaves this function.
    candidates =
      from s in reviewed,
        where:
          fragment(
            "octet_length(?) BETWEEN ? AND ?",
            s.body,
            ^SpamCampaign.min_bytes(),
            ^SpamCampaign.max_bytes()
          ),
        select: {s.moderation_status, s.body},
        limit: @campaign_limit

    latest =
      candidates
      |> Repo.all()
      |> Enum.find_value(fn {verdict, body} ->
        if SpamCampaign.similar?(signature, SpamCampaign.signature(body)), do: verdict
      end)

    if latest == :spam, do: :campaign
  end
end
