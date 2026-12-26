defmodule FormDelegate.Forms do
  @moduledoc """
  The Forms context.
  """

  import Ecto.Query, warn: false

  alias FormDelegate.Accounts.User
  alias FormDelegate.BillingCounts
  alias FormDelegate.Forms.Form
  alias FormDelegate.Integrations
  alias FormDelegate.Integrations.{EmailIntegration, WebhookIntegration}
  alias FormDelegate.Jobs.PurgeForm
  alias FormDelegate.Repo
  alias FormDelegate.Teams.Team

  @grace_days 7

  @doc "Forms visible to the application, including public submission endpoints."
  def active_query do
    from f in Form, where: is_nil(f.deleted_at)
  end

  @doc """
  Reloads the same active form inside a write transaction. A delete followed by
  a restore also invalidates requests that loaded the previous generation.
  FOR NO KEY UPDATE conflicts with deletion but permits deliveries to hold
  FOR KEY SHARE while waiting on their provider.
  """
  def lock_active_form(%Form{} = form) do
    Repo.one(from f in active_generation_query(form), lock: "FOR NO KEY UPDATE")
  end

  @doc "Whether the form loaded for this request is still active in the same generation."
  def active_generation?(%Form{} = form), do: Repo.exists?(active_generation_query(form))

  defp active_generation_query(form) do
    from f in active_query(),
      where:
        f.id == ^form.id and f.team_id == ^form.team_id and
          f.deletion_generation == ^form.deletion_generation
  end

  @doc """
  Returns the list of forms.

  ## Examples

      iex> list_forms_of_user(user)
      [%Form{}, ...]

  """
  def list_forms_of_user(%User{} = user) do
    Repo.all(
      from f in active_query(),
        where: f.user_id == ^user.id,
        preload: [:webhook_integrations, email_integrations: [:email_integration_recipients]],
        order_by: f.inserted_at
    )
  end

  @doc """
  Returns the list of forms belonging to a team.

  ## Examples

      iex> list_forms_of_team(team)
      [%Form{}, ...]

  """
  def list_forms_of_team(%Team{} = team) do
    Repo.all(
      from f in active_query(),
        where: f.team_id == ^team.id,
        preload: [:webhook_integrations, email_integrations: [:email_integration_recipients]],
        order_by: f.inserted_at
    )
  end

  @doc """
  Gets a single form.

  Raises `Ecto.NoResultsError` if the Form does not exist.

  ## Examples

      iex> get_form!(123)
      %Form{}

      iex> get_form!(456)
      ** (Ecto.NoResultsError)

  """
  def get_form!(id) do
    Repo.one!(
      from f in active_query(),
        preload: [
          [:webhook_integrations, email_integrations: [:email_integration_recipients]],
          :team,
          :user
        ],
        where: f.id == ^id
    )
  end

  @doc """
  Creates a form.

  ## Examples

      iex> create_form(%{field: value})
      {:ok, %Form{}}

      iex> create_form(%{field: bad_value})
      {:error, %Ecto.Changeset{}}

  """
  def create_form(attrs, %User{} = user, %Team{} = team) do
    Repo.transaction(fn ->
      with {:ok, %Form{} = form} <-
             %Form{}
             |> Form.changeset(attrs)
             |> Ecto.Changeset.cast_assoc(:email_integrations,
               with: &EmailIntegration.changeset/2
             )
             |> cast_webhooks()
             |> Ecto.Changeset.put_assoc(:user, user)
             |> Ecto.Changeset.put_assoc(:team, team)
             |> Repo.insert(log: false),
           {:ok, %Form{} = form} <- maybe_verify_email_integrations(form) do
        form
      else
        {:error, status, metadata} when is_atom(status) and is_map(metadata) ->
          Repo.rollback({status, metadata})

        {:error, reason} ->
          Repo.rollback(reason)
      end
    end)
    |> normalize_transaction_result()
  end

  @doc """
  Updates a form.

  ## Examples

      iex> update_form(form, %{field: new_value})
      {:ok, %Form{}}

      iex> update_form(form, %{field: bad_value})
      {:error, %Ecto.Changeset{}}

  """
  def update_form(%Form{} = form, attrs) do
    Repo.transaction(fn ->
      current = lock_active_form(form) || Repo.rollback(:not_found)

      with {:ok, %Form{} = form} <-
             current
             |> Repo.preload([
               :webhook_integrations,
               email_integrations: [:email_integration_recipients]
             ])
             |> Form.changeset(attrs)
             |> Ecto.Changeset.cast_assoc(:email_integrations,
               with: &EmailIntegration.changeset/2
             )
             |> cast_webhooks()
             |> Repo.update(returning: true, log: false),
           {:ok, %Form{} = form} <- maybe_verify_email_integrations(form) do
        form
      else
        {:error, status, metadata} when is_atom(status) and is_map(metadata) ->
          Repo.rollback({status, metadata})

        {:error, reason} ->
          Repo.rollback(reason)
      end
    end)
    |> normalize_transaction_result()
  end

  @doc "Only unclaimed forms still within the restore window, without integration settings."
  def list_deleted_forms_of_team(%Team{id: team_id}) do
    cutoff = DateTime.add(DateTime.utc_now(), -@grace_days, :day)

    from(f in Form,
      where: f.team_id == ^team_id and f.deleted_at > ^cutoff and is_nil(f.purge_started_at),
      order_by: [desc: f.deleted_at, asc: f.id],
      select: map(f, [:id, :name, :deleted_at, :deletion_generation])
    )
    |> Repo.all()
    |> Enum.map(&Map.put(&1, :restore_deadline, restore_deadline(&1)))
  end

  @doc "Release the form slot and schedule cleanup without changing any submissions."
  def delete_form(%Team{} = team, %Form{} = loaded, oban \\ Oban) do
    BillingCounts.with_form_usage(team.id, loaded.id, fn form, now, apply_usage ->
      if form.deleted_at || form.deletion_generation != loaded.deletion_generation do
        Repo.rollback(:stale_form_deletion)
      end

      apply_usage.(:delete)

      deleted =
        form
        |> Ecto.Changeset.change(
          deleted_at: now,
          deletion_generation: form.deletion_generation + 1
        )
        |> Repo.update!()

      enqueue_purge!(deleted, oban, scheduled_at: restore_deadline(deleted))
    end)
  end

  @doc "Restore the matching deletion without editing or re-verifying integrations."
  def restore_form(%Team{} = team, id, generation) do
    BillingCounts.with_form_usage(team.id, id, fn form, now, apply_usage ->
      check_recoverable!(form, generation, now)
      apply_usage.(:restore)
      form |> Ecto.Changeset.change(deleted_at: nil) |> Repo.update!()
    end)
  end

  @doc "Claim a recoverable deletion immediately and queue its permanent cleanup."
  def purge_form(%Team{} = team, id, generation, oban \\ Oban) do
    BillingCounts.with_form_usage(team.id, id, fn form, now, apply_usage ->
      check_recoverable!(form, generation, now)
      form |> claim!(now, apply_usage) |> enqueue_purge!(oban, [])
    end)
  end

  @doc """
  Claim a due deletion before touching storage. A retry can resume an existing
  claim, even for Delete now, without releasing storage a second time.
  """
  def claim_purge(team_id, id, generation) do
    BillingCounts.with_form_usage(team_id, id, fn form, now, apply_usage ->
      cond do
        not matching_deletion?(form, generation) ->
          :stale

        form.purge_started_at ->
          form

        expired?(form, now) ->
          claim!(form, now, apply_usage)

        true ->
          {:snooze, ceil(DateTime.diff(restore_deadline(form), now, :microsecond) / 1_000_000)}
      end
    end)
    |> case do
      {:error, :not_found} -> :stale
      {:ok, %Form{}} = claimed -> claimed
      {:ok, result} -> result
    end
  end

  defp check_recoverable!(form, generation, now) do
    cond do
      not matching_deletion?(form, generation) or not is_nil(form.purge_started_at) ->
        Repo.rollback(:stale_form_deletion)

      expired?(form, now) ->
        Repo.rollback(:form_deletion_expired)

      true ->
        :ok
    end
  end

  defp matching_deletion?(form, generation) do
    not is_nil(form.deleted_at) and form.deletion_generation == generation
  end

  defp restore_deadline(form), do: DateTime.add(form.deleted_at, @grace_days, :day)
  defp expired?(form, now), do: DateTime.compare(now, restore_deadline(form)) != :lt

  defp claim!(form, now, apply_usage) do
    apply_usage.(:claim)
    form |> Ecto.Changeset.change(purge_started_at: now) |> Repo.update!()
  end

  defp enqueue_purge!(form, oban, opts) do
    args = %{
      team_id: form.team_id,
      form_id: form.id,
      deletion_generation: form.deletion_generation
    }

    case Oban.insert(oban, PurgeForm.new(args, opts)) do
      {:ok, _job} -> form
      {:error, _reason} -> Repo.rollback(:form_purge_unavailable)
    end
  end

  @doc """
  Returns an `%Ecto.Changeset{}` for tracking form changes.

  ## Examples

      iex> change_form(form)
      %Ecto.Changeset{source: %Form{}}

  """
  def change_form(%Form{} = form) do
    Form.changeset(form, %{})
  end

  defp cast_webhooks(changeset) do
    params = Map.get(changeset.params || %{}, "webhook_integrations", [])

    if too_many_webhooks?(params) do
      Ecto.Changeset.add_error(changeset, :webhook_integrations, "should have at most 3 item(s)")
    else
      cast_owned_webhooks(changeset, params)
    end
  end

  defp too_many_webhooks?(params) when is_list(params), do: length(params) > 3
  defp too_many_webhooks?(params) when is_map(params), do: map_size(params) > 3
  defp too_many_webhooks?(_params), do: false

  defp cast_owned_webhooks(changeset, params) do
    existing = Ecto.Changeset.get_field(changeset, :webhook_integrations, [])
    owned_ids = MapSet.new(existing, & &1.id)
    entries = if is_map(params), do: Map.values(params), else: params

    foreign_id? =
      is_list(entries) and
        Enum.any?(entries, fn
          %{"id" => id} when not is_nil(id) -> not MapSet.member?(owned_ids, id)
          _ -> false
        end)

    if foreign_id? do
      Ecto.Changeset.add_error(
        changeset,
        :webhook_integrations,
        "contains an unknown integration"
      )
    else
      changeset
      |> Ecto.Changeset.cast_assoc(:webhook_integrations, with: &WebhookIntegration.changeset/2)
      |> validate_webhook_count()
    end
  end

  defp validate_webhook_count(changeset) do
    if length(Ecto.Changeset.get_field(changeset, :webhook_integrations, [])) > 3,
      do:
        Ecto.Changeset.add_error(
          changeset,
          :webhook_integrations,
          "should have at most 3 item(s)"
        ),
      else: changeset
  end

  defp normalize_transaction_result({:ok, %Form{} = form}), do: {:ok, form}

  defp normalize_transaction_result({:error, {:error, status, metadata}}),
    do: {:error, status, metadata}

  defp normalize_transaction_result({:error, {status, metadata}}), do: {:error, status, metadata}
  defp normalize_transaction_result({:error, reason}), do: {:error, reason}

  defp maybe_verify_email_integrations(%Form{} = form) do
    form =
      Repo.preload(
        form,
        [:webhook_integrations, email_integrations: [:email_integration_recipients]],
        force: true
      )

    verification_result =
      form.email_integrations
      |> Enum.filter(&(&1.enabled and &1.email_provider_status == :pending_verification))
      |> Enum.reduce_while(:ok, fn email_integration, _acc ->
        case Integrations.verify_email_integration_provider(email_integration) do
          {:ok, _email_integration} ->
            {:cont, :ok}

          {:error, verification_error} ->
            {:halt,
             {:error, :bad_request,
              %{type: Integrations.verification_error_type(verification_error)}}}
        end
      end)

    case verification_result do
      :ok ->
        {:ok,
         Repo.preload(
           form,
           [:webhook_integrations, email_integrations: [:email_integration_recipients]],
           force: true
         )}

      {:error, _status, _metadata} = error ->
        error
    end
  end
end
