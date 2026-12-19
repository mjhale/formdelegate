defmodule FormDelegate.Repo.Migrations.AddSubmissionReads do
  use Ecto.Migration

  def change do
    # Each member's own read state. A row is written when a member reads a
    # submission or marks it unread again.
    create table(:submission_reads, primary_key: false) do
      add :user_id, references(:users, on_delete: :delete_all), null: false, primary_key: true

      add :submission_id, references(:submissions, type: :uuid, on_delete: :delete_all),
        null: false,
        primary_key: true

      add :read, :boolean, null: false, default: true

      timestamps(type: :timestamptz)
    end

    create index(:submission_reads, [:submission_id])

    # Submissions without a row are unread only when they arrived after this
    # time. It starts at now, so a member's existing submissions, and the
    # submissions a team had before a member joined, start as read.
    alter table(:memberships) do
      add :submissions_read_before, :timestamptz, null: false, default: fragment("now()")
    end
  end
end
