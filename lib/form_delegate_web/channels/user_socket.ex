defmodule FormDelegateWeb.UserSocket do
  use Phoenix.Socket

  channel "form_submission:*", FormDelegateWeb.FormSubmissionChannel

  def connect(%{"jwt" => jwt} = _params, socket) do
    case Guardian.Phoenix.Socket.authenticate(socket, FormDelegateWeb.Guardian, jwt) do
      {:ok, authed_socket} ->
        {:ok, authed_socket}

      {:error, _} ->
        :error
    end
  end

  def connect(_params, _socket) do
    :error
  end

  def id(socket), do: "users_socket:#{Guardian.Phoenix.Socket.current_resource(socket).id}"
end
