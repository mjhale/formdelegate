defmodule FormDelegate.Submissions.SubmissionRead do
  @moduledoc """
  One member's read state for one submission.

  A submission without a row is unread when it arrived after the member's
  `submissions_read_before`. A row overrides that in either direction.
  """
  use Ecto.Schema

  alias FormDelegate.Accounts.User
  alias FormDelegate.Submissions.Submission

  @primary_key false
  @timestamps_opts [type: :utc_datetime_usec]

  schema "submission_reads" do
    belongs_to :user, User, type: :id, primary_key: true
    belongs_to :submission, Submission, type: Ecto.UUID, primary_key: true
    field :read, :boolean, default: true

    timestamps()
  end
end
