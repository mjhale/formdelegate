defmodule FormDelegateWeb.FormSubmissionChannel do
  use Phoenix.Channel

  alias FormDelegate.Accounts.User

  def topic(user_id), do: "form_submission:#{user_id}"

  def join("form_submission:" <> _id = requested_topic, _params, socket) do
    with %User{id: id} <- Guardian.Phoenix.Socket.current_resource(socket),
         ^requested_topic <- topic(id) do
      {:ok, socket}
    else
      _ -> {:error, %{reason: "Not authorized"}}
    end
  end
end
