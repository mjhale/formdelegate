defmodule FormDelegate.BillingCountsTest do
  use FormDelegate.DataCase

  import Ecto.Query

  alias FormDelegate.BillingCounts
  alias FormDelegate.BillingCounts.{BillingCount, UsageNotice}
  alias FormDelegate.Factory
  alias FormDelegate.Forms
  alias FormDelegate.Memberships.Membership
  alias FormDelegate.Plans.Plan
  alias FormDelegate.Repo
  alias FormDelegate.Submissions.Attachment

  describe "current_period_for_team!/2" do
    test "creates a current period from source usage" do
      {_user, team, _membership} = Factory.insert_user_with_membership()
      now = ~U[2026-01-01 00:00:00.000000Z]

      period = BillingCounts.current_period_for_team!(team.id, now)

      assert period.team_id == team.id
      assert period.started_at == now
      assert period.ended_at == ~U[2026-01-31 00:00:00.000000Z]
      assert period.form_count == 0
      assert period.submission_count == 0
      assert period.storage_count == 0
    end

    test "starts a single period from now when either date is missing" do
      now = ~U[2026-01-01 00:00:00.000000Z]

      for {start, finish} <- [
            {nil, nil},
            {DateTime.add(now, -7, :day), nil},
            {nil, DateTime.add(now, -1, :day)},
            {nil, DateTime.add(now, 60, :day)}
          ] do
        {_user, team, _membership} = Factory.insert_user_with_membership()

        old = Repo.insert!(%BillingCount{team_id: team.id, started_at: start, ended_at: finish})
        period = BillingCounts.current_period_for_team!(team.id, now)

        refute period.id == old.id
        assert period.started_at == now
        assert period.ended_at == DateTime.add(now, 30, :day)
        assert BillingCounts.current_period_for_team!(team.id, now).id == period.id
      end
    end

    test "rolls expired periods forward and resets period submissions" do
      {user, team, _membership} = Factory.insert_user_with_membership()
      Factory.insert(:form, user: user, team: team)

      Repo.insert!(%BillingCount{
        team_id: team.id,
        started_at: ~U[2026-01-01 00:00:00.000000Z],
        ended_at: ~U[2026-01-31 00:00:00.000000Z],
        form_count: 9,
        submission_count: 9,
        storage_count: 9
      })

      period = BillingCounts.current_period_for_team!(team.id, ~U[2026-02-01 00:00:00.000000Z])

      assert period.started_at == ~U[2026-01-31 00:00:00.000000Z]
      assert period.ended_at == ~U[2026-03-02 00:00:00.000000Z]
      assert period.form_count == 1
      assert period.submission_count == 0
      assert period.storage_count == 0
    end

    test "only unclaimed storage carries across initial periods, rollover and reconciliation" do
      {user, team, _membership} = Factory.insert_user_with_membership()
      now = DateTime.utc_now()
      deleted_at = DateTime.add(now, -1, :day)

      active = Factory.insert(:form, user: user, team: team)

      deleted =
        Factory.insert(:form,
          user: user,
          team: team,
          deleted_at: deleted_at,
          deletion_generation: 1
        )

      claimed =
        Factory.insert(:form,
          user: user,
          team: team,
          deleted_at: deleted_at,
          deletion_generation: 1,
          purge_started_at: now
        )

      for {form, size} <- [{active, 5}, {deleted, 20}, {claimed, 80}] do
        submission = Factory.insert(:submission, form: form, inserted_at: deleted_at)
        Repo.insert!(%Attachment{submission_id: submission.id, file_size: size})
      end

      initial = BillingCounts.current_period_for_team!(team.id, DateTime.add(now, -30, :day))
      assert %{form_count: 1, storage_count: 25} = initial

      assert {:ok, %{form_count: 1, storage_count: 25, submission_count: 3}} =
               BillingCounts.reconcile_current_period(team.id, deleted_at)

      rolled = BillingCounts.current_period_for_team!(team.id, now)
      refute rolled.id == initial.id
      assert %{form_count: 1, storage_count: 25, submission_count: 0} = rolled

      assert {:ok, %{form_count: 1, storage_count: 25, submission_count: 0}} =
               BillingCounts.reconcile_current_period(team.id, now)

      assert {:ok, _} = Forms.restore_form(team, deleted.id, 1)
      assert %{form_count: 2, storage_count: 25, submission_count: 0} = Repo.reload!(rolled)
      assert Repo.reload!(initial).submission_count == 3
    end
  end

  describe "usage tracking" do
    test "usage summary rolls forward an undated period" do
      {_user, team, _membership} = Factory.insert_user_with_membership()
      old = Repo.insert!(%BillingCount{team_id: team.id, submission_count: 9})

      summary = BillingCounts.usage_summary(team, plan([]))
      period = BillingCounts.get_latest_billing_count_of_team(team.id)

      refute period.id == old.id
      assert summary.period == %{started_at: period.started_at, ended_at: period.ended_at}
      assert period.ended_at == DateTime.add(period.started_at, 30, :day)
      assert summary.usage.submissions.used == 0
    end

    test "does not increment usage when the wrapped operation fails" do
      {_user, team, _membership} = Factory.insert_user_with_membership()
      plan = plan(limit_forms: 5)

      assert {:error, :failed} =
               BillingCounts.create_form_with_usage(team.id, plan, fn -> {:error, :failed} end)

      period = BillingCounts.current_period_for_team!(team.id)
      assert period.form_count == 0
    end

    test "blocks writes after the grace threshold" do
      {user, team, _membership} = Factory.insert_user_with_membership()
      form = Factory.insert(:form, user: user, team: team)
      plan = plan(limit_submissions: 1)
      period = BillingCounts.current_period_for_team!(team.id)

      {:ok, _period} =
        BillingCounts.update_billing_count(period, %{
          submission_count: ceil(plan.limit_submissions * BillingCounts.grace_multiplier())
        })

      assert {:error, :plan_grace_limit_exceeded} =
               BillingCounts.create_submission_with_usage(form, plan, [], fn ->
                 {:ok, :created}
               end)
    end

    test "paid storage accepts the last byte of grace above 2 GiB and rejects the next" do
      {user, team, _membership} = Factory.insert_user_with_membership()
      form = Factory.insert(:form, user: user, team: team)
      plan = plan(limit_storage: 20_000_000_000)
      limit = 45_000_000_000
      period = BillingCounts.current_period_for_team!(team.id)
      {:ok, _} = BillingCounts.update_billing_count(period, %{storage_count: limit - 1})
      path = Path.join(System.tmp_dir!(), "formdelegate-quota-#{Ecto.UUID.generate()}")
      on_exit(fn -> File.rm(path) end)
      File.write!(path, "x")
      attachments = [%{"file" => %Plug.Upload{path: path}}]

      assert {:ok, :created} =
               BillingCounts.create_submission_with_usage(form, plan, attachments, fn ->
                 {:ok, :created}
               end)

      assert {:error, :plan_grace_limit_exceeded} =
               BillingCounts.create_submission_with_usage(form, plan, attachments, fn ->
                 flunk("over quota")
               end)

      assert BillingCounts.usage_summary(team, plan).usage.storage.status == :blocked
      assert Repo.reload!(period).storage_count == limit
      assert Repo.reload!(period).submission_count == 1
    end

    test "finite form allowance accepts exactly the grace limit" do
      {_user, team, _membership} = Factory.insert_user_with_membership()
      plan = plan(limit_forms: 4)
      period = BillingCounts.current_period_for_team!(team.id)
      {:ok, _} = BillingCounts.update_billing_count(period, %{form_count: 8})

      assert {:ok, :created} =
               BillingCounts.create_form_with_usage(team.id, plan, fn -> {:ok, :created} end)

      assert {:error, :plan_grace_limit_exceeded} =
               BillingCounts.create_form_with_usage(team.id, plan, fn -> flunk("over quota") end)

      assert Repo.reload!(period).form_count == 9
    end

    test "allows unlimited form counts when limit_forms is zero" do
      {_user, team, _membership} = Factory.insert_user_with_membership()
      plan = plan(limit_forms: 0)
      period = BillingCounts.current_period_for_team!(team.id)

      {:ok, _period} = BillingCounts.update_billing_count(period, %{form_count: 500})

      assert {:ok, :created} =
               BillingCounts.create_form_with_usage(team.id, plan, fn -> {:ok, :created} end)
    end
  end

  describe "reconcile_current_period/2" do
    test "recomputes current forms, period submissions, and stored bytes" do
      {user, team, _membership} = Factory.insert_user_with_membership()
      form = Factory.insert(:form, user: user, team: team)
      submission = Factory.insert(:submission, form: form)

      Repo.insert!(%Attachment{
        content_type: "text/plain",
        field_name: "upload",
        file_name: "notes.txt",
        file_size: 1234,
        submission_id: submission.id
      })

      Repo.insert!(%BillingCount{
        team_id: team.id,
        started_at: ~U[2026-01-01 00:00:00.000000Z],
        ended_at: ~U[2027-01-31 00:00:00.000000Z],
        form_count: 0,
        submission_count: 0,
        storage_count: 0
      })

      {:ok, period} =
        BillingCounts.reconcile_current_period(team.id, ~U[2026-01-02 00:00:00.000000Z])

      assert period.form_count == 1
      assert period.submission_count == 1
      assert period.storage_count == 1234
    end

    test "does not restore consumed submission quota after deleting source rows" do
      {user, team, _membership} = Factory.insert_user_with_membership()
      period = BillingCounts.current_period_for_team!(team.id)
      form = Factory.insert(:form, user: user, team: team)
      submission = Factory.insert(:submission, form: form)

      Repo.insert!(%Attachment{
        content_type: "text/plain",
        field_name: "upload",
        file_name: "notes.txt",
        file_size: 1234,
        submission_id: submission.id
      })

      {:ok, reconciled_period} = BillingCounts.reconcile_current_period(team.id)
      assert reconciled_period.submission_count == 1
      assert reconciled_period.form_count == 1
      assert reconciled_period.storage_count == 1234

      Repo.delete!(form)

      {:ok, reconciled_period} = BillingCounts.reconcile_current_period(team.id)
      assert reconciled_period.submission_count == 1
      assert reconciled_period.form_count == 0
      assert reconciled_period.storage_count == 0
      assert reconciled_period.id == period.id
    end
  end

  describe "usage notices" do
    use Bamboo.Test

    defp submit(form, plan) do
      BillingCounts.create_submission_with_usage(form, plan, [], fn -> {:ok, :created} end)
    end

    defp set_submissions(team, count) do
      period = BillingCounts.current_period_for_team!(team.id)
      {:ok, _period} = BillingCounts.update_billing_count(period, %{submission_count: count})
    end

    defp notices(team) do
      period = BillingCounts.current_period_for_team!(team.id)

      Repo.all(
        from n in UsageNotice,
          where: n.billing_count_id == ^period.id,
          order_by: n.id,
          select: {n.resource, n.threshold}
      )
    end

    test "sends one warning to billing admins when usage reaches 80%" do
      {user, team, _membership} = Factory.insert_user_with_membership()
      form = Factory.insert(:form, user: user, team: team)
      member = Factory.insert(:user)
      Repo.insert!(%Membership{user_id: member.id, team_id: team.id, is_billing_account: false})
      plan = plan(limit_submissions: 10)
      set_submissions(team, 7)

      assert {:ok, :created} = submit(form, plan)

      assert [{:submissions, :warning}] = notices(team)
      assert_receive {:delivered_email, email}
      assert email.subject == "Your Form Delegate team is close to its submission limit"
      assert Enum.map(email.to, &elem(&1, 1)) == [user.email]
      assert email.text_body =~ "8 submissions of the 10 submissions"
      assert email.text_body =~ "up to 23 submissions"

      assert {:ok, :created} = submit(form, plan)
      assert [{:submissions, :warning}] = notices(team)
      refute_receive {:delivered_email, _email}
    end

    test "sends an over-limit notice at 100% and a blocked notice at the grace limit" do
      {user, team, _membership} = Factory.insert_user_with_membership()
      form = Factory.insert(:form, user: user, team: team)
      plan = plan(limit_submissions: 10)
      set_submissions(team, 9)

      assert {:ok, :created} = submit(form, plan)
      assert_receive {:delivered_email, over_limit}
      assert over_limit.subject == "Your Form Delegate team is over its submission limit"

      set_submissions(team, 22)
      assert {:ok, :created} = submit(form, plan)
      assert_receive {:delivered_email, blocked}
      assert blocked.subject == "Form Delegate is rejecting new submissions for your team"

      assert [{:submissions, :over_limit}, {:submissions, :blocked}] = notices(team)
    end

    test "a rejected submission records the blocked notice once" do
      {user, team, _membership} = Factory.insert_user_with_membership()
      form = Factory.insert(:form, user: user, team: team)
      plan = plan(limit_submissions: 10)
      set_submissions(team, 23)

      assert {:error, :plan_grace_limit_exceeded} = submit(form, plan)
      assert {:error, :plan_grace_limit_exceeded} = submit(form, plan)

      assert [{:submissions, :blocked}] = notices(team)
      assert_receive {:delivered_email, email}
      assert email.text_body =~ "New submissions are being rejected and are not stored."
      refute_receive {:delivered_email, _email}
    end

    test "sends nothing when the wrapped operation fails" do
      {user, team, _membership} = Factory.insert_user_with_membership()
      form = Factory.insert(:form, user: user, team: team)
      plan = plan(limit_submissions: 10)
      set_submissions(team, 7)

      assert {:error, :failed} =
               BillingCounts.create_submission_with_usage(form, plan, [], fn ->
                 {:error, :failed}
               end)

      assert [] = notices(team)
      refute_receive {:delivered_email, _email}
    end

    test "a new billing period sends its own notice" do
      {user, team, _membership} = Factory.insert_user_with_membership()
      form = Factory.insert(:form, user: user, team: team)
      plan = plan(limit_submissions: 10)
      set_submissions(team, 7)
      assert {:ok, :created} = submit(form, plan)
      assert_receive {:delivered_email, _first}

      old = BillingCounts.current_period_for_team!(team.id)
      past = DateTime.add(DateTime.utc_now(), -60, :second)

      {:ok, _} =
        BillingCounts.update_billing_count(old, %{
          started_at: DateTime.add(past, -30, :day),
          ended_at: past
        })

      set_submissions(team, 7)
      assert {:ok, :created} = submit(form, plan)
      assert [{:submissions, :warning}] = notices(team)
      assert_receive {:delivered_email, _second}
    end
  end

  defp plan(attrs) do
    struct(
      %Plan{
        name: "Test",
        limit_forms: 5,
        limit_submissions: 100,
        limit_storage: 5_000_000
      },
      attrs
    )
  end
end
