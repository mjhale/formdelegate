defmodule FormDelegate.Repo.Migrations.WidenBillingStorageCount do
  use Ecto.Migration

  def change do
    alter table(:billing_counts) do
      modify(:storage_count, :bigint, from: :integer)
    end
  end
end
