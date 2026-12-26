defmodule FormDelegate.Forms.FormDeletionTest do
  use FormDelegate.DataCase
  use Oban.Testing, repo: FormDelegate.Repo

  import FormDelegate.Factory

  alias FormDelegate.{BillingCounts, Forms, Submissions}
  alias FormDelegate.Integrations.{EmailIntegration, EmailIntegrationRecipient}
  alias FormDelegate.Jobs.{PurgeForm, PurgeSubmission}
  alias FormDelegate.Plans.Plan
  alias FormDelegate.Submissions.{Attachment, Delivery, SubmissionRead}
  alias FormDelegate.Subscriptions.Subscription

  defmodule FailingEngine do
    use FormDelegate.TestObanEngine

    @impl true
    def insert_job(_conf, changeset, _opts) do
      {:error, Ecto.Changeset.add_error(changeset, :args, "synthetic enqueue failure")}
    end
  end

  setup do
    {user, team, _membership} = insert_user_with_membership()
    BillingCounts.current_period_for_team!(team.id)
    form = insert(:form, user: user, team: team, submission_count: 1)
    submission = insert(:submission, form: form, moderation_status: :accepted)
    Repo.insert!(%Attachment{submission_id: submission.id, file_size: 100})
    independent = insert(:submission, form: form, deleted_at: DateTime.utc_now())
    Repo.insert!(%Attachment{submission_id: independent.id, file_size: 30})
    {:ok, period} = BillingCounts.reconcile_current_period(team.id)

    {:ok,
     team: team, form: form, submission: submission, independent: independent, period: period}
  end

  test "delete schedules the exact deadline and restore keeps content and settings", %{
    team: team,
    form: form,
    submission: submission,
    independent: independent,
    period: period
  } do
    integration =
      Repo.insert!(%EmailIntegration{
        form_id: form.id,
        enabled: true,
        integration_type: :email,
        email_provider: :postmark,
        email_provider_status: :pending_verification,
        email_provider_secrets: %{"server_token" => "synthetic"}
      })

    assert 1 = Submissions.mark_read(team, form.user, [submission.id], true)

    Oban.Testing.with_testing_mode(:manual, fn ->
      assert {:ok, deleted} = Forms.delete_form(team, form)
      assert deleted.deletion_generation == 1
      assert is_nil(deleted.purge_started_at)
      assert deleted.submission_count == 1
      assert_usage(period, 0, 100)
      refute_enqueued(worker: PurgeSubmission)

      deadline = DateTime.add(deleted.deleted_at, 7, :day)
      assert [job] = all_enqueued(worker: PurgeForm)
      assert job.scheduled_at == deadline
      assert job.args == %{"team_id" => team.id, "form_id" => form.id, "deletion_generation" => 1}

      assert [entry] = Forms.list_deleted_forms_of_team(team)

      assert entry == %{
               id: form.id,
               name: form.name,
               deleted_at: deleted.deleted_at,
               restore_deadline: deadline,
               deletion_generation: 1
             }

      assert {:snooze, seconds} = Forms.claim_purge(team.id, form.id, 1)
      assert seconds > 0
      assert {:ok, restored} = Forms.restore_form(team, form.id, 1)
      assert is_nil(restored.deleted_at)
      assert restored.deletion_generation == 1
      assert restored.submission_count == 1
      assert_usage(period, 1, 100)
      assert [] = Forms.list_deleted_forms_of_team(team)
      assert :stale = Forms.claim_purge(team.id, form.id, 1)
      assert {:error, :stale_form_deletion} = Forms.restore_form(team, form.id, 1)
    end)

    assert Submissions.put_read(Submissions.get_submission!(submission.id), form.user).read
    assert Repo.reload!(independent).deleted_at == independent.deleted_at
    assert_raise Ecto.NoResultsError, fn -> Submissions.get_submission!(independent.id) end
    assert [email] = Forms.get_form!(form.id).email_integrations
    assert email.id == integration.id
    assert email.enabled and email.email_provider_status == :pending_verification
    assert email.email_provider_secrets == integration.email_provider_secrets
  end

  test "an older deletion cannot affect a restored or re-deleted form", %{team: team, form: form} do
    Oban.Testing.with_testing_mode(:manual, fn ->
      assert {:ok, _} = Forms.delete_form(team, form)
      assert {:ok, restored} = Forms.restore_form(team, form.id, 1)
      assert {:error, :stale_form_deletion} = Forms.delete_form(team, form)
      assert {:ok, %{deletion_generation: 2}} = Forms.delete_form(team, restored)
      assert {:error, :stale_form_deletion} = Forms.restore_form(team, form.id, 1)
      assert {:error, :stale_form_deletion} = Forms.purge_form(team, form.id, 1)
      assert :stale = Forms.claim_purge(team.id, form.id, 1)
      assert is_nil(Repo.reload!(form).purge_started_at)
      assert [_, _] = all_enqueued(worker: PurgeForm)
    end)
  end

  test "expiry blocks both actions even before the delayed worker starts", %{
    team: team,
    form: form
  } do
    expired = DateTime.add(DateTime.utc_now(), -7, :day)
    Repo.update!(change(form, deleted_at: expired, deletion_generation: 1))
    {:ok, period} = BillingCounts.reconcile_current_period(team.id)
    assert_usage(period, 0, 100)
    assert [] = Forms.list_deleted_forms_of_team(team)
    assert {:error, :form_deletion_expired} = Forms.restore_form(team, form.id, 1)
    assert {:error, :form_deletion_expired} = Forms.purge_form(team, form.id, 1)
    assert {:ok, claimed} = Forms.claim_purge(team.id, form.id, 1)
    assert claimed.purge_started_at
    assert_usage(period, 0, 0)
  end

  test "Delete now claims and releases only recoverable bytes once", %{team: team, form: form} do
    sibling = insert(:form, team: team)
    submission = insert(:submission, form: sibling)
    Repo.insert!(%Attachment{submission_id: submission.id, file_size: 50})
    {:ok, period} = BillingCounts.reconcile_current_period(team.id)

    Oban.Testing.with_testing_mode(:manual, fn ->
      assert {:ok, _} = Forms.delete_form(team, form)
      assert {:ok, claimed} = Forms.purge_form(team, form.id, 1)
      assert claimed.purge_started_at
      assert [] = Forms.list_deleted_forms_of_team(team)
      assert {:error, :stale_form_deletion} = Forms.restore_form(team, form.id, 1)
      assert {:error, :stale_form_deletion} = Forms.purge_form(team, form.id, 1)
      assert {:ok, retry} = Forms.claim_purge(team.id, form.id, 1)
      assert retry.purge_started_at == claimed.purge_started_at
      assert [immediate, scheduled] = all_enqueued(worker: PurgeForm)
      assert immediate.state == "available"
      assert scheduled.state == "scheduled"
      assert immediate.args == scheduled.args
      assert %{form_count: 1, storage_count: 50, submission_count: 3} = Repo.reload!(period)
    end)
  end

  test "purge removes dependents without refunding consumed submissions", %{
    team: team,
    form: form,
    submission: submission,
    period: period
  } do
    email =
      Repo.insert!(%EmailIntegration{form_id: form.id, integration_type: :email, enabled: false})

    recipient = insert(:email_integration_recipient, form_integration_id: email.id)

    receipt =
      Repo.insert!(%Delivery{
        submission_id: submission.id,
        form_integration_id: email.id,
        delivered_at: DateTime.utc_now()
      })

    assert 1 = Submissions.mark_read(team, form.user, [submission.id], true)

    Oban.Testing.with_testing_mode(:manual, fn ->
      assert {:ok, _} = Forms.delete_form(team, form)
      assert {:ok, _} = Forms.purge_form(team, form.id, 1)
      assert Repo.get(EmailIntegrationRecipient, recipient.id)
      assert Repo.get(Delivery, receipt.id)
      assert Repo.get_by!(SubmissionRead, submission_id: submission.id).read

      assert [immediate, _scheduled] = all_enqueued(worker: PurgeForm)
      assert :ok = perform_job(PurgeForm, immediate.args)
    end)

    refute Repo.get(EmailIntegration, email.id)
    refute Repo.get(EmailIntegrationRecipient, recipient.id)
    refute Repo.get(Delivery, receipt.id)
    refute Repo.get_by(SubmissionRead, submission_id: submission.id)
    assert {:ok, reconciled} = BillingCounts.reconcile_current_period(team.id)
    assert reconciled.id == period.id
    assert_usage(period, 0, 0)
  end

  test "missing forms and teams are stale for a worker" do
    assert :stale = Forms.claim_purge(Ecto.UUID.generate(), Ecto.UUID.generate(), 1)
    assert :stale = Forms.claim_purge(insert(:team).id, Ecto.UUID.generate(), 1)
  end

  test "both enqueues roll back the row and its usage on failure", %{
    team: team,
    form: form,
    period: period
  } do
    start_supervised!(
      {Oban,
       name: FailingEngine,
       repo: Repo,
       engine: FailingEngine,
       testing: :manual,
       queues: false,
       plugins: false,
       peer: false}
    )

    Oban.Testing.with_testing_mode(:manual, fn ->
      assert {:error, :form_purge_unavailable} = Forms.delete_form(team, form, FailingEngine)
      assert %{deleted_at: nil, deletion_generation: 0} = Repo.reload!(form)
      assert_usage(period, 1, 100)
      refute_enqueued(worker: PurgeForm)

      assert {:ok, _} = Forms.delete_form(team, form)
      assert {:error, :form_purge_unavailable} = Forms.purge_form(team, form.id, 1, FailingEngine)
      assert %{purge_started_at: nil, deletion_generation: 1} = Repo.reload!(form)
      assert_usage(period, 0, 100)
      assert [_] = all_enqueued(worker: PurgeForm)
      assert {:ok, _} = Forms.restore_form(team, form.id, 1)
    end)
  end

  test "restore applies the current form limit only, including a downgrade", %{
    team: team,
    form: form
  } do
    free = Repo.get_by(Plan, name: "Free") || %Plan{name: "Free"}
    Repo.insert_or_update!(change(free, limit_forms: 1, limit_storage: 1, limit_submissions: 0))
    paid = Repo.insert!(%Plan{name: "Paid", limit_forms: 0})

    subscription =
      Repo.insert!(%Subscription{
        team_id: team.id,
        plan_id: paid.id,
        stripe_subscription_id: Ecto.UUID.generate(),
        stripe_subscription_status: "active"
      })

    # Free allows ceil(1 * 2.25) = 3 forms. The bytes and submissions already
    # exceed Free, but restoring a third active form adds neither.
    [first | _] = insert_list(3, :form, team: team)
    {:ok, period} = BillingCounts.reconcile_current_period(team.id)

    Oban.Testing.with_testing_mode(:manual, fn ->
      assert {:ok, _} = Forms.delete_form(team, form)
      canceled = Repo.update!(change(subscription, stripe_subscription_status: "canceled"))
      assert {:error, :form_limit_exceeded} = Forms.restore_form(team, form.id, 1)
      assert Repo.reload!(form).deleted_at
      assert_usage(period, 3, 100)

      assert {:ok, _} = Forms.delete_form(team, first)
      assert {:ok, _} = Forms.restore_form(team, form.id, 1)
      assert_usage(period, 3, 100)

      trial = Repo.update!(change(canceled, stripe_subscription_status: "trialing"))
      assert {:ok, _} = Forms.restore_form(team, first.id, 1)
      assert_usage(period, 4, 100)

      assert {:ok, _} = Forms.delete_form(team, Forms.get_form!(first.id))
      Repo.update!(change(trial, stripe_subscription_status: "active"))
      assert {:ok, _} = Forms.restore_form(team, first.id, 2)
      assert_usage(period, 4, 100)
    end)
  end

  defp assert_usage(period, forms, bytes) do
    assert %{form_count: ^forms, storage_count: ^bytes, submission_count: 2} =
             Repo.reload!(period)
  end
end
