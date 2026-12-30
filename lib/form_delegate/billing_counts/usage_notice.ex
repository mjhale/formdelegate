defmodule FormDelegate.BillingCounts.UsageNotice do
  @moduledoc "One row per resource and threshold in a billing period, so each notice is sent once."
  use Ecto.Schema

  schema "usage_notices" do
    field :billing_count_id, :id
    field :resource, Ecto.Enum, values: [:submissions, :storage]
    field :threshold, Ecto.Enum, values: [:warning, :over_limit, :blocked]
    field :inserted_at, :utc_datetime_usec, read_after_writes: true
  end
end
