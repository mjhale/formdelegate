defmodule FormDelegate.Repo.Migrations.SetDefaultPlanStorage do
  use Ecto.Migration

  def change do
    execute(
      "ALTER TABLE plans ALTER COLUMN limit_storage SET DEFAULT 1000000000",
      "ALTER TABLE plans ALTER COLUMN limit_storage SET DEFAULT 5000"
    )
  end
end
