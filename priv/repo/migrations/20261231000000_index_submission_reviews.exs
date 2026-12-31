defmodule FormDelegate.Repo.Migrations.IndexSubmissionReviews do
  use Ecto.Migration

  def change do
    create(
      index(:submissions, [:form_id, :reviewed_at, :id],
        where: "deleted_at IS NULL AND reviewed_at IS NOT NULL AND reviewed_by_id IS NOT NULL"
      )
    )
  end
end
