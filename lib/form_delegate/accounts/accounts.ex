defmodule FormDelegate.Accounts do
  @moduledoc """
  The Accounts context.
  """

  import Ecto.Query, warn: false

  alias FormDelegate.Repo
  alias FormDelegate.Accounts.Registration
  alias FormDelegate.Accounts.User
  alias FormDelegate.Forms.Form
  alias FormDelegate.Memberships.Membership

  require Logger

  @doc """
  Returns the list of users.

  ## Examples

      iex> list_users()
      [%User{}, ...]

  """
  def list_users do
    user_profiles() |> order_by(:id) |> Repo.all() |> Repo.preload(user_preloads())
  end

  @doc "Fetches a profile with the number of active forms its owner can still use."
  def get_user_profile!(id) do
    user_profiles() |> Repo.get!(id) |> Repo.preload(user_preloads())
  end

  # The legacy users.form_count column is not maintained. Count the filtered
  # association only for profile responses, keeping authentication lightweight.
  defp user_profiles do
    from user in User,
      left_join: form in assoc(user, :forms),
      group_by: user.id,
      select_merge: %{form_count: count(form.id)}
  end

  @doc """
  Gets a single user.

  Raises `Ecto.NoResultsError` if the User does not exist.

  ## Examples

      iex> get_user!(123)
      %User{}

      iex> get_user!(456)
      ** (Ecto.NoResultsError)

  """
  def get_user!(id) do
    Repo.get!(User, id)
    |> Repo.preload(user_preloads())
  end

  @doc """
  Gets a single user by their email address.

  Raises `Ecto.NoResultsError` if the User does not exist.

  ## Examples

      iex> get_user_by_email!("me@domain.com")
      %User{}

      iex> get_user_by_email!("123@domain.com")
      ** (Ecto.NoResultsError)

  """
  def get_user_by_email!(email, preload \\ []) do
    Repo.get_by!(User, email: email)
    |> Repo.preload(preload)
  end

  @doc """
  Gets a single user by their email address.

  ## Examples

      iex> get_user_by_email("me@domain.com")
      %User{}

      iex> get_user_by_email("123@domain.com")
      nil

  """
  def get_user_by_email(email, preload \\ []) do
    Repo.get_by(User, email: email)
    |> Repo.preload(preload)
  end

  @doc """
  Gets a single user by their confirmation token.

  ## Examples

      iex> get_user_by_confirmation_token!("ZsyEMtusL6hWS...")
      %User{}

      iex> get_user_by_confirmation_token!("invalid-token")
      ** (Ecto.NoResultsError)

  """
  def get_user_by_confirmation_token!(token, preload \\ []) do
    Repo.get_by!(User, confirmation_token: token)
    |> Repo.preload(preload)
  end

  @doc """
  Gets a single user by their reset password token.

  ## Examples

      iex> get_user_by_reset_password_token!("ZsyEMtusL6hWS...")
      %User{}

      iex> get_user_by_reset_password_token!("invalid-token")
      ** (Ecto.NoResultsError)

  """
  def get_user_by_reset_password_token!(reset_password_token, preload \\ []) do
    Repo.get_by!(User, reset_password_token: reset_password_token)
    |> Repo.preload(preload)
  end

  @doc """
  Creates a user.

  ## Examples

      iex> create_user(%{field: value})
      {:ok, %User{}}

      iex> create_user(%{field: bad_value})
      {:error, %Ecto.Changeset{}}

  """
  def create_user(attrs \\ %{}) do
    %User{}
    |> User.changeset(attrs)
    |> Repo.insert()
  end

  @doc """
  Updates a user.

  ## Examples

      iex> update_user(user, %{field: new_value})
      {:ok, %User{}}

      iex> update_user(user, %{field: bad_value})
      {:error, %Ecto.Changeset{}}

  """
  def update_user(%User{} = user, attrs) do
    user
    |> User.changeset(attrs)
    |> Repo.update()
  end

  @doc """
  Confirms a user.

  ## Examples

      iex> confirm_user(user)
      {:ok, %User{}}

      iex> confirm_user(user_with_invalid_token)
      {:error, :invalid_or_expired_token}

      iex> confirm_user(user)
      {:error, %Ecto.Changeset{}}

  """
  def confirm_user(%User{} = user) do
    with {:ok, %User{} = user} <- verify_confirmation_token_window(user),
         {:ok, %User{} = user} <- Repo.update(User.confirmed_changeset(user)) do
      {:ok, user}
    end
  end

  @doc """
  Resets a user's confirmation token.

  ## Examples

      iex> reset_user_confirmation(user)
      {:ok, %User{}}

      iex> reset_user_confirmation(user)
      {:error, %Ecto.Changeset{}}

  """
  def reset_user_confirmation(%User{} = user) do
    user
    |> User.reset_confirmation_changeset()
    |> Repo.update()
  end

  @doc """
  Resets a user's password.

  ## Examples

      iex> reset_user_password(user)
      {:ok, %User{}}

      iex> reset_user_password(user)
      {:error, :invalid_or_expired_token}

      iex> reset_user_password(user)
      {:error, %Ecto.Changeset{}}

  """
  def reset_user_password(%User{} = user, params \\ %{}) do
    with {:ok, %User{} = user} <- verify_reset_user_password_token_window(user) do
      user
      |> User.reset_password_changeset(params)
      |> Repo.update()
    end
  end

  @doc """
  Changes a user's password after validating their current password.

  ## Examples

      iex> change_user_password(user, %{current_password: "current", password: "new password"})
      {:ok, %User{}}

      iex> change_user_password(user, %{current_password: "invalid"})
      {:error, %Ecto.Changeset{}}

  """
  def change_user_password(%User{} = user, params \\ %{}) do
    user
    |> User.change_password_changeset(params)
    |> Repo.update()
  end

  @doc """
  Creates a user reset password token.

  ## Examples

      iex> reset_user_confirmation(user)
      {:ok, %User{}}

      iex> reset_user_confirmation(user)
      {:error, %Ecto.Changeset{}}

  """
  def create_reset_password_token(%User{} = user) do
    user
    |> User.reset_password_token_changeset()
    |> Repo.update()
  end

  @doc """
  Deletes a user once all owned forms have been permanently removed and
  their team memberships can be removed.

  ## Examples

      iex> delete_user(user)
      {:ok, %User{}}

      iex> delete_user(user)
      {:error, :user_owns_forms}

  """
  def delete_user(%User{} = user) do
    Repo.transaction(fn ->
      # Lock the owner against new form references until deletion completes.
      user = Repo.one!(from u in User, where: u.id == ^user.id, lock: "FOR UPDATE")

      if Repo.exists?(from f in Form, where: f.user_id == ^user.id) do
        Repo.rollback(:user_owns_forms)
      end

      memberships = lock_user_team_memberships(user)

      with :ok <- validate_user_membership_removal(user, memberships),
           {:ok, %User{} = user} <- Repo.delete(user) do
        user
      else
        {:error, reason} -> Repo.rollback(reason)
      end
    end)
    |> normalize_delete_user_result()
  end

  @doc """
  Returns an `%Ecto.Changeset{}` for tracking user changes.

  ## Examples

      iex> change_user(user)
      %Ecto.Changeset{source: %User{}}

  """
  def change_user(%User{} = user) do
    User.changeset(user, %{})
  end

  @doc """
  Creates a user with a hashed password and confirmation token.

  ## Examples

      iex> register_user(%{field: value})
      {:ok, %User{}}

      iex> register_user(%{field: bad_value})
      {:error, %Ecto.Changeset{}}

  """
  def register_user(attrs \\ %{}, oban \\ Oban) do
    changeset = Registration.changeset(%Registration{}, attrs)

    with %Ecto.Multi{} = multi <- Registration.to_multi(changeset, oban),
         {:ok, %{user: user}} <- Repo.transaction(multi) do
      {:ok, Repo.preload(user, user_preloads())}
    else
      {:error, changeset} ->
        {:error, changeset}

      # A job error is an infrastructure failure, not a problem with the submitted fields.
      {:error, :welcome_email, reason, _changes} ->
        Logger.error(
          "FD: Registration rolled back; welcome email enqueue failed: #{inspect(reason)}"
        )

        {:error, :welcome_email_unavailable}

      {:error, :user, %Ecto.Changeset{} = user_changeset, _changes} ->
        {:error, Registration.put_user_errors(changeset, user_changeset)}

      {:error, _operation, changeset, _changes} ->
        {:error, changeset}
    end
  end

  @doc """
  Authenticates a user based on email and password.

  ## Examples

      iex> authenticate_user(%{email: "me@domain.com", password: "valid"})
      {:ok, %User{}}

      iex> authenticate_user(%{email: "me@domain.com", password: "invalid"})
      {:error, :unauthorized}

  """
  def authenticate_user(%{email: email, password: password}) do
    query = from u in User, where: u.email == ^email

    case Repo.one(query) do
      nil ->
        Pbkdf2.no_user_verify()
        {:error, :invalid_credentials}

      %User{password_hash: password_hash} = user ->
        if Pbkdf2.verify_pass(password, password_hash),
          do: {:ok, user},
          else: {:error, :invalid_credentials}
    end
  end

  @doc false
  defp verify_confirmation_token_window(%User{} = user) do
    if User.confirmation_token_remaining(user) > 0 do
      {:ok, user}
    else
      {:error, :invalid_or_expired_token}
    end
  end

  @doc false
  defp verify_reset_user_password_token_window(%User{reset_password_sent_at: sent_at} = user) do
    confirmation_validity_in_seconds = 5 * (60 * 60 * 24)
    seconds_since_sent_at = DateTime.diff(DateTime.utc_now(), sent_at, :second)
    is_confirmation_valid = seconds_since_sent_at < confirmation_validity_in_seconds

    if is_confirmation_valid do
      {:ok, user}
    else
      {:error, :invalid_or_expired_token}
    end
  end

  defp user_preloads do
    [memberships: [team: [subscriptions: [:plan]]]]
  end

  defp lock_user_team_memberships(%User{id: user_id}) do
    team_ids =
      Repo.all(
        from m in Membership,
          where: m.user_id == ^user_id,
          select: m.team_id,
          order_by: [asc: m.team_id]
      )

    Repo.all(
      from m in Membership,
        where: m.team_id in ^team_ids,
        order_by: [asc: m.team_id, asc: m.inserted_at, asc: m.id],
        lock: "FOR UPDATE"
    )
  end

  defp validate_user_membership_removal(%User{id: user_id}, memberships) do
    memberships
    |> Enum.filter(&(&1.user_id == user_id))
    |> Enum.reduce_while(:ok, fn membership, :ok ->
      team_memberships = Enum.filter(memberships, &(&1.team_id == membership.team_id))

      case validate_membership_removal(membership, team_memberships) do
        :ok -> {:cont, :ok}
        {:error, reason} -> {:halt, {:error, reason}}
      end
    end)
  end

  defp validate_membership_removal(_membership, [_only_membership]),
    do: {:error, :last_team_member}

  defp validate_membership_removal(%Membership{is_billing_account: false}, _memberships), do: :ok

  defp validate_membership_removal(%Membership{is_billing_account: true}, memberships) do
    if Enum.count(memberships, & &1.is_billing_account) == 1 do
      {:error, :last_team_admin}
    else
      :ok
    end
  end

  defp normalize_delete_user_result({:ok, %User{} = user}), do: {:ok, user}
  defp normalize_delete_user_result({:error, reason}), do: {:error, reason}
end
