defmodule FormDelegate.Repo.Migrations.CreateUsageNotices do
  use Ecto.Migration

  def change do
    create table(:usage_notices) do
      add :billing_count_id, references(:billing_counts, on_delete: :delete_all), null: false
      add :resource, :string, null: false
      add :threshold, :string, null: false
      add :inserted_at, :utc_datetime_usec, null: false, default: fragment("now()")
    end

    create unique_index(:usage_notices, [:billing_count_id, :resource, :threshold])
  end
end
