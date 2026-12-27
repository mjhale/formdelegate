defmodule FormDelegate.Submissions do
  @moduledoc """
  The Submissions context.
  """

  import Ecto.Query, warn: false

  alias Ecto.{Changeset, Multi}
  alias FormDelegate.Accounts.User
  alias FormDelegate.Forms
  alias FormDelegate.Jobs.PurgeSubmission
  alias FormDelegate.Memberships.Membership

  alias FormDelegate.Submissions.{
    Attachment,
    Delivery,
    Export,
    FlaggedType,
    Submission,
    SubmissionRead
  }

  alias FormDelegate.Repo
  alias FormDelegate.Teams.Team

  @doc "Visible submissions, with their active parent as the second query binding."
  def visible_query do
    from s in Submission,
      join: form in ^Forms.active_query(),
      on: form.id == s.form_id,
      where: is_nil(s.deleted_at)
  end

  @doc "Visible submissions eligible for delivery, including the active form binding."
  def inbox_query, do: in_view(visible_query(), :inbox)

  @doc "Whether a just-accepted submission still belongs to the same active generation."
  def visible?(%Submission{} = submission) do
    Repo.exists?(
      from [s, form] in visible_query(),
        where:
          s.id == ^submission.id and
            form.deletion_generation == ^submission.form.deletion_generation
    )
  end

  @doc """
  Returns a paginated list of submissions for a user.

  ## Examples

      iex> list_submissions_of_user(user, params)
      [%Submission{}, ...]

  """
  def list_submissions_of_user(%User{} = user, params) do
    query =
      from [s, form] in visible_query(),
        where: form.user_id == ^user.id,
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
        |> maybe_filter_by_delivery(params)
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
      from [s, form] in visible_query(),
        where: form.user_id == ^user.id,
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

  @export_chunk 500

  @doc """
  Prepares an export of the submissions that the same filters list in the inbox.

  Returns the row count and the columns a CSV needs, or
  `{:error, :export_too_large}` above the configured row limit.
  """
  def prepare_export(%Team{} = team, params) do
    with {:ok, form_ids} <- form_filter_ids(params) do
      query =
        team
        |> team_submissions_query()
        |> exclude(:preload)
        |> maybe_filter_by_view(params)
        |> maybe_filter_by_delivery(params)
        |> maybe_filter_by_forms(form_ids)
        |> maybe_filter_by_search(params)

      unordered = exclude(query, :order_by)
      count = Repo.aggregate(unordered, :count)

      if count > export_row_limit() do
        {:error, :export_too_large}
      else
        {:ok,
         %{
           query: query,
           count: count,
           field_keys: export_field_keys(unordered),
           attachment_keys: export_attachment_keys(unordered)
         }}
      end
    end
  end

  @doc """
  Streams a prepared export, folding each encoded piece into `acc` in order.

  `fun` receives the piece and the accumulator and returns `{:cont, acc}` to
  continue or `{:halt, acc}` to stop, for example when the client has gone
  away. Returns the final accumulator.
  """
  def stream_export(%{query: query} = export, format, acc, fun)
      when format in [:csv, :json] and is_function(fun, 2) do
    pieces =
      query
      |> select([s, form], {s, form.name})
      |> Repo.stream(max_rows: @export_chunk)
      |> Stream.chunk_every(@export_chunk)
      |> Stream.map(&encode_export_rows(&1, export, format))

    {:ok, acc} =
      Repo.transaction(
        fn ->
          export |> export_header(format) |> Stream.concat(pieces) |> Enum.reduce_while(acc, fun)
        end,
        timeout: :infinity
      )

    acc
  end

  defp export_header(export, :csv),
    do: [Export.csv_header(export.field_keys, export.attachment_keys)]

  defp export_header(_export, :json), do: []

  defp encode_export_rows(rows, export, format) do
    {submissions, form_names} = Enum.unzip(rows)

    submissions
    |> Repo.preload(:attachments)
    |> Enum.zip(form_names)
    |> Enum.map(fn
      {submission, form_name} when format == :csv ->
        Export.csv_row(submission, form_name, export.field_keys, export.attachment_keys)

      {submission, form_name} ->
        Export.json_row(submission, form_name)
    end)
  end

  defp export_field_keys(query) do
    query
    |> where([s], fragment("jsonb_typeof(?) = 'object'", s.fields))
    |> select([s], %{key: fragment("jsonb_object_keys(?)", s.fields)})
    |> subquery()
    |> select([k], k.key)
    |> distinct(true)
    |> Repo.all()
    |> Enum.sort()
  end

  defp export_attachment_keys(query) do
    ids = select(query, [s], s.id)

    from(a in Attachment,
      where: a.submission_id in subquery(ids),
      distinct: true,
      select: a.field_name
    )
    |> Repo.all()
    |> Enum.sort()
  end

  defp export_row_limit, do: Application.get_env(:form_delegate, :export_row_limit, 50_000)

  @doc """
  Deletes the team's submissions with these ids and queues their purge.

  The submissions disappear from every read at once; a job then removes their
  stored files and the rows. Ids that are not UUIDs, belong to another team or
  are already deleted are ignored. Returns `{submission_id, form_id}` pairs
  for the rows actually deleted.

  Run it inside `BillingCounts.delete_submissions_with_usage/4`, so the
  storage the files used is released in the same transaction.
  """
  def delete_submissions(%Team{} = team, ids) when is_list(ids) do
    now = DateTime.utc_now()

    {_count, deleted} =
      from([s, form] in visible_query(),
        where: form.team_id == ^team.id and s.id in ^cast_uuids(ids),
        select: {s.id, s.form_id}
      )
      |> Repo.update_all(set: [deleted_at: now])

    # The Forms page counts current submissions. Consumed billing usage stays put.
    for {form_id, count} <- Enum.frequencies_by(deleted, &elem(&1, 1)) do
      from(f in Forms.active_query(),
        where: f.id == ^form_id,
        update: [
          set: [submission_count: fragment("GREATEST(? - ?, 0)", f.submission_count, ^count)]
        ]
      )
      |> Repo.update_all([])
    end

    deleted
    |> Enum.map(fn {id, _form_id} -> PurgeSubmission.new(%{submission_id: id}) end)
    |> then(&Oban.insert_all/1)

    {:ok, deleted}
  end

  defp cast_uuids(ids) do
    Enum.flat_map(ids, fn id ->
      case Ecto.UUID.cast(id) do
        {:ok, uuid} -> [uuid]
        :error -> []
      end
    end)
  end

  defp team_submissions_query(%Team{} = team) do
    from [s, form] in visible_query(),
      where: form.team_id == ^team.id,
      order_by: [desc: s.inserted_at, desc: s.id],
      preload: [
        :attachments,
        :deliveries,
        :flagged_type,
        form: {form, [:webhook_integrations, :email_integrations]}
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
    from([s, form] in visible_query(),
      where: form.team_id == ^team.id and s.id in ^cast_uuids(ids)
    )
    |> upsert_reads(reader.id, read?)
  end

  @doc false
  def mark_reviewed_read(%Submission{id: id}, reviewer_id) do
    from(s in visible_query(), where: s.id == ^id)
    |> upsert_reads(reviewer_id, true)
  end

  defp upsert_reads(query, user_id, read?) do
    now = DateTime.utc_now()

    # Check visibility in the same statement that writes the read state.
    rows =
      select(query, [s], %{
        user_id: type(^user_id, :integer),
        submission_id: s.id,
        read: type(^read?, :boolean),
        inserted_at: type(^now, :utc_datetime_usec),
        updated_at: type(^now, :utc_datetime_usec)
      })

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
      from(s in visible_query(), where: s.id == ^submission.id)
      |> join_read_state(reader)
      |> select(^read())
      |> Repo.one!()

    # Moderation returns a freshly locked submission without its delivery log.
    Repo.preload(%{submission | read: read?}, :deliveries)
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

  # Match the rollup without multiplying submissions that have several failures.
  defp maybe_filter_by_delivery(query, %{"delivery" => "failed"}) do
    failures =
      from d in Delivery,
        where: not is_nil(d.failed_at) and is_nil(d.delivered_at),
        select: d.submission_id

    query |> in_view(:inbox) |> where([s], s.id in subquery(failures))
  end

  defp maybe_filter_by_delivery(query, _params), do: query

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
        inner_join: form in ^Forms.active_query(),
        on: form.user_id == ^user.id and form.id == s.form_id and is_nil(s.deleted_at),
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
        inner_join: form in ^Forms.active_query(),
        on: form.id == s.form_id and form.team_id == ^team.id and is_nil(s.deleted_at),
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
      from [s, form] in visible_query(),
        where: s.id == ^id,
        preload: [
          :attachments,
          :deliveries,
          :flagged_type,
          form:
            {form,
             [
               :team,
               :user,
               :webhook_integrations,
               email_integrations: [:email_integration_recipients]
             ]}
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
    update_visible(submission, fn current ->
      # Do not let an edit move a submission to a different, possibly hidden parent.
      if Map.get(attrs, :form_id, Map.get(attrs, "form_id", current.form_id)) == current.form_id do
        Submission.update_changeset(current, attrs)
      else
        current |> Changeset.change() |> Changeset.add_error(:form_id, "cannot be changed")
      end
    end)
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
    update_visible(submission, &Submission.flag_submission_changeset(&1, attrs))
  end

  defp update_visible(submission, changeset) do
    Repo.transaction(fn ->
      current =
        Repo.one(from s in visible_query(), where: s.id == ^submission.id, lock: "FOR UPDATE") ||
          Repo.rollback(:not_found)

      case current
           |> Repo.preload([:attachments, :flagged_type])
           |> changeset.()
           |> Repo.update() do
        {:ok, updated} -> updated
        {:error, reason} -> Repo.rollback(reason)
      end
    end)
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
    changeset = Submission.insert_changeset(%Submission{}, params)

    Multi.new()
    |> Multi.run(:count, fn repo, _ ->
      increment_form_submission_count(repo, Changeset.get_field(changeset, :form_id))
    end)
    |> Multi.insert(:submission, changeset)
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

  defp increment_form_submission_count(_repo, nil), do: {:error, :not_found}

  defp increment_form_submission_count(repo, form_id) do
    query = from f in Forms.active_query(), where: f.id == ^form_id

    case repo.update_all(query, inc: [submission_count: 1]) do
      {1, _} -> {:ok, 1}
      {0, _} -> {:error, :not_found}
    end
  end
end
