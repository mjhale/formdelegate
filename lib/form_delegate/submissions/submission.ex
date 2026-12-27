defmodule FormDelegate.Submissions.Submission do
  use Ecto.Schema
  use Waffle.Ecto.Schema
  import Ecto.Changeset

  alias FormDelegate.Forms.Form

  alias FormDelegate.Submissions.{
    Attachment,
    AttachmentStorage,
    Delivery,
    FlaggedType,
    Submission
  }

  @primary_key {:id, :binary_id, autogenerate: true}
  @timestamps_opts [type: :utc_datetime_usec]

  schema "submissions" do
    field :sender, :string
    field :body, :string

    field :moderation_status, Ecto.Enum,
      values: [:unclassified, :pending, :accepted, :review, :spam, :approved],
      default: :pending

    field :spam_assessment, :map
    field :content_fingerprint, :string
    field :reviewed_at, :utc_datetime_usec
    field :reviewed_by_id, :integer
    field :integrations_enqueued_at, :utc_datetime_usec

    # Set when a member deletes it. The row waits only for its files to be purged.
    field :deleted_at, :utc_datetime_usec

    field :flagged_at, :naive_datetime

    field :sender_ip, :string
    field :sender_referrer, :string
    field :sender_user_agent, :string

    # Whether the member who asked has read it. Nil when nobody asked.
    field :read, :boolean, virtual: true

    field :fields, {:map, :string}
    has_many :attachments, Attachment
    has_many :deliveries, Delivery, preload_order: [asc: :id]

    belongs_to :form, Form, type: Ecto.UUID
    belongs_to :flagged_type, FlaggedType, on_replace: :update

    timestamps()
  end

  @doc false
  def insert_changeset(%Submission{} = submission, attrs \\ %{}) do
    submission
    |> cast(attrs, [
      :body,
      :fields,
      :form_id,
      :sender,
      :sender_ip,
      :sender_referrer,
      :sender_user_agent
    ])
    |> foreign_key_constraint(:form_id)
    |> validate_required_inclusion([:body, :fields, :sender])
  end

  @doc false
  def update_changeset(submission, attrs \\ %{}) do
    changeset = insert_changeset(submission, attrs)
    attachments = Map.get(changeset.params, "attachments", [])
    entries = if is_map(attachments), do: Map.values(attachments), else: attachments

    # Waffle writes during cast. Check every field first so a rejected path
    # cannot leave sibling uploads on disk when the transaction rolls back.
    if is_list(entries) and Enum.all?(entries, &safe_attachment?/1) do
      cast_assoc(changeset, :attachments,
        with: &Attachment.insert_changeset(Map.put(&1, :submission_id, submission.id), &2)
      )
    else
      add_error(changeset, :attachments, "contains an invalid field name")
    end
  end

  defp safe_attachment?(attrs) when is_map(attrs) do
    field = attrs["field_name"] || attrs[:field_name]
    AttachmentStorage.safe_field_name?(field) and String.trim(field) != ""
  end

  defp safe_attachment?(_), do: false

  @doc false
  def flag_submission_changeset(%Submission{} = submission, attrs \\ %{}) do
    submission
    |> cast(attrs, [:flagged_at])
    |> put_assoc(:flagged_type, attrs[:flagged_type])
  end

  defp present?(changeset, field) do
    value = get_field(changeset, field)
    value && (value != "" && value != %{})
  end

  defp validate_required_inclusion(changeset, fields) do
    if Enum.any?(fields, &present?(changeset, &1)) do
      changeset
    else
      add_error(changeset, hd(fields), "One of these fields must be present: #{inspect(fields)}")
    end
  end
end
