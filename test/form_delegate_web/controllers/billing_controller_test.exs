defmodule FormDelegateWeb.BillingControllerTest do
  use FormDelegateWeb.ConnCase

  alias FormDelegate.BillingCounts
  alias FormDelegateWeb.Router.Helpers, as: Routes

  setup %{user: user} do
    {:ok, jwt, _claims} = FormDelegateWeb.Guardian.encode_and_sign(user)
    {:ok, jwt: jwt}
  end

  @tag :as_inserted_user
  test "active and trialing teams use their plan at intake, canceled teams fall back to Free",
       %{conn: conn, jwt: jwt, team: team, user: user} do
    user |> FormDelegate.Accounts.User.confirmed_changeset() |> FormDelegate.Repo.update!()
    {:ok, plan} = FormDelegate.Plans.create_plan(%{name: "Paid", limit_submissions: 1_000})

    {:ok, subscription} =
      FormDelegate.Subscriptions.create_subscription(%{
        team_id: team.id,
        plan_id: plan.id,
        stripe_subscription_id: "sub_review",
        stripe_subscription_status: "trialing"
      })

    form = FormDelegate.Factory.insert(:form, user: user, team: team)
    path = "/v1/submissions/#{form.id}"
    period = BillingCounts.current_period_for_team!(team.id)
    {:ok, _} = BillingCounts.update_billing_count(period, %{submission_count: 225})
    json = put_req_header(conn, "accept", "application/json")
    auth = put_req_header(json, "authorization", "Bearer " <> jwt)
    usage = "/v1/teams/#{team.id}/billing/usage"

    assert Enum.any?(json_response(get(auth, "/v1/plans"), 200)["data"], &(&1["id"] == plan.id))

    assert [%{"id" => listed_id}] =
             json_response(get(auth, "/v1/teams/#{team.id}/subscriptions"), 200)["data"]

    assert listed_id == subscription.id

    for status <- ["trialing", "active"] do
      {:ok, _} =
        FormDelegate.Subscriptions.update_subscription(subscription, %{
          stripe_subscription_status: status
        })

      assert get_in(json_response(get(auth, usage), 200), ["data", "plan", "name"]) == "Paid"
      assert json_response(post(json, path, %{message: status}), 202)
    end

    {:ok, _} =
      FormDelegate.Subscriptions.update_subscription(subscription, %{
        stripe_subscription_status: "canceled"
      })

    assert get_in(json_response(get(auth, usage), 200), ["data", "plan", "name"]) == "Free"

    assert json_response(post(json, path, %{message: "after cancellation"}), 503)["error"]["type"] ==
             "PLAN_GRACE_LIMIT_EXCEEDED"

    assert FormDelegate.Repo.reload!(period).submission_count == 227
  end

  describe "GET /v1/teams/:team_id/billing/usage" do
    @tag :as_inserted_user
    test "returns a dated period when the team's only period has no dates", %{
      conn: conn,
      jwt: jwt,
      team: team
    } do
      old = BillingCounts.get_latest_billing_count_of_team(team.id)
      old |> Ecto.Changeset.change(started_at: nil, ended_at: nil) |> FormDelegate.Repo.update!()

      response =
        conn
        |> put_req_header("authorization", "Bearer " <> jwt)
        |> get(Routes.team_billing_usage_path(conn, :usage, team.id))
        |> json_response(200)

      period = BillingCounts.get_latest_billing_count_of_team(team.id)
      refute period.id == old.id
      assert period.ended_at == DateTime.add(period.started_at, 30, :day)

      assert response["data"]["period"] == %{
               "started_at" => DateTime.to_iso8601(period.started_at),
               "ended_at" => DateTime.to_iso8601(period.ended_at)
             }
    end

    @tag :as_inserted_user
    test "returns current plan, period, and usage counters", %{
      conn: conn,
      jwt: jwt,
      team: team,
      user: user
    } do
      FormDelegate.Factory.insert(:form, user: user, team: team)
      {:ok, _billing_count} = BillingCounts.reconcile_current_period(team.id)

      response =
        conn
        |> put_req_header("authorization", "bearer: " <> jwt)
        |> get(Routes.team_billing_usage_path(conn, :usage, team.id))
        |> json_response(200)

      assert %{
               "data" => %{
                 "team_id" => team_id,
                 "plan" => %{"name" => "Free"},
                 "subscription" => nil,
                 "period" => %{"started_at" => _started_at, "ended_at" => _ended_at},
                 "usage" => %{
                   "forms" => %{"used" => 1, "status" => "unlimited"},
                   "submissions" => %{"used" => 0, "status" => "ok"},
                   "storage" => %{
                     "used_bytes" => 0,
                     "limit_bytes" => 1_000_000_000,
                     "status" => "ok"
                   }
                 }
               }
             } = response

      assert team_id == team.id
    end
  end
end
