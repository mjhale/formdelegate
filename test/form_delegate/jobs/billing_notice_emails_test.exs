defmodule FormDelegate.Jobs.BillingNoticeEmailsTest do
  use FormDelegate.DataCase
  use Bamboo.Test

  alias FormDelegate.BillingCounts
  alias FormDelegate.Factory
  alias FormDelegate.Jobs.{PaymentFailedEmail, UsageNoticeEmail}

  defp usage_args(team, period, overrides \\ %{}) do
    Map.merge(
      %{
        "team_id" => team.id,
        "billing_count_id" => period.id,
        "resource" => "storage",
        "threshold" => "over_limit",
        "used" => 1_200_000_000,
        "limit" => 1_000_000_000,
        "grace_limit" => 2_250_000_000
      },
      overrides
    )
  end

  test "usage notice formats storage amounts" do
    {_user, team, _membership} = Factory.insert_user_with_membership()
    period = BillingCounts.current_period_for_team!(team.id)

    assert :ok = UsageNoticeEmail.perform(%Oban.Job{id: 1, args: usage_args(team, period)})

    assert_receive {:delivered_email, email}
    assert email.subject == "Your Form Delegate team is over its storage limit"
    assert email.text_body =~ "used 1.2 GB, which is more than the 1.0 GB included"
    assert email.html_body =~ "up to 2.3 GB"
  end

  test "usage notice is skipped once the billing period has rolled over" do
    {_user, team, _membership} = Factory.insert_user_with_membership()
    period = BillingCounts.current_period_for_team!(team.id)
    args = usage_args(team, period, %{"billing_count_id" => period.id + 1})

    assert :ok = UsageNoticeEmail.perform(%Oban.Job{id: 1, args: args})
    assert_no_emails_delivered()
  end

  test "notices are skipped when the team has no billing admin" do
    {_user, team, _membership} =
      Factory.insert_user_with_membership([], is_billing_account: false)

    period = BillingCounts.current_period_for_team!(team.id)

    assert :ok = UsageNoticeEmail.perform(%Oban.Job{id: 1, args: usage_args(team, period)})
    assert :ok = PaymentFailedEmail.perform(%Oban.Job{id: 2, args: %{"team_id" => team.id}})
    assert_no_emails_delivered()
  end

  test "payment failure jobs are unique per invoice" do
    Oban.Testing.with_testing_mode(:manual, fn ->
      team_id = Ecto.UUID.generate()
      job = %{team_id: team_id, invoice_id: "in_1"} |> PaymentFailedEmail.new() |> Oban.insert!()

      duplicate =
        %{team_id: team_id, invoice_id: "in_1"} |> PaymentFailedEmail.new() |> Oban.insert!()

      other =
        %{team_id: team_id, invoice_id: "in_2"} |> PaymentFailedEmail.new() |> Oban.insert!()

      assert duplicate.conflict?
      assert duplicate.id == job.id
      refute other.conflict?
    end)
  end
end
