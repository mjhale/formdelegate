defmodule FormDelegateWeb.ValidationController do
  use FormDelegateWeb, :controller

  alias FormDelegate.Accounts

  # @TODO: Add basic email address validator (e.g., contains '@')
  # @TODO: Add rate limiting?
  def email(conn, %{"email" => email}) do
    render(conn, :email, email: email, is_valid: is_nil(Accounts.get_user_by_email(email)))
  end
end
