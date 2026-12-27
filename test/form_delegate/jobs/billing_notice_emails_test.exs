defmodule FormDelegate.Jobs.BillingNoticeEmailsTest do
  use FormDelegate.DataCase
  use Bamboo.Test

  alias FormDelegate.BillingCounts
  alias FormDelegate.Factory
  alias FormDelegate.Jobs.{PaymentFailedEmail, UsageNoticeEmail}
  alias FormDelegate.Memberships.Membership
  alias FormDelegateWeb.MailService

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

  defmodule PickyMailer do
    def handle_config(config), do: config

    def deliver(%{to: [{_, address}]} = email, config) do
      if address == config.refuse do
        send(self(), {:refused_email, email.private[:resend_key]})
        {:error, {:retryable, :unavailable}}
      else
        Bamboo.TestAdapter.deliver(email, config)
      end
    end
  end

  test "billing notices retry private copies with the same keys for current admins" do
    {former, team, membership} = Factory.insert_user_with_membership()
    accepted = add_billing_admin(team)
    refused = add_billing_admin(team)
    period = BillingCounts.current_period_for_team!(team.id)

    jobs = [
      {UsageNoticeEmail, usage_args(team, period)},
      {PaymentFailedEmail, %{"team_id" => team.id, "invoice_id" => "in_1"}}
    ]

    previous = Application.fetch_env!(:form_delegate, MailService)
    on_exit(fn -> Application.put_env(:form_delegate, MailService, previous) end)
    Application.put_env(:form_delegate, MailService, adapter: PickyMailer, refuse: refused)

    attempts =
      for {worker, args} <- jobs do
        job = Oban.Testing.build_job(worker, args, [])
        assert {:error, :unavailable} = worker.perform(job)
        assert_received {:refused_email, key}
        refute_received {:refused_email, _}
        keys = delivered_keys(job, [former.email, accepted])
        refute key in Map.values(keys)
        {worker, job, Map.put(keys, refused, key)}
      end

    # Removing the first admin from delivery also shifts the remaining addresses.
    Repo.update!(change(membership, is_billing_account: false))
    Application.put_env(:form_delegate, MailService, previous)

    for {worker, job, keys} <- attempts do
      assert :ok = worker.perform(%{job | attempt: 2})
      assert delivered_keys(job, [accepted, refused]) == Map.delete(keys, former.email)
    end
  end

  defp add_billing_admin(team) do
    user = Factory.insert(:user)
    Repo.insert!(%Membership{user_id: user.id, team_id: team.id, is_billing_account: true})
    user.email
  end

  defp delivered_keys(job, addresses) do
    emails =
      for _ <- addresses do
        assert_received {:delivered_email, email}
        email
      end

    assert_no_emails_delivered()
    assert length(Enum.uniq_by(emails, &{&1.subject, &1.html_body, &1.text_body})) == 1

    keys =
      for %{to: [{_, address}]} = email <- emails, into: %{} do
        assert email.cc in [nil, []] and email.bcc in [nil, []]
        key = email.private[:resend_key]
        assert String.starts_with?(key, "platform/#{job.worker}/#{job.id}/")
        {address, key}
      end

    assert Enum.sort(Map.keys(keys)) == Enum.sort(addresses)
    assert length(Enum.uniq(Map.values(keys))) == length(addresses)
    keys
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
