defmodule FormDelegate.Repo.Migrations.AddDeletedAtToSubmissions do
  use Ecto.Migration

  def change do
    alter table(:submissions) do
      add :deleted_at, :utc_datetime_usec
    end
  end
end
