defmodule FormDelegate.Plans.PlanTest do
  use ExUnit.Case, async: true

  alias FormDelegate.Plans.Plan

  test "plan changes reject missing and negative limits" do
    plan = %Plan{name: "Paid"}

    for field <- [:limit_forms, :limit_submissions, :limit_storage], value <- [nil, -1] do
      assert %{valid?: false, errors: errors} = Plan.changeset(plan, %{field => value})
      assert Keyword.has_key?(errors, field)
    end
  end
end
