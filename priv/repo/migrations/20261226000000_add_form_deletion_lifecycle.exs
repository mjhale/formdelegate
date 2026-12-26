defmodule FormDelegate.Repo.Migrations.AddFormDeletionLifecycle do
  use Ecto.Migration

  def change do
    alter table(:forms) do
      add(:deleted_at, :utc_datetime_usec)
      add(:purge_started_at, :utc_datetime_usec)
      add(:deletion_generation, :integer, null: false, default: 0)

      modify(:user_id, references(:users, on_delete: :restrict),
        from: references(:users, on_delete: :delete_all)
      )

      modify(:team_id, references(:teams, type: :uuid, on_delete: :restrict),
        from: references(:teams, type: :uuid, on_delete: :delete_all)
      )
    end
  end
end
