defmodule FormDelegateWeb.Plugs.SetForm do
  import Ecto.Query, only: [from: 2]
  import Plug.Conn
  import Phoenix.Controller

  def init(_), do: nil

  def call(%{method: "POST"} = conn, opts), do: set_form(conn, opts)

  def call(conn, _opts), do: conn

  defp set_form(%{path_params: %{"form_id" => form_id}} = conn, _opts) do
    with {:ok, uuid} <- Ecto.UUID.cast(form_id),
         form when not is_nil(form) <-
           FormDelegate.Repo.one(
             from f in FormDelegate.Forms.active_query(),
               where: f.id == ^uuid,
               preload: [
                 :user,
                 :webhook_integrations,
                 team: [subscriptions: [:plan]],
                 email_integrations: [:email_integration_recipients]
               ]
           ) do
      assign(conn, :form, form)
    else
      _ ->
        conn
        |> put_status(:not_found)
        |> put_view(FormDelegateWeb.ErrorView)
        |> render(:"404")
        |> halt()
    end
  end
end
