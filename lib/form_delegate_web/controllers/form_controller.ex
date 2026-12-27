defmodule FormDelegateWeb.FormController do
  use FormDelegateWeb, :controller
  plug FormDelegateWeb.Plugs.LoadCurrentTeam
  plug FormDelegateWeb.Plugs.SetPlan when action == :create

  alias FormDelegate.BillingCounts
  alias FormDelegate.{Forms, Forms.Form}
  alias FormDelegate.Submissions.DeliveryLog
  alias FormDelegateWeb.Authorizer

  action_fallback FormDelegateWeb.FallbackController

  def action(%Plug.Conn{assigns: %{current_user: current_user}} = conn, _opts) do
    args = [conn, conn.params, current_user]
    apply(__MODULE__, action_name(conn), args)
  end

  def index(conn, _params, current_user) do
    current_team = conn.assigns.current_team
    current_membership = conn.assigns.current_membership

    with :ok <- Authorizer.authorize(:show_user_forms, current_user, current_membership) do
      forms = Forms.list_forms_of_team(current_team)
      render(conn, "index.json", forms: forms)
    end
  end

  def create(%{assigns: %{plan: plan}} = conn, %{"form" => form_params}, current_user) do
    current_team = conn.assigns.current_team
    current_membership = conn.assigns.current_membership

    with :ok <- Authorizer.authorize(:create_form, current_user, current_membership),
         {:ok, %Form{} = form} <-
           BillingCounts.create_form_with_usage(current_team.id, plan, fn ->
             Forms.create_form(form_params, current_user, current_team)
           end) do
      form =
        FormDelegate.Repo.preload(form, [
          [:webhook_integrations, email_integrations: [:email_integration_recipients]],
          :team,
          :user
        ])

      conn
      |> put_status(:created)
      |> put_resp_header("location", Routes.form_path(conn, :show, form.id))
      |> render("show.json", form: form)
    end
  end

  def show(conn, %{"id" => id}, current_user) do
    current_team = conn.assigns.current_team
    current_membership = conn.assigns.current_membership

    with %Form{} = form <- Forms.get_form!(id),
         :ok <-
           Authorizer.authorize(:show_form, current_user, current_team, current_membership, form) do
      render(conn, "show.json", form: form, delivery_summary: DeliveryLog.summary(form))
    end
  end

  def update(conn, %{"id" => id, "form" => form_params}, current_user) do
    current_team = conn.assigns.current_team
    current_membership = conn.assigns.current_membership

    with %Form{} = form <- Forms.get_form!(id),
         :ok <-
           Authorizer.authorize(
             :update_form,
             current_user,
             current_team,
             current_membership,
             form
           ),
         {:ok, %Form{} = form} <- Forms.update_form(form, form_params) do
      render(conn, "show.json", form: form)
    end
  end

  def delete(conn, %{"id" => id}, current_user) do
    current_team = conn.assigns.current_team
    current_membership = conn.assigns.current_membership

    with %Form{} = form <- Forms.get_form!(id),
         :ok <-
           Authorizer.authorize(
             :delete_form,
             current_user,
             current_team,
             current_membership,
             form
           ),
         {:ok, %Form{} = deleted} <- Forms.delete_form(current_team, form) do
      conn
      |> put_resp_header("content-type", "application/json")
      |> put_resp_header("x-deletion-generation", Integer.to_string(deleted.deletion_generation))
      |> send_resp(:no_content, "")
    end
  end

  def deleted(conn, _params, current_user) do
    with :ok <-
           Authorizer.authorize(:show_user_forms, current_user, conn.assigns.current_membership) do
      json(conn, %{data: Forms.list_deleted_forms_of_team(conn.assigns.current_team)})
    end
  end

  def restore(conn, %{"id" => id} = params, current_user) do
    with :ok <- Authorizer.authorize(:restore_form, current_user, conn.assigns.current_membership),
         {:ok, generation} <- deletion_generation(params),
         {:ok, %Form{}} <- Forms.restore_form(conn.assigns.current_team, id, generation) do
      send_resp(conn, :no_content, "")
    end
  end

  def purge(conn, %{"id" => id} = params, current_user) do
    with :ok <- Authorizer.authorize(:purge_form, current_user, conn.assigns.current_membership),
         {:ok, generation} <- deletion_generation(params),
         {:ok, %Form{}} <- Forms.purge_form(conn.assigns.current_team, id, generation) do
      send_resp(conn, :accepted, "")
    end
  end

  defp deletion_generation(%{"deletion_generation" => generation})
       when is_integer(generation) and generation > 0,
       do: {:ok, generation}

  defp deletion_generation(_params),
    do: {:error, :bad_request, %{type: "INVALID_DELETION_GENERATION"}}
end
