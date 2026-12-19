defmodule FormDelegate.Submissions do
  @moduledoc """
  The Submissions context.
  """

  import Ecto.Query, warn: false

  alias Ecto.{Changeset, Multi}
  alias FormDelegate.Accounts.User
  alias FormDelegate.Forms.Form
  alias FormDelegate.Memberships.Membership
  alias FormDelegate.Submissions.{FlaggedType, Submission, SubmissionRead}
  alias FormDelegate.Repo
  alias FormDelegate.Teams.Team

  @doc """
  Returns a paginated list of submissions for a user.

  ## Examples

      iex> list_submissions_of_user(user, params)
      [%Submission{}, ...]

  """
  def list_submissions_of_user(%User{} = user, params) do
    query =
      from s in Submission,
        inner_join: form in Form,
        on: form.user_id == ^user.id and form.id == s.form_id,
        order_by: [desc: s.inserted_at],
        preload: [
          :attachments,
          :flagged_type,
          form:
            {form, [:webhook_integrations, email_integrations: [:email_integration_recipients]]}
        ]

    query
    |> Repo.paginate(params)
  end

  @doc """
  Returns a paginated list of submissions for a team.

  ## Examples

      iex> list_submissions_of_team(team, params)
      {:ok, %Scrivener.Page{entries: [%Submission{}, ...]}}

      iex> list_submissions_of_team(team, %{"form" => "not-a-uuid"})
      {:error, :invalid_form_filter}

  """
  def list_submissions_of_team(%Team{} = team, params, reader \\ nil) do
    with {:ok, form_ids} <- form_filter_ids(params) do
      page =
        team
        |> team_submissions_query()
        |> maybe_select_read(reader)
        |> maybe_filter_by_view(params)
        |> maybe_filter_by_forms(form_ids)
        |> maybe_filter_by_search(params)
        |> Repo.paginate(params)

      {:ok, page}
    end
  end

  @doc """
  Returns a paginated list of submissions from a search.

  @TODO: Allow searches of particular forms.

  ## Examples

      iex> list_search_submissions_of_user(user, params)
      [%Submission{}, ...]

  """
  def list_search_submissions_of_user(%User{} = user, params) do
    query =
      from s in Submission,
        inner_join: form in Form,
        on: form.user_id == ^user.id and form.id == s.form_id,
        where:
          ilike(s.sender, ^"%#{params["query"]}%") or
            fragment("?::text ilike ?", s.fields, ^"%#{params["query"]}%"),
        order_by: [desc: s.inserted_at],
        preload: [
          :attachments,
          :flagged_type,
          form:
            {form, [:webhook_integrations, email_integrations: [:email_integration_recipients]]}
        ]

    query
    |> Repo.paginate(params)
  end

  @doc """
  Returns a paginated list of matching submissions for a team.

  ## Examples

      iex> list_search_submissions_of_team(team, params)
      {:ok, %Scrivener.Page{entries: [%Submission{}, ...]}}

  """
  def list_search_submissions_of_team(%Team{} = team, params) do
    list_submissions_of_team(team, params)
  end

  defp team_submissions_query(%Team{} = team) do
    from s in Submission,
      inner_join: form in Form,
      on: form.id == s.form_id,
      where: form.team_id == ^team.id,
      order_by: [desc: s.inserted_at, desc: s.id],
      preload: [
        :attachments,
        :flagged_type,
        form: {form, [:webhook_integrations, email_integrations: [:email_integration_recipients]]}
      ]
  end

  @doc """
  Counts the submissions in the views that ask for a person's attention.

  `review` is the number held for a decision. `spam` is the number caught as
  spam, automatically or by a member.
  """
  def view_counts(%Team{} = team, %User{} = reader) do
    query = team |> team_submissions_query() |> exclude(:preload) |> exclude(:order_by)

    unread_by_form =
      query
      |> in_view(:inbox)
      |> join_read_state(reader)
      |> where(^unread())
      |> group_by([s], s.form_id)
      |> select([s], {s.form_id, count(s.id)})
      |> Repo.all()
      |> Map.new()

    %{
      review: query |> in_view(:review) |> Repo.aggregate(:count),
      spam: query |> in_view(:spam) |> Repo.aggregate(:count),
      unread: unread_by_form |> Map.values() |> Enum.sum(),
      unread_by_form: unread_by_form
    }
  end

  @doc """
  Marks the team's submissions with these ids as read or unread for one member.

  Ids that are not UUIDs or belong to another team are ignored. Returns the
  number of submissions marked.
  """
  def mark_read(%Team{} = team, %User{} = reader, ids, read?)
      when is_list(ids) and is_boolean(read?) do
    uuids =
      Enum.flat_map(ids, fn id ->
        case Ecto.UUID.cast(id) do
          {:ok, uuid} -> [uuid]
          :error -> []
        end
      end)

    submission_ids =
      from(s in Submission,
        inner_join: form in Form,
        on: form.id == s.form_id,
        where: form.team_id == ^team.id and s.id in ^uuids,
        select: s.id
      )
      |> Repo.all()

    upsert_reads(submission_ids, reader.id, read?)
  end

  @doc false
  def mark_reviewed_read(%Submission{id: id}, reviewer_id) do
    upsert_reads([id], reviewer_id, true)
  end

  defp upsert_reads(submission_ids, user_id, read?) do
    now = DateTime.utc_now()

    rows =
      Enum.map(submission_ids, fn id ->
        %{user_id: user_id, submission_id: id, read: read?, inserted_at: now, updated_at: now}
      end)

    {count, _} =
      Repo.insert_all(SubmissionRead, rows,
        on_conflict: {:replace, [:read, :updated_at]},
        conflict_target: [:user_id, :submission_id]
      )

    count
  end

  @doc "Fills in whether this member has read the submission."
  def put_read(%Submission{} = submission, %User{} = reader) do
    read? =
      from(s in Submission, as: :submission, where: s.id == ^submission.id)
      |> join(:inner, [s], form in Form, on: form.id == s.form_id)
      |> join_read_state(reader)
      |> select(^read())
      |> Repo.one()

    %{submission | read: read?}
  end

  defp maybe_select_read(query, nil), do: query

  defp maybe_select_read(query, %User{} = reader) do
    query |> join_read_state(reader) |> select_merge(^%{read: read()})
  end

  # Expects the submission and its form as the first two bindings.
  defp join_read_state(query, %User{id: user_id}) do
    query
    |> join(:left, [s], r in SubmissionRead,
      as: :read_state,
      on: r.submission_id == s.id and r.user_id == ^user_id
    )
    |> join(:left, [_s, form], m in Membership,
      as: :reader_membership,
      on: m.team_id == form.team_id and m.user_id == ^user_id
    )
  end

  # Someone without a membership, such as an administrator, has no unread mail.
  defp read do
    dynamic(
      [s, read_state: r, reader_membership: m],
      fragment("coalesce(?, ? <= ?, true)", r.read, s.inserted_at, m.submissions_read_before)
    )
  end

  defp unread, do: dynamic(not (^read()))

  defp maybe_filter_by_view(query, %{"view" => "inbox"}), do: in_view(query, :inbox)
  defp maybe_filter_by_view(query, %{"view" => "review"}), do: in_view(query, :review)
  defp maybe_filter_by_view(query, %{"view" => "spam"}), do: in_view(query, :spam)
  defp maybe_filter_by_view(query, _params), do: query

  # The three views never overlap, and together they hold every submission.
  # Spam wins: a manual spam decision sets flagged_at whatever the status was.

  # Delivered mail.
  defp in_view(query, :inbox) do
    where(
      query,
      [s],
      is_nil(s.flagged_at) and s.moderation_status in [:accepted, :approved, :unclassified]
    )
  end

  # Held for a person. Spam caught automatically does not need one.
  defp in_view(query, :review) do
    where(query, [s], is_nil(s.flagged_at) and s.moderation_status in [:review, :pending])
  end

  defp in_view(query, :spam) do
    where(query, [s], s.moderation_status == :spam or not is_nil(s.flagged_at))
  end

  defp maybe_filter_by_forms(query, []), do: query

  defp maybe_filter_by_forms(query, form_ids) do
    where(query, [_s, form], form.id in ^form_ids)
  end

  defp maybe_filter_by_search(query, %{"query" => query_string}) when is_binary(query_string) do
    search = String.trim(query_string)

    if search == "" do
      query
    else
      search_pattern = "%#{search}%"

      where(
        query,
        [s],
        ilike(s.sender, ^search_pattern) or fragment("?::text ilike ?", s.fields, ^search_pattern)
      )
    end
  end

  defp maybe_filter_by_search(query, _params), do: query

  defp form_filter_ids(params) do
    case {Map.has_key?(params, "form"), Map.has_key?(params, "form[]")} do
      {true, true} -> {:error, :invalid_form_filter}
      {true, false} -> cast_form_filter_ids(Map.get(params, "form"))
      {false, true} -> cast_form_filter_ids(Map.get(params, "form[]"))
      {false, false} -> {:ok, []}
    end
  end

  defp cast_form_filter_ids([]), do: {:ok, []}
  defp cast_form_filter_ids(form_id) when is_binary(form_id), do: cast_form_filter_ids([form_id])

  defp cast_form_filter_ids(form_ids) when is_list(form_ids) do
    form_ids
    |> Enum.reduce_while({:ok, []}, fn form_id, {:ok, acc} ->
      case Ecto.UUID.cast(form_id) do
        {:ok, uuid} -> {:cont, {:ok, [uuid | acc]}}
        :error -> {:halt, {:error, :invalid_form_filter}}
      end
    end)
    |> case do
      {:ok, ids} -> {:ok, ids |> Enum.reverse() |> Enum.uniq()}
      {:error, :invalid_form_filter} = error -> error
    end
  end

  defp cast_form_filter_ids(_form_ids), do: {:error, :invalid_form_filter}

  @doc """
  Returns the daily count of recent submission activity of a user for past 365 days.

  ## Examples

      iex> get_submission_activity_of_user(user)
      [%{day, count}, ...]

  """
  def get_submission_activity_of_user(%User{} = user) do
    query =
      from s in Submission,
        inner_join: form in Form,
        on: form.user_id == ^user.id and form.id == s.form_id,
        right_join:
          day in fragment(
            "SELECT generate_series((CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date - INTERVAL '365 days', (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date, '1 day') :: date AS d"
          ),
        on: day.d == fragment("(? AT TIME ZONE 'UTC')::date", s.inserted_at),
        group_by: day.d,
        order_by: day.d,
        select: %{
          day: fragment("date(?)", day.d),
          submission_count: count(s.id)
        }

    Repo.all(query)
  end

  @doc """
  Returns the daily count of recent submission activity for a team for past 365 days.

  ## Examples

      iex> get_submission_activity_of_team(team)
      [%{day, count}, ...]

  """
  def get_submission_activity_of_team(%Team{} = team) do
    query =
      from s in Submission,
        inner_join: form in Form,
        on: form.id == s.form_id and form.team_id == ^team.id,
        right_join:
          day in fragment(
            "SELECT generate_series((CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date - INTERVAL '365 days', (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date, '1 day') :: date AS d"
          ),
        on: day.d == fragment("(? AT TIME ZONE 'UTC')::date", s.inserted_at),
        group_by: day.d,
        order_by: day.d,
        select: %{
          day: fragment("date(?)", day.d),
          submission_count: count(s.id),
          spam_count: filter(count(s.id), not is_nil(s.flagged_at))
        }

    Repo.all(query)
  end

  @doc """
  Gets a single submission.

  Raises `Ecto.NoResultsError` if the Submission does not exist.

  ## Examples

      iex> get_submission!(8f8ef4dd-dfb2-4441-a1ad-dd65c23c7ea7)
      %Submission{}

      iex> get_submission!(00000000-1234-5555-1234-000000000000)
      ** (Ecto.NoResultsError)

  """
  def get_submission!(id) do
    Repo.one!(
      from s in Submission,
        where: s.id == ^id,
        preload: [
          :attachments,
          :flagged_type,
          form: [
            :team,
            :user,
            :webhook_integrations,
            email_integrations: [:email_integration_recipients]
          ]
        ]
    )
  end

  @doc """
  Updates a submission.

  ## Examples

      iex> update_submission(submission, %{field: new_value})
      {:ok, %Submission{}}

      iex> update_submission(submission, %{field: bad_value})
      {:error, %Ecto.Changeset{}}

  """
  def update_submission(%Submission{} = submission, attrs) do
    submission
    |> Submission.update_changeset(attrs)
    |> Repo.update()
  end

  @doc """
  Updates a submission with a flagged status.

  ## Examples

      iex> flag_submission(submission, %{field: new_value})
      {:ok, %Submission{}}

      iex> flag_submission(submission, %{field: bad_value})
      {:error, %Ecto.Changeset{}}

  """
  def flag_submission(%Submission{} = submission, attrs) do
    submission
    |> Submission.flag_submission_changeset(attrs)
    |> Repo.update()
  end

  @doc """
  Creates a submission.

  @TODO: Decouple form and user contexts

  ## Examples

      iex> create_submission(%{field: value})
      {:ok, %Submission{}}

      iex> create_submission(%{field: bad_value})
      {:error, %Ecto.Changeset{}}

  """
  def create_submission(params \\ %{}) do
    Multi.new()
    |> Multi.insert(
      :submission,
      Submission.insert_changeset(%Submission{}, params) |> update_form_submission_count(1)
    )
    |> Multi.update(:submission_with_attachments, fn %{submission: submission} ->
      submission
      |> Repo.preload([
        :attachments,
        :flagged_type,
        form: [:webhook_integrations, email_integrations: [:email_integration_recipients]]
      ])
      |> Submission.update_changeset(params)
    end)
    |> Repo.transaction()
    |> case do
      {:ok, %{submission: _submission, submission_with_attachments: submission_with_attachments}} ->
        {:ok, submission_with_attachments}

      {:error, _failed_operation, failed_value, _changes_so_far} ->
        {:error, failed_value}
    end
  end

  @doc """
  Gets a flagged type or creates a flagged type if it does not already exist.

  ## Examples

      iex> get_or_create_flagged_type(%{type: name})
      %Flagged_Type{}

      iex> get_or_create_flagged_type(%{})
      {:error, %Ecto.Changeset{}}

  """
  def get_or_create_flagged_type(flagged_type_attrs) do
    if type = flagged_type_attrs[:type] do
      Repo.insert!(FlaggedType.changeset(%FlaggedType{}, flagged_type_attrs),
        on_conflict: :nothing,
        conflict_target: [:type]
      )

      Repo.get_by!(FlaggedType, type: type)
    end
  end

  defp update_form_submission_count(changeset, value) do
    if changeset.valid? do
      changeset
      |> Changeset.prepare_changes(fn prepared_changeset ->
        if form_id = Changeset.get_field(prepared_changeset, :form_id) do
          query = from(Form, where: [id: ^form_id])
          prepared_changeset.repo.update_all(query, inc: [submission_count: value])
        end

        prepared_changeset
      end)
    else
      changeset
    end
  end
end
