defmodule FormDelegateWeb.SubmissionController do
  use FormDelegateWeb, :controller

  plug :validate_retry_path when action == :retry_delivery

  plug FormDelegateWeb.Plugs.LoadCurrentTeam
       when action in [
              :index,
              :show,
              :retry_delivery,
              :ham,
              :spam,
              :read,
              :recent_activity,
              :export,
              :delete,
              :bulk_delete
            ]

  plug FormDelegateWeb.Plugs.SetForm when action in [:create]
  plug FormDelegateWeb.Plugs.SetPlan when action in [:create, :delete, :bulk_delete]

  @bulk_delete_limit 100

  require Logger

  alias FormDelegate.Accounts.User
  alias FormDelegate.BillingCounts
  alias FormDelegate.Forms
  alias FormDelegate.Forms.Form
  alias FormDelegate.Forms.SubmissionSourcePolicy
  alias FormDelegate.Submissions
  alias FormDelegate.Submissions.{DeliveryLog, Moderation, Submission}
  alias FormDelegate.Teams
  alias FormDelegateWeb.Authorizer
  alias FormDelegateWeb.FormSubmissionChannel
  alias FormDelegateWeb.SubmissionView

  action_fallback FormDelegateWeb.FallbackController

  def action(conn, _opts) do
    args = [conn, conn.params, conn.assigns[:current_user] || :guest]
    apply(__MODULE__, action_name(conn), args)
  end

  def create(%{assigns: %{form: form, plan: plan}} = conn, params, current_user) do
    with :ok <- Authorizer.authorize(:create_submission, current_user),
         :ok <- authorize_submission_source(conn, form),
         :ok <- require_confirmed_owner(form) do
      create_allowed_submission(conn, params, form, plan)
    else
      {:error, _} = denial ->
        # Denials skip the locked intake check. A deletion since SetForm
        # must still return the same 404 as a missing public endpoint.
        if Forms.active_generation?(form), do: denial, else: {:error, :not_found}
    end
  end

  # Reject before persistence, quota accounting, storage, classification, jobs,
  # or broadcasts. A missing or unloaded owner fails closed.
  defp require_confirmed_owner(%Form{user: %User{confirmed_at: confirmed_at}})
       when not is_nil(confirmed_at),
       do: :ok

  defp require_confirmed_owner(_form), do: {:error, :forbidden}

  defp create_allowed_submission(conn, params, form, plan) do
    grouped_submission_params = transform_params_to_submission_map(params, form.id)

    sender_meta_data = %{
      "sender_ip" => remote_addr(conn),
      "sender_referrer" => first_request_header(conn, "referer"),
      "sender_user_agent" => first_request_header(conn, "user-agent")
    }

    merged_params = Map.merge(grouped_submission_params, sender_meta_data)

    # @TODO: Allow submissions without storing attachments if certain storage limits are reached
    case BillingCounts.create_submission_with_usage(
           form,
           plan,
           merged_params["attachments"],
           fn ->
             Submissions.create_submission(merged_params)
           end
         ) do
      {:ok, %Submission{} = submission} ->
        process_accepted_submission(conn, submission)

      {:error, :not_found} ->
        {:error, :not_found}

      {:error, %Ecto.Changeset{errors: [form_id: _form_id_error]}} ->
        Logger.debug("FD: Submission create changeset error for form #{params["form_id"]}")
        {:error, :not_found}

      {:error, %Ecto.Changeset{} = changeset} ->
        {:error, changeset}

      {:error, :plan_grace_limit_exceeded} ->
        {:error, :plan_grace_limit_exceeded}
    end
  end

  defp process_accepted_submission(conn, submission) do
    result =
      case Moderation.classify(submission) do
        {:ok, classified} ->
          classified

        {:error, :not_found} ->
          nil

        {:error, _reason} ->
          Logger.error("FD: Moderation pending for #{submission.id}")
          submission
      end

    # A delete after acceptance suppresses the broadcast and custom redirect,
    # including on the pending-moderation fallback.
    visible = result && Submissions.visible?(result)
    if visible, do: broadcast_submission(result)

    if get_format(conn) == "json" do
      conn |> put_status(:accepted) |> json(%{submission: "Accepted"})
    else
      redirect(conn, external: if(visible, do: success_url(result), else: default_success_url()))
    end
  end

  defp authorize_submission_source(conn, form) do
    case SubmissionSourcePolicy.check(
           form,
           Plug.Conn.get_req_header(conn, "origin"),
           Plug.Conn.get_req_header(conn, "referer")
         ) do
      :ok ->
        :ok

      {:error, reason, observed_host} ->
        :telemetry.execute(
          [:form_delegate, :submission, :source_rejected],
          %{count: 1},
          %{
            form_id: form.id,
            team_id: form.team_id,
            request_id: get_resp_header(conn, "x-request-id") |> List.first(),
            reason: reason,
            observed_host: observed_host
          }
        )

        {:error, :submission_source_not_allowed}
    end
  end

  defp first_request_header(conn, name) do
    case Plug.Conn.get_req_header(conn, name) do
      [value | _rest] -> value
      [] -> ""
    end
  end

  def delete(conn, %{"id" => id}, current_user) do
    current_team = conn.assigns.current_team
    current_membership = conn.assigns.current_membership

    with %Submission{} = submission <- Submissions.get_submission!(id),
         :ok <-
           Authorizer.authorize(
             :delete_submission,
             current_user,
             current_team,
             current_membership,
             submission
           ),
         {:ok, _deleted_ids} <- delete_submissions(conn, current_user, [submission.id]) do
      send_resp(conn, :no_content, "")
    end
  end

  def bulk_delete(conn, %{"ids" => ids}, current_user)
      when is_list(ids) and length(ids) <= @bulk_delete_limit do
    with :ok <-
           Authorizer.authorize(
             :delete_submissions,
             current_user,
             conn.assigns.current_membership
           ),
         {:ok, deleted_ids} <- delete_submissions(conn, current_user, ids) do
      json(conn, %{deleted: length(deleted_ids)})
    end
  end

  def bulk_delete(_conn, _params, _current_user),
    do: {:error, :bad_request, %{type: "INVALID_BULK_DELETE"}}

  defp delete_submissions(%{assigns: %{current_team: team, plan: plan}}, current_user, ids) do
    result =
      BillingCounts.delete_submissions_with_usage(team.id, plan, ids, fn ->
        Submissions.delete_submissions(team, ids)
      end)

    with {:ok, deleted} when deleted != [] <- result do
      {submission_ids, form_ids} = Enum.unzip(deleted)

      # Who deleted what, without any submitted content.
      :telemetry.execute(
        [:form_delegate, :submission, :deleted],
        %{count: length(deleted)},
        %{
          team_id: team.id,
          actor_id: current_user.id,
          submission_ids: submission_ids,
          form_ids: form_ids
        }
      )

      {:ok, submission_ids}
    end
  end

  # Downloads the submissions the same filters list in the inbox.
  def export(conn, params, current_user) do
    current_team = conn.assigns.current_team

    with :ok <-
           Authorizer.authorize(
             :export_submissions,
             current_user,
             conn.assigns.current_membership
           ),
         {:ok, format} <- export_format(params),
         {:ok, export} <- Submissions.prepare_export(current_team, params) do
      conn =
        conn
        |> put_resp_content_type(export_content_type(format))
        |> put_resp_header(
          "content-disposition",
          ~s(attachment; filename="#{export_filename(format)}")
        )
        |> send_chunked(:ok)

      # The stream stops by itself if the client goes away.
      Submissions.stream_export(export, format, conn, &send_export_chunk/2)
    else
      {:error, :invalid_form_filter} ->
        {:error, :bad_request, %{type: "INVALID_FORM_FILTER"}}

      {:error, :invalid_export_format} ->
        {:error, :bad_request, %{type: "INVALID_EXPORT_FORMAT"}}

      {:error, :export_too_large} ->
        {:error, :bad_request, %{type: "EXPORT_TOO_LARGE"}}

      error ->
        error
    end
  end

  defp send_export_chunk(data, conn) do
    case chunk(conn, data) do
      {:ok, conn} -> {:cont, conn}
      {:error, _reason} -> {:halt, conn}
    end
  end

  defp export_format(%{"format" => "json"}), do: {:ok, :json}
  defp export_format(%{"format" => "csv"}), do: {:ok, :csv}
  defp export_format(%{"format" => _other}), do: {:error, :invalid_export_format}
  defp export_format(_params), do: {:ok, :csv}

  defp export_content_type(:csv), do: "text/csv"
  defp export_content_type(:json), do: "application/x-ndjson"

  defp export_filename(format) do
    extension = if format == :csv, do: "csv", else: "ndjson"
    "submissions-#{Date.utc_today()}.#{extension}"
  end

  # Validate before LoadCurrentTeam casts the team ID in its query.
  defp validate_retry_path(%{path_params: params} = conn, _opts) do
    with {:ok, _} <- Ecto.UUID.dump(params["team_id"]),
         {:ok, _} <- Ecto.UUID.dump(params["id"]),
         {id, ""} when id in 1..9_223_372_036_854_775_807 <- Integer.parse(params["delivery_id"]) do
      assign(conn, :delivery_id, id)
    else
      _ -> conn |> FormDelegateWeb.FallbackController.call({:error, :not_found}) |> halt()
    end
  end

  def retry_delivery(conn, %{"id" => id}, current_user) do
    team = conn.assigns.current_team

    with %Submission{} = submission <- DeliveryLog.get_submission(team, id),
         :ok <-
           Authorizer.authorize(
             :update_submission_state,
             current_user,
             team,
             conn.assigns.current_membership,
             submission
           ),
         {:ok, _job} <- DeliveryLog.retry(team, submission, conn.assigns.delivery_id) do
      send_resp(conn, :accepted, "")
    else
      nil -> {:error, :not_found}
      error -> error
    end
  end

  def ham(conn, %{"id" => id}, current_user) do
    current_team = conn.assigns.current_team
    current_membership = conn.assigns.current_membership

    with %Submission{} = submission <- Submissions.get_submission!(id),
         :ok <-
           Authorizer.authorize(
             :update_submission_state,
             current_user,
             current_team,
             current_membership,
             submission
           ),
         {:ok, submission} <-
           Moderation.review(submission, :approved, current_user.id) do
      render(conn, "show.json", submission: Submissions.put_read(submission, current_user))
    end
  end

  def index(conn, %{"summary" => "counts"}, current_user) do
    with :ok <-
           Authorizer.authorize(
             :show_user_submissions,
             current_user,
             conn.assigns.current_membership
           ) do
      json(conn, Submissions.view_counts(conn.assigns.current_team, current_user))
    end
  end

  def index(conn, params, current_user) do
    current_team = conn.assigns.current_team
    current_membership = conn.assigns.current_membership

    with :ok <- Authorizer.authorize(:show_user_submissions, current_user, current_membership),
         {:ok, page} <- Submissions.list_submissions_of_team(current_team, params, current_user) do
      conn
      |> Scrivener.Headers.paginate(page)
      |> render("index.json", submissions: page.entries)
    else
      {:error, :invalid_form_filter} ->
        {:error, :bad_request, %{type: "INVALID_FORM_FILTER"}}

      error ->
        error
    end
  end

  # Marks submissions as read or unread for the signed-in member only.
  def read(conn, %{"ids" => ids, "read" => read?}, current_user)
      when is_list(ids) and is_boolean(read?) do
    with :ok <-
           Authorizer.authorize(
             :show_user_submissions,
             current_user,
             conn.assigns.current_membership
           ) do
      marked = Submissions.mark_read(conn.assigns.current_team, current_user, ids, read?)
      json(conn, %{marked: marked})
    end
  end

  def read(_conn, _params, _current_user), do: {:error, :bad_request, %{type: "INVALID_READ"}}

  def recent_activity(conn, _params, current_user) do
    current_team = conn.assigns.current_team
    current_membership = conn.assigns.current_membership

    with :ok <-
           Authorizer.authorize(
             :show_recent_submission_activity,
             current_user,
             current_membership
           ) do
      activity = Submissions.get_submission_activity_of_team(current_team)

      render(conn, "recent_activity.json", activity: activity)
    end
  end

  def spam(conn, %{"id" => id}, current_user) do
    current_team = conn.assigns.current_team
    current_membership = conn.assigns.current_membership

    with %Submission{} = submission <- Submissions.get_submission!(id),
         :ok <-
           Authorizer.authorize(
             :update_submission_state,
             current_user,
             current_team,
             current_membership,
             submission
           ),
         {:ok, submission} <-
           Moderation.review(submission, :spam, current_user.id) do
      render(conn, "show.json", submission: Submissions.put_read(submission, current_user))
    end
  end

  def show(conn, %{"id" => id}, current_user) do
    current_team = conn.assigns.current_team
    current_membership = conn.assigns.current_membership

    with %Submission{} = submission <- Submissions.get_submission!(id),
         :ok <-
           Authorizer.authorize(
             :show_submission,
             current_user,
             current_team,
             current_membership,
             submission
           ) do
      render(conn, "show.json", submission: Submissions.put_read(submission, current_user))
    end
  end

  # The topic is the creator's own. A creator removed from the team keeps a
  # valid token and may still be joined, so check membership on every send.
  defp broadcast_submission(%Submission{} = submission) do
    %Submission{form: %{user_id: user_id, team_id: team_id}} = submission

    if Teams.member?(team_id, user_id) do
      FormDelegateWeb.Endpoint.broadcast!(
        FormSubmissionChannel.topic(user_id),
        "new_msg",
        Phoenix.View.render(SubmissionView, "show.json", submission: submission)
      )
    end
  end

  defp contains_upload_struct?({_key, %{__struct__: Plug.Upload}}), do: true

  defp contains_upload_struct?({_key, value}) when is_list(value) do
    Enum.all?(value, &match?(%{__struct__: Plug.Upload}, &1))
  end

  defp contains_upload_struct?(_param), do: false

  defp detect_body_field(params) do
    potential_body_fields = ["submission", "content", "body", "message"]

    Enum.find_value(potential_body_fields, &Map.get(params, &1))
  end

  defp detect_sender_field(params) do
    potential_sender_fields = [
      "name",
      "sender",
      "full_name",
      "fullname",
      "your_name",
      "yourname",
      "email",
      "first_name",
      "last_name",
      "company"
    ]

    Enum.find_value(potential_sender_fields, &Map.get(params, &1))
  end

  defp extract_file_params(params) do
    params
    |> Enum.filter(&contains_upload_struct?/1)
    |> Enum.flat_map(fn
      {field, %Plug.Upload{} = file} ->
        [%{"field_name" => field, "file" => file}]

      {field, files} when is_list(files) ->
        Enum.map(files, &%{"field_name" => field, "file" => &1})
    end)
  end

  defp default_success_url do
    String.trim_trailing(Application.fetch_env!(:form_delegate, :frontend_url), "/") <>
      "/submissions/success"
  end

  defp success_url(%Submission{form: form} = submission) do
    case Form.success_page_uri(form.callback_success_url) do
      nil ->
        default_success_url()

      uri when form.callback_success_includes_data ->
        # Preserve the owner's query (including repeated keys) and fragment.
        configured = URI.query_decoder(uri.query || "") |> MapSet.new(fn {key, _} -> key end)

        uploads =
          Enum.map(submission.attachments, fn attachment ->
            {attachment.field_name,
             FormDelegateWeb.AttachmentView.render("attachment.json", %{attachment: attachment}).url}
          end)

        fields =
          Enum.reject(Map.to_list(submission.fields || %{}) ++ uploads, fn {key, _} ->
            MapSet.member?(configured, key)
          end)

        if fields == [],
          do: form.callback_success_url,
          else: URI.to_string(URI.append_query(uri, URI.encode_query(fields)))

      _uri ->
        form.callback_success_url
    end
  end

  defp remote_addr(%Plug.Conn{remote_ip: remote_ip}) do
    case :inet.ntoa(remote_ip) do
      {:error, :einval} ->
        to_string(remote_ip)

      charlist ->
        List.to_string(charlist)
    end
  end

  defp transform_params_to_submission_map(params, form_id) do
    sanitized_params = Map.drop(params, ["form_id", "id"])

    # Separate attachments from other fields
    attachments = extract_file_params(sanitized_params)
    attachment_field_names = Enum.map(attachments, & &1["field_name"]) |> Enum.uniq()
    fields = Map.drop(sanitized_params, attachment_field_names)

    # Merge request params into submission-like map
    #   @TODO: Search through nested param maps
    #   @TODO: Allow users to map submitted form fields into sender/body for improved previews
    %{
      "attachments" => attachments,
      "body" => detect_body_field(sanitized_params),
      "fields" => fields,
      "form_id" => form_id,
      "sender" => detect_sender_field(sanitized_params)
    }
  end
end
