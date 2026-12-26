defmodule FormDelegate.Forms.FormDeletionConcurrencyTest do
  use FormDelegate.DataCase
  use Oban.Testing, repo: FormDelegate.Repo

  import FormDelegate.Factory
  import Phoenix.ConnTest
  import Plug.Conn, only: [put_req_header: 3]

  alias Ecto.Adapters.SQL.Sandbox
  alias FormDelegate.{BillingCounts, Forms}
  alias FormDelegate.Forms.Form
  alias FormDelegate.Jobs.{PurgeForm, SubmissionIntegrations}
  alias FormDelegate.Submissions.{Attachment, Submission}
  alias FormDelegateWeb.Router.Helpers, as: Routes

  @endpoint FormDelegateWeb.Endpoint

  setup do
    :ok = Sandbox.mode(Repo, :manual)
    {:ok, fixture} = unboxed(fn -> Repo.transaction(&seed_team/0) end)
    on_exit(fn -> unboxed(fn -> clean_up(fixture) end) end)
    fixture
  end

  test "two deletes and two restores each move only one slot", %{
    team: team,
    form: form,
    period: period
  } do
    unboxed(fn ->
      delete = fn -> Forms.delete_form(team, form) end
      assert {deleted, {:error, :stale_form_deletion}} = overlap(delete, delete)
      assert deleted.deletion_generation == 1
      assert Repo.reload!(form).deleted_at == deleted.deleted_at
      assert [job] = all_enqueued(worker: PurgeForm, args: %{form_id: form.id})
      assert job.args["deletion_generation"] == 1
      assert_usage(period, 1, 18)

      restore = fn -> Forms.restore_form(team, form.id, 1) end
      assert {_, {:error, :stale_form_deletion}} = overlap(restore, restore)
      assert %{deleted_at: nil, deletion_generation: 1, submission_count: 1} = Repo.reload!(form)
      assert_usage(period, 2, 18)
    end)
  end

  test "restore and Delete now cannot both win, in either order", %{
    team: team,
    form: form,
    period: period
  } do
    unboxed(fn ->
      assert {:ok, _} = Forms.delete_form(team, form)
      restore = fn -> Forms.restore_form(team, form.id, 1) end
      purge = fn -> Forms.purge_form(team, form.id, 1) end
      assert {restored, {:error, :stale_form_deletion}} = overlap(restore, purge)
      assert %{deleted_at: nil, purge_started_at: nil} = Repo.reload!(form)
      assert [scheduled] = all_enqueued(worker: PurgeForm, args: %{form_id: form.id})
      assert_usage(period, 2, 18)

      # The first scheduled job wakes while a new deletion is committing.
      delete_again = fn -> Forms.delete_form(team, restored) end

      assert {%{deletion_generation: 2}, :ok} =
               overlap(delete_again, fn -> PurgeForm.perform(scheduled) end)

      assert %{purge_started_at: nil, deletion_generation: 2} = Repo.reload!(form)
      assert_usage(period, 1, 18)

      purge = fn -> Forms.purge_form(team, form.id, 2) end
      restore = fn -> Forms.restore_form(team, form.id, 2) end
      assert {claimed, {:error, :stale_form_deletion}} = overlap(purge, restore)
      assert claimed.purge_started_at
      assert Repo.reload!(form).purge_started_at == claimed.purge_started_at
      assert [_] = all_enqueued(worker: PurgeForm, state: :available, args: %{form_id: form.id})
      assert_usage(period, 1, 11)
    end)
  end

  test "overlapping scheduled claims resume the same purge and release storage once", %{
    team: team,
    form: form,
    period: period
  } do
    unboxed(fn ->
      assert {:ok, deleted} = Forms.delete_form(team, form)
      Repo.update!(change(deleted, deleted_at: DateTime.add(DateTime.utc_now(), -7, :day)))

      claim = fn -> Forms.claim_purge(team.id, form.id, 1) end
      assert {claimed, {:ok, retry}} = overlap(claim, claim)
      assert claimed.purge_started_at
      assert retry.purge_started_at == claimed.purge_started_at
      assert Repo.reload!(form).purge_started_at == claimed.purge_started_at
      assert {:error, :stale_form_deletion} = Forms.restore_form(team, form.id, 1)
      assert_usage(period, 1, 11)

      assert [job] = all_enqueued(worker: PurgeForm, args: %{form_id: form.id})
      assert :ok = PurgeForm.perform(job)
      refute Repo.get(Form, form.id)
      refute Repo.get_by(Submission, form_id: form.id)
      assert_usage(period, 1, 11)
    end)
  end

  test "a public request past SetForm waits for deletion and receives the existing 404", %{
    team: team,
    form: form,
    period: period
  } do
    unboxed(fn ->
      delete = fn -> Forms.delete_form(team, form) end
      {_, response} = overlap(delete, fn -> submit(form) end)
      assert %{"error" => %{"type" => "PAGE_NOT_FOUND"}} = json_response(response, 404)
      assert Repo.reload!(form).submission_count == 1
      assert Repo.aggregate(from(s in Submission, where: s.form_id == ^form.id), :count) == 1
      refute_enqueued(worker: SubmissionIntegrations, args: %{form_id: form.id})
      assert_usage(period, 1, 18)
    end)
  end

  test "an accepted request keeps its submission and usage when deletion waits for it", %{
    team: team,
    form: form,
    period: period
  } do
    unboxed(fn ->
      intake = fn -> {:ok, submit(form)} end
      assert {response, {:ok, _}} = overlap(intake, fn -> Forms.delete_form(team, form) end)
      assert %{"submission" => "Accepted"} = json_response(response, 202)
      assert Repo.reload!(form).submission_count == 2
      assert %{form_count: 1, submission_count: 3, storage_count: 18} = Repo.reload!(period)
      assert {:ok, _} = Forms.restore_form(team, form.id, 1)
      assert Repo.aggregate(from(s in Submission, where: s.form_id == ^form.id), :count) == 2
      assert %{form_count: 2, submission_count: 3, storage_count: 18} = Repo.reload!(period)
    end)
  end

  defp submit(form) do
    conn = build_conn() |> put_req_header("accept", "application/json")
    post(conn, Routes.submission_path(conn, :create, form.id), %{message: "New inquiry"})
  end

  # Hold the winner's transaction open so the other connection still sees
  # pre-transition data. Only commit once PostgreSQL confirms the lock wait.
  defp overlap(first, second) do
    {:ok, {winner, task}} =
      Repo.transaction(fn ->
        {:ok, winner} = first.()
        {winner, start_competitor(second)}
      end)

    {winner, Task.await(task, 10_000)}
  end

  defp start_competitor(operation) do
    parent = self()

    task =
      Task.async(fn ->
        unboxed(fn ->
          %{rows: [[pid]]} = Repo.query!("SELECT pg_backend_pid()")
          send(parent, {:competing_backend, pid})
          operation.()
        end)
      end)

    assert_receive {:competing_backend, pid}, 5_000
    wait_for_team_lock(pid, System.monotonic_time(:millisecond) + 5_000)
    task
  end

  defp wait_for_team_lock(pid, deadline) do
    sql = "SELECT pg_backend_pid() = ANY(pg_blocking_pids($1))"

    if Repo.query!(sql, [pid]).rows == [[true]] do
      %{rows: [[query]]} = Repo.query!("SELECT query FROM pg_stat_activity WHERE pid = $1", [pid])
      assert query =~ ~s(FROM "teams")
      assert query =~ "FOR UPDATE"
    else
      assert System.monotonic_time(:millisecond) < deadline, "expected a wait on the team lock"
      Process.sleep(10)
      wait_for_team_lock(pid, deadline)
    end
  end

  defp unboxed(fun) do
    Sandbox.unboxed_run(Repo, fn -> Oban.Testing.with_testing_mode(:manual, fun) end)
  end

  defp seed_team do
    {user, team, _} = insert_user_with_membership(confirmed_at: DateTime.utc_now())
    BillingCounts.current_period_for_team!(team.id)

    # A retained sibling makes double decrements visible even with counters clamped at zero.
    [form, _sibling] =
      for bytes <- [7, 11] do
        form = insert(:form, user: user, team: team, submission_count: 1)
        submission = insert(:submission, form: form, moderation_status: :accepted)
        Repo.insert!(%Attachment{submission_id: submission.id, file_size: bytes})
        form
      end

    {:ok, period} = BillingCounts.reconcile_current_period(team.id)
    %{user: user, team: team, form: form, period: period}
  end

  defp clean_up(%{user: user, team: team, form: form}) do
    Repo.delete_all(from j in Oban.Job, where: fragment("?->>'form_id'", j.args) == ^form.id)
    Repo.delete_all(from f in Form, where: f.team_id == ^team.id)
    Repo.delete!(team)
    Repo.delete!(user)
  end

  defp assert_usage(period, forms, bytes) do
    assert %{form_count: ^forms, storage_count: ^bytes, submission_count: 2} =
             Repo.reload!(period)
  end
end
