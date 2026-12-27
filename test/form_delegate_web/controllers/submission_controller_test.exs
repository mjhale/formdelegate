defmodule FormDelegateWeb.SubmissionControllerTest do
  use FormDelegateWeb.ConnCase
  use Oban.Testing, repo: FormDelegate.Repo

  alias FormDelegate.Accounts.User
  alias FormDelegate.BillingCounts
  alias FormDelegate.Forms
  alias FormDelegate.Forms.Form
  alias FormDelegate.Jobs.PurgeForm
  alias FormDelegate.Repo
  alias FormDelegate.Submissions
  alias FormDelegate.Submissions.{Attachment, Delivery, Submission}
  alias FormDelegateWeb.Router.Helpers, as: Routes

  defmodule AkismetProbe do
    @behaviour FormDelegate.Services.Akismet

    @impl true
    def is_spam?(_api_key, _submission) do
      send(Application.fetch_env!(:form_delegate, :akismet_probe_pid), :akismet_called)
      {:ok, false}
    end

    @impl true
    def submit_ham(_api_key, _submission), do: {:ok}

    @impl true
    def submit_spam(_api_key, _submission), do: {:ok}

    @impl true
    def verify_key(_api_key), do: {:ok, "valid"}
  end

  @valid_attrs %{
    message: "I have an issue with an order",
    name: "Drew Fo"
  }

  @valid_attrs_with_spam %{
    message: "This is certainly spam: viagra-test-123.",
    name: "akismet-guaranteed-spam@example.com"
  }

  @invalid_attrs %{}

  setup %{conn: conn, user: user} do
    jwt =
      case FormDelegateWeb.Guardian.encode_and_sign(user) do
        {:ok, jwt, _full_claims} ->
          jwt

        _ ->
          nil
      end

    {:ok, conn: put_req_header(conn, "accept", "application/json"), jwt: jwt}
  end

  describe "create/2" do
    setup [:create_form]

    test "a deleted form returns the existing HTML and JSON 404s", %{conn: conn, form: form} do
      mark_form_deleted(form)
      path = Routes.submission_path(conn, :create, form.id)

      assert %{"error" => %{"type" => "PAGE_NOT_FOUND"}} =
               conn |> post(path, @valid_attrs) |> json_response(404)

      assert conn
             |> put_req_header("accept", "text/html")
             |> post(path, @valid_attrs)
             |> html_response(404) =~ "could not be found"
    end

    test "a live submission reaches the form's creator only while they are on its team", %{
      conn: conn,
      form: %{user: creator}
    } do
      # The creator keeps their original team when removed from this shared team.
      {admin, team, _} = insert_user_with_membership()

      membership =
        Repo.insert!(%FormDelegate.Memberships.Membership{user_id: creator.id, team_id: team.id})

      form = insert(:form, user: creator, team: team)
      FormDelegateWeb.Endpoint.subscribe("form_submission:#{creator.id}")
      path = Routes.submission_path(conn, :create, form.id)

      assert conn |> post(path, @valid_attrs) |> json_response(202)
      assert_receive %Phoenix.Socket.Broadcast{event: "new_msg", payload: payload}
      assert payload.data.form.id == form.id

      assert {:ok, _} = FormDelegate.Teams.remove_membership(admin, team, membership)

      assert conn |> post(path, @valid_attrs) |> json_response(202)
      assert Repo.aggregate(Ecto.assoc(form, :submissions), :count, :id) == 2
      refute_receive %Phoenix.Socket.Broadcast{event: "new_msg"}
    end

    test "a request past SetForm rejects a stale generation before uploads and usage limits", %{
      conn: conn,
      form: form
    } do
      period = BillingCounts.current_period_for_team!(form.team_id)
      {:ok, period} = BillingCounts.update_billing_count(period, %{submission_count: 225})
      FormDelegateWeb.Endpoint.subscribe("form_submission:#{form.user_id}")

      conn = conn |> assign(:form, form) |> assign(:plan, FormDelegate.Plans.get_free_plan())
      upload = %Plug.Upload{path: "/nonexistent/deleted-form.txt", filename: "deleted-form.txt"}
      attrs = %{"form_id" => form.id, "message" => "Too late", "attachment" => upload}
      deleted = mark_form_deleted(form)

      Oban.Testing.with_testing_mode(:manual, fn ->
        assert {:error, :not_found} =
                 FormDelegateWeb.SubmissionController.create(conn, attrs, :guest)

        deleted |> Ecto.Changeset.change(deleted_at: nil) |> Repo.update!()

        assert {:error, :not_found} =
                 FormDelegateWeb.SubmissionController.create(conn, attrs, :guest)

        refute_enqueued(worker: FormDelegate.Jobs.SubmissionIntegrations)
      end)

      assert Repo.reload!(period) == period
      assert Repo.reload!(form).submission_count == 0
      refute Repo.get_by(Submission, form_id: form.id)
      refute_receive %Phoenix.Socket.Broadcast{event: "new_msg"}
    end

    test "stale requests get a 404 even when source or owner checks would deny intake", %{
      conn: conn,
      form: form
    } do
      restricted = restrict_form(form, ["allowed.example"])
      unconfirmed = insert(:form)

      for {loaded, reason} <- [
            {restricted, :submission_source_not_allowed},
            {unconfirmed, :forbidden}
          ] do
        conn = conn |> assign(:form, loaded) |> assign(:plan, FormDelegate.Plans.get_free_plan())
        submit = fn -> FormDelegateWeb.SubmissionController.create(conn, @valid_attrs, :guest) end

        assert {:error, ^reason} = submit.()
        deleted = mark_form_deleted(loaded)
        assert {:error, :not_found} = submit.()
        deleted |> Ecto.Changeset.change(deleted_at: nil) |> Repo.update!()
        assert {:error, :not_found} = submit.()
      end
    end

    test "accepts anonymous submissions for a confirmed owner", %{
      conn: conn,
      form: form
    } do
      assert is_nil(conn.assigns[:current_user])
      assert form.user.confirmed_at

      response =
        conn
        |> post(Routes.submission_path(conn, :create, form.id, @valid_attrs))
        |> json_response(202)

      expected = %{"submission" => "Accepted"}

      assert response == expected

      billing_count = BillingCounts.get_latest_billing_count_of_team(form.team_id)
      assert billing_count.submission_count == 1
      assert Repo.reload!(form).submission_count == 1
    end

    test "accepts and counts a submission when the only billing period is undated", %{
      conn: conn,
      form: form
    } do
      old = Repo.insert!(%FormDelegate.BillingCounts.BillingCount{team_id: form.team_id})

      assert %{"submission" => "Accepted"} =
               conn
               |> post(Routes.submission_path(conn, :create, form.id), @valid_attrs)
               |> json_response(202)

      period = BillingCounts.get_latest_billing_count_of_team(form.team_id)
      refute period.id == old.id
      assert period.ended_at == DateTime.add(period.started_at, 30, :day)
      assert period.form_count == 1
      assert period.submission_count == 1
      assert Repo.get_by(Submission, form_id: form.id)
    end

    test "rejects unconfirmed owners before persistence, quota, storage, jobs or broadcasts", %{
      conn: conn
    } do
      {user, team, _membership} = FormDelegate.Factory.insert_user_with_membership()
      assert is_nil(user.confirmed_at)
      form = FormDelegate.Factory.insert(:form, user: user, team: team)
      FormDelegateWeb.Endpoint.subscribe("form_submission:#{form.user_id}")

      schemas = [Submission, Attachment, FormDelegate.BillingCounts.BillingCount, Oban.Job]
      counts = Enum.map(schemas, &Repo.aggregate(&1, :count, :id))
      billing_count = BillingCounts.get_latest_billing_count_of_team(team.id)
      # A nonexistent upload would fail if attachment storage were reached.
      upload = %Plug.Upload{
        path: "/nonexistent/confirmed-owner-gate.txt",
        filename: "attachment.txt",
        content_type: "text/plain"
      }

      Oban.Testing.with_testing_mode(:manual, fn ->
        response =
          conn
          |> post(
            Routes.submission_path(conn, :create, form.id),
            Map.put(@valid_attrs, :attachment, upload)
          )
          |> json_response(403)

        assert response == %{"error" => %{"code" => 403, "type" => "FORBIDDEN"}}
        refute_enqueued(worker: FormDelegate.Jobs.SubmissionIntegrations)
      end)

      assert Enum.map(schemas, &Repo.aggregate(&1, :count, :id)) == counts
      assert BillingCounts.get_latest_billing_count_of_team(team.id) == billing_count
      assert Repo.reload!(form).submission_count == 0
      refute_receive %Phoenix.Socket.Broadcast{event: "new_msg"}
    end

    test "renders HTML 403 for unconfirmed owners", %{conn: conn} do
      {user, team, _membership} = FormDelegate.Factory.insert_user_with_membership()
      form = FormDelegate.Factory.insert(:form, user: user, team: team)

      conn =
        conn
        |> put_req_header("accept", "text/html")
        |> post(Routes.submission_path(conn, :create, form.id, @valid_attrs))

      assert html_response(conn, 403) =~ "Submission not accepted"
    end

    test "fails closed when the owner association is missing or unloaded", %{
      conn: conn,
      form: form
    } do
      for owner <- [nil, %Ecto.Association.NotLoaded{}] do
        conn = conn |> assign(:form, %{form | user: owner}) |> assign(:plan, nil)

        assert {:error, :forbidden} =
                 FormDelegateWeb.SubmissionController.create(conn, @valid_attrs, :guest)
      end
    end

    test "redirects accepted native submissions to the public success page", %{
      conn: conn,
      form: form
    } do
      previous_frontend_url = Application.get_env(:form_delegate, :frontend_url)
      Application.put_env(:form_delegate, :frontend_url, "http://127.0.0.1:3100")
      on_exit(fn -> Application.put_env(:form_delegate, :frontend_url, previous_frontend_url) end)

      conn =
        conn
        |> put_req_header("accept", "text/html")
        |> post(Routes.submission_path(conn, :create, form.id, @valid_attrs))

      assert redirected_to(conn, 302) == "http://127.0.0.1:3100/submissions/success"
      assert Repo.reload!(form).submission_count == 1
    end

    test "custom confirmation page is for browsers and preserves owner parameters", %{
      conn: conn,
      form: form
    } do
      url = "https://example.test/thanks?lang=en&tag=a&tag=b#receipt"
      form |> Form.changeset(%{callback_success_url: url}) |> Repo.update!()
      path = "/v1/submissions/#{form.id}"
      html = put_req_header(conn, "accept", "text/html")
      attrs = %{message: "Hello & thanks +", lang: "other"}
      assert redirected_to(post(html, path, attrs)) == url
      assert json_response(post(conn, path, attrs), 202) == %{"submission" => "Accepted"}

      Repo.reload!(form)
      |> Form.changeset(%{callback_success_includes_data: true})
      |> Repo.update!()

      redirect = post(html, path, attrs) |> redirected_to() |> URI.parse()
      assert redirect.fragment == "receipt"

      assert Enum.to_list(URI.query_decoder(redirect.query)) ==
               [{"lang", "en"}, {"tag", "a"}, {"tag", "b"}, {"message", "Hello & thanks +"}]
    end

    test "rejects invalid success URLs on save and uses the default for old invalid URLs", %{
      conn: conn,
      form: form
    } do
      for invalid <- [
            "/thanks",
            "https://",
            "mailto:hello@example.test",
            "https://example.test:70000"
          ] do
        refute Form.changeset(form, %{callback_success_url: invalid}).valid?
      end

      form |> Ecto.Changeset.change(callback_success_url: "/old-local-path") |> Repo.update!()
      html = put_req_header(conn, "accept", "text/html")
      response = post(html, "/v1/submissions/#{form.id}", @valid_attrs)
      assert URI.parse(redirected_to(response)).path == "/submissions/success"
    end

    test "native form posts render missing form, invalid fields and quota errors", %{
      conn: conn,
      form: form
    } do
      html = put_req_header(conn, "accept", "text/html")

      for id <- ["invalid-id", Ecto.UUID.generate()] do
        assert html_response(post(html, "/v1/submissions/#{id}", @valid_attrs), 404) =~
                 "could not be found"

        assert json_response(post(conn, "/v1/submissions/#{id}", @valid_attrs), 404)["error"][
                 "type"
               ] == "PAGE_NOT_FOUND"
      end

      path = "/v1/submissions/#{form.id}"
      assert html_response(post(html, path, %{}), 422) =~ "Check the form fields"
      period = BillingCounts.current_period_for_team!(form.team_id)
      {:ok, _} = BillingCounts.update_billing_count(period, %{submission_count: 224})
      assert json_response(post(conn, path, @valid_attrs), 202)
      assert html_response(post(html, path, @valid_attrs), 503) =~ "usage limit"

      assert json_response(post(conn, path, @valid_attrs), 503)["error"]["type"] ==
               "PLAN_GRACE_LIMIT_EXCEEDED"

      assert Repo.reload!(period).submission_count == 225
      assert Repo.reload!(form).submission_count == 1
    end

    @tag :debug
    test "Responds with accepted with @valid_attrs_with_spam", %{
      conn: conn,
      form: form
    } do
      response =
        conn
        |> post(Routes.submission_path(conn, :create, form.id, @valid_attrs_with_spam))
        |> json_response(202)

      expected = %{"submission" => "Accepted"}

      assert response == expected
    end

    test "Responds with error with @invalid_attrs for existant form", %{
      conn: conn,
      form: form
    } do
      period = BillingCounts.current_period_for_team!(form.team_id)

      conn =
        conn
        |> post(Routes.submission_path(conn, :create, form.id, @invalid_attrs))

      assert json_response(conn, 422)

      billing_count = BillingCounts.get_latest_billing_count_of_team(form.team_id)
      assert billing_count.submission_count == period.submission_count
    end

    test "rejects nested fields without enqueueing integrations", %{
      conn: conn,
      form: form
    } do
      period = BillingCounts.current_period_for_team!(form.team_id)

      Oban.Testing.with_testing_mode(:manual, fn ->
        response =
          conn
          |> post(
            Routes.submission_path(conn, :create, form.id, %{
              message: "I have an issue with an order",
              metadata: %{topic: "support"}
            })
          )
          |> json_response(422)

        assert response == %{
                 "error" => %{
                   "code" => 422,
                   "errors" => %{"fields" => ["is invalid"]},
                   "type" => "UNPROCESSABLE_ENTITY"
                 }
               }

        billing_count = BillingCounts.get_latest_billing_count_of_team(form.team_id)
        assert billing_count.submission_count == period.submission_count
        refute_enqueued(worker: FormDelegate.Jobs.SubmissionIntegrations)
      end)
    end

    test "Responds with :not_found  error for nonexistant form", %{
      conn: conn
    } do
      conn =
        conn
        |> post(Routes.submission_path(conn, :create, Ecto.UUID.generate(), @valid_attrs))

      assert json_response(conn, 404)
    end

    test "accepts an allowed Origin for a restricted form", %{conn: conn, form: form} do
      form = restrict_form(form, ["allowed.example"])

      response =
        conn
        |> put_req_header("origin", "https://allowed.example")
        |> post(Routes.submission_path(conn, :create, form.id, @valid_attrs))
        |> json_response(202)

      assert response == %{"submission" => "Accepted"}
    end

    test "accepts an allowed Referer when Origin is absent", %{conn: conn, form: form} do
      form = restrict_form(form, ["allowed.example"])

      response =
        conn
        |> put_req_header("referer", "https://allowed.example/contact?campaign=test")
        |> post(Routes.submission_path(conn, :create, form.id, @valid_attrs))
        |> json_response(202)

      assert response == %{"submission" => "Accepted"}
    end

    test "rejects a disallowed source before every submission side effect", %{
      conn: conn,
      form: form
    } do
      form = restrict_form(form, ["allowed.example"])
      previous_akismet_api = Application.fetch_env!(:form_delegate, :akismet_api)
      Application.put_env(:form_delegate, :akismet_api, AkismetProbe)
      Application.put_env(:form_delegate, :akismet_probe_pid, self())

      on_exit(fn ->
        Application.put_env(:form_delegate, :akismet_api, previous_akismet_api)
        Application.delete_env(:form_delegate, :akismet_probe_pid)
      end)

      event_name = [:form_delegate, :submission, :source_rejected]
      handler_id = "submission-source-test-#{System.unique_integer([:positive, :monotonic])}"
      test_pid = self()

      :telemetry.attach(
        handler_id,
        event_name,
        fn event, measurements, metadata, _config ->
          send(test_pid, {:submission_source_event, event, measurements, metadata})
        end,
        nil
      )

      on_exit(fn -> :telemetry.detach(handler_id) end)

      FormDelegateWeb.Endpoint.subscribe("form_submission:#{form.user_id}")

      submission_count = Repo.aggregate(Submission, :count, :id)
      attachment_count = Repo.aggregate(Attachment, :count, :id)
      billing_count = BillingCounts.get_latest_billing_count_of_team(form.team_id)
      billing_count_rows = Repo.aggregate(FormDelegate.BillingCounts.BillingCount, :count, :id)

      Oban.Testing.with_testing_mode(:manual, fn ->
        response =
          conn
          |> put_req_header("origin", "https://evil.example")
          |> post(Routes.submission_path(conn, :create, form.id, @valid_attrs))
          |> json_response(403)

        assert response == %{
                 "error" => %{
                   "code" => 403,
                   "type" => "SUBMISSION_SOURCE_NOT_ALLOWED"
                 }
               }

        refute_enqueued(worker: FormDelegate.Jobs.SubmissionIntegrations)
      end)

      assert Repo.aggregate(Submission, :count, :id) == submission_count
      assert Repo.aggregate(Attachment, :count, :id) == attachment_count
      assert Repo.reload!(form).submission_count == form.submission_count

      reloaded_billing_count = BillingCounts.get_latest_billing_count_of_team(form.team_id)
      assert reloaded_billing_count == billing_count

      assert Repo.aggregate(FormDelegate.BillingCounts.BillingCount, :count, :id) ==
               billing_count_rows

      refute_receive :akismet_called
      refute_receive %Phoenix.Socket.Broadcast{event: "new_msg"}

      assert_receive {:submission_source_event, ^event_name, %{count: 1}, metadata}
      assert metadata.form_id == form.id
      assert metadata.team_id == form.team_id
      assert metadata.reason == :host_mismatch
      assert metadata.observed_host == "evil.example"
      refute Map.has_key?(metadata, :fields)
    end

    test "restricted forms fail closed for missing, null, and malformed sources", %{
      form: form
    } do
      form = restrict_form(form, ["allowed.example"])

      sources = [nil, "null", "not a URL"]

      for source <- sources do
        conn = build_conn() |> put_req_header("accept", "application/json")
        conn = if source, do: put_req_header(conn, "origin", source), else: conn

        response =
          conn
          |> post(Routes.submission_path(conn, :create, form.id, @valid_attrs))
          |> json_response(403)

        assert response["error"]["type"] == "SUBMISSION_SOURCE_NOT_ALLOWED"
      end
    end

    test "renders a generic HTML 403 without exposing source rules", %{conn: conn, form: form} do
      form = restrict_form(form, ["allowed.example"])

      conn =
        conn
        |> delete_req_header("accept")
        |> put_req_header("accept", "text/html")
        |> put_req_header("origin", "https://evil.example")
        |> post(Routes.submission_path(conn, :create, form.id, @valid_attrs))

      body = html_response(conn, 403)

      assert body =~ "This form cannot accept submissions from this website."
      refute body =~ "allowed.example"
      refute body =~ "evil.example"
    end
  end

  describe "public uploads and form cleanup" do
    setup [:create_form, :use_local_storage]

    setup %{conn: conn, form: form, storage_root: root} do
      source = Path.join(root, "notes.txt")
      File.write!(source, "notes")
      upload = %Plug.Upload{path: source, filename: "notes.txt", content_type: "text/plain"}
      {:ok, path: Routes.submission_path(conn, :create, form.id), upload: upload}
    end

    test "an unsafe field rejects the whole batch before any sibling file is stored", %{
      conn: conn,
      form: form,
      path: path,
      upload: upload,
      storage_root: root
    } do
      period = BillingCounts.current_period_for_team!(form.team_id)

      attrs = %{
        "message" => "With attachments",
        "documents/notes" => upload,
        "extra/../notes" => upload
      }

      assert %{
               "error" => %{
                 "type" => "UNPROCESSABLE_ENTITY",
                 "errors" => %{"attachments" => [_ | _]}
               }
             } =
               conn |> post(path, attrs) |> json_response(422)

      refute File.exists?(Path.join(root, "uploads"))
      refute Repo.get_by(Submission, form_id: form.id)
      assert Repo.reload!(form).submission_count == 0
      assert Repo.reload!(period) == period
    end

    test "a nested field survives soft deletion and its actual file is purged", %{
      conn: conn,
      form: form,
      path: path,
      upload: upload,
      storage_root: root
    } do
      attrs = %{"message" => "With attachment", "documents/notes" => upload}

      Oban.Testing.with_testing_mode(:manual, fn ->
        assert json_response(post(conn, path, attrs), 202)
        submission = Repo.get_by!(Submission, form_id: form.id)
        attachment = Repo.get_by!(Attachment, submission_id: submission.id)
        assert attachment.field_name == "documents/notes"
        stored = stored_file_path(root, attachment)
        assert {:ok, deleted} = Forms.delete_form(form.team, form)
        assert File.read!(stored) == "notes"
        assert {:ok, _} = Forms.purge_form(form.team, form.id, deleted.deletion_generation)
        assert [job] = all_enqueued(worker: PurgeForm, state: :available)
        assert :ok = perform_job(PurgeForm, job.args)
        refute File.exists?(stored)
        refute Repo.get(Attachment, attachment.id)
      end)
    end
  end

  describe "index/3" do
    @tag :as_inserted_user
    test "Responds with a list of user submissions", %{
      conn: conn,
      jwt: jwt,
      user: user,
      team: team
    } do
      form = FormDelegate.Factory.insert(:form, user: user, team: team)
      submission = FormDelegate.Factory.insert(:submission, form: form)

      response =
        conn
        |> put_req_header("authorization", "bearer: " <> jwt)
        |> get(Routes.submission_path(conn, :index))
        |> json_response(200)

      expected = %{
        "data" => [
          %{
            "body" => submission.body,
            "moderation_status" => "pending",
            "spam_assessment" => nil,
            "reviewed_at" => nil,
            "reviewed_by_id" => nil,
            "read" => false,
            "data" => %{"message" => "Content submission body"},
            "deliveries" => [],
            "delivery_state" => nil,
            "flagged_at" => nil,
            "flagged_type" => nil,
            "form" => %{"id" => form.id, "name" => form.name},
            "id" => submission.id,
            "inserted_at" => DateTime.to_iso8601(submission.inserted_at),
            "sender" => submission.sender,
            "sender_ip" => nil,
            "sender_referrer" => nil,
            "sender_user_agent" => nil,
            "updated_at" => DateTime.to_iso8601(submission.updated_at)
          }
        ]
      }

      assert response == expected
    end

    @tag :as_inserted_user
    test "inbox, review and spam views split this workspace's submissions", %{
      conn: conn,
      jwt: jwt,
      user: user,
      team: team
    } do
      form = FormDelegate.Factory.insert(:form, user: user, team: team)
      other = FormDelegate.Factory.insert(:form, user: user, team: team)
      outsider = FormDelegate.Factory.insert(:form, team: FormDelegate.Factory.insert(:team))
      FormDelegate.Factory.insert(:submission, form: outsider, moderation_status: :review)
      FormDelegate.Factory.insert(:submission, form: outsider, moderation_status: :spam)

      insert = fn form, attrs ->
        FormDelegate.Factory.insert(:submission, [form: form] ++ attrs).id
      end

      held = insert.(form, sender: "Test Sender", moderation_status: :review)
      pending = insert.(other, moderation_status: :pending)
      caught = insert.(other, moderation_status: :spam)

      marked =
        insert.(form,
          moderation_status: :spam,
          flagged_at: ~N[2026-01-01 00:00:00],
          reviewed_at: DateTime.utc_now()
        )

      legacy_flagged =
        insert.(form, moderation_status: :unclassified, flagged_at: ~N[2026-01-01 00:00:00])

      accepted = insert.(form, sender: "Test Sender", moderation_status: :accepted)
      approved = insert.(other, moderation_status: :approved, reviewed_at: DateTime.utc_now())
      unclassified = insert.(form, moderation_status: :unclassified)

      fetch = fn params ->
        conn |> authorize(jwt) |> get(Routes.team_submission_path(conn, :index, team.id), params)
      end

      ids = fn params ->
        fetch.(params) |> json_response(200) |> submission_ids() |> Enum.sort()
      end

      assert %{"review" => 2, "spam" => 3} =
               fetch.(%{"summary" => "counts"}) |> json_response(200)

      assert ids.(%{"view" => "inbox"}) == Enum.sort([accepted, approved, unclassified])
      assert ids.(%{"view" => "review"}) == Enum.sort([held, pending])
      assert ids.(%{"view" => "spam"}) == Enum.sort([caught, marked, legacy_flagged])
      assert length(ids.(%{})) == 8

      pages =
        for page <- 1..2 do
          result = fetch.(%{"view" => "review", "page_size" => 1, "page" => page})
          assert get_resp_header(result, "total") == ["2"]
          [id] = result |> json_response(200) |> submission_ids()
          id
        end

      assert Enum.sort(pages) == Enum.sort([held, pending])

      filter = %{"form" => [form.id], "query" => "Test Sender"}
      assert ids.(Map.put(filter, "view", "review")) == [held]
      assert ids.(Map.put(filter, "view", "inbox")) == [accepted]
    end

    @tag :as_inserted_user
    test "each member has their own read state", %{conn: conn, jwt: jwt, user: user, team: team} do
      import Ecto.Query, only: [from: 2]
      alias FormDelegate.Memberships.Membership
      alias FormDelegate.Submissions

      form = FormDelegate.Factory.insert(:form, user: user, team: team)
      other = FormDelegate.Factory.insert(:form, user: user, team: team)
      outsider = FormDelegate.Factory.insert(:form, team: FormDelegate.Factory.insert(:team))
      joined = ~U[2026-06-01 00:00:00.000000Z]

      FormDelegate.Repo.update_all(
        from(m in Membership, where: m.user_id == ^user.id),
        set: [submissions_read_before: joined]
      )

      insert = fn form, attrs ->
        FormDelegate.Factory.insert(
          :submission,
          [form: form, moderation_status: :accepted] ++ attrs
        ).id
      end

      earlier = insert.(form, inserted_at: ~U[2026-05-01 00:00:00.000000Z])
      first = insert.(form, inserted_at: ~U[2026-07-01 00:00:00.000000Z])
      second = insert.(other, inserted_at: ~U[2026-07-02 00:00:00.000000Z])
      _held = insert.(form, moderation_status: :review)
      foreign = insert.(outsider, [])

      path = Routes.team_submission_path(conn, :index, team.id)
      fetch = fn params -> conn |> authorize(jwt) |> get(path, params) |> json_response(200) end

      mark = fn body ->
        conn
        |> authorize(jwt)
        |> put(Routes.team_submission_read_path(conn, :read, team.id), body)
      end

      read_states = fn ->
        Map.new(fetch.(%{"view" => "inbox"})["data"], &{&1["id"], &1["read"]})
      end

      # Submissions from before the member joined start as read.
      assert read_states.() == %{earlier => true, first => false, second => false}

      assert %{"unread" => 2, "unread_by_form" => by_form} = fetch.(%{"summary" => "counts"})
      assert by_form == %{form.id => 1, other.id => 1}

      assert %{"marked" => 1} =
               mark.(%{ids: [first, foreign, "not-a-uuid"], read: true}) |> json_response(200)

      assert read_states.() == %{earlier => true, first => true, second => false}
      assert %{"unread" => 1} = fetch.(%{"summary" => "counts"})

      show =
        conn |> authorize(jwt) |> get(Routes.team_submission_path(conn, :show, team.id, first))

      assert json_response(show, 200)["data"]["read"] == true

      assert %{"marked" => 2} = mark.(%{ids: [first, earlier], read: false}) |> json_response(200)
      assert read_states.() == %{earlier => false, first => false, second => false}

      # A teammate's reading leaves this member's state alone.
      teammate = FormDelegate.Factory.insert(:user)
      assert Submissions.mark_read(team, teammate, [first, second, earlier], true) == 3
      assert read_states.() == %{earlier => false, first => false, second => false}

      assert mark.(%{ids: "all", read: true}) |> json_response(400)
      assert mark.(%{ids: [first]}) |> json_response(400)
    end

    @tag :as_inserted_user
    test "failed deliveries intersect inbox, form and search in both list and export", %{
      conn: conn,
      jwt: jwt,
      user: user,
      team: team
    } do
      form = insert(:form, user: user, team: team)
      other = insert(:form, user: user, team: team)
      deleted = mark_form_deleted(insert(:form, user: user, team: team))
      now = DateTime.utc_now()

      # Two removed destinations can both have failed for one submission.
      failure = fn submission ->
        Repo.insert!(%Delivery{
          submission_id: submission.id,
          integration_type: "webhook",
          destination_label: "old.vendor.com",
          attempts: 1,
          failed_at: now
        })
      end

      match = insert(:submission, form: form, sender: "Jane", moderation_status: :approved)
      failure.(match)
      failure.(match)
      insert(:submission, form: form, sender: "Jane", moderation_status: :accepted)

      for attrs <- [
            [form: other],
            [form: insert(:form)],
            [form: deleted],
            [sender: "Sam"],
            [moderation_status: :review],
            [moderation_status: :pending],
            [moderation_status: :spam],
            [flagged_at: ~N[2026-01-01 00:00:00]],
            [deleted_at: now]
          ] do
        defaults = [form: form, sender: "Jane", moderation_status: :accepted]
        failure.(insert(:submission, Keyword.merge(defaults, attrs)))
      end

      conn = authorize(conn, jwt)
      path = Routes.team_submission_path(conn, :index, team.id)

      filters = %{
        "view" => "inbox",
        "delivery" => "failed",
        "form" => [form.id],
        "query" => "jane"
      }

      page = get(conn, path, filters)
      assert get_resp_header(page, "total") == ["1"]
      assert %{"data" => [%{"delivery_state" => "failed"} = row]} = json_response(page, 200)
      assert row["id"] == match.id
      assert length(row["deliveries"]) == 2
      assert Enum.all?(row["deliveries"], &(&1["can_retry"] == false))

      for view <- ~w(review spam) do
        assert %{"data" => []} =
                 get(conn, path, %{filters | "view" => view}) |> json_response(200)
      end

      assert [id] =
               get(conn, path, Map.delete(filters, "view"))
               |> json_response(200)
               |> submission_ids()

      assert id == match.id

      export = Routes.team_submission_export_path(conn, :export, team.id)
      body = get(conn, export, Map.put(filters, "format", "json")) |> response(200)
      assert [line] = String.split(body, "\n", trim: true)
      assert Jason.decode!(line)["id"] == match.id
    end

    @tag :as_inserted_user
    test "filters submissions to an owned form", %{
      conn: conn,
      jwt: jwt,
      user: user,
      team: team
    } do
      selected_form = FormDelegate.Factory.insert(:form, user: user, team: team)
      other_form = FormDelegate.Factory.insert(:form, user: user, team: team)
      selected_submission = FormDelegate.Factory.insert(:submission, form: selected_form)
      FormDelegate.Factory.insert(:submission, form: other_form)

      response =
        conn
        |> authorize(jwt)
        |> get(Routes.team_submission_path(conn, :index, team.id), %{
          "form" => [selected_form.id]
        })
        |> json_response(200)

      assert submission_ids(response) == [selected_submission.id]
    end

    @tag :as_inserted_user
    test "filters submissions to multiple owned forms", %{
      conn: conn,
      jwt: jwt,
      user: user,
      team: team
    } do
      first_form = FormDelegate.Factory.insert(:form, user: user, team: team)
      second_form = FormDelegate.Factory.insert(:form, user: user, team: team)
      third_form = FormDelegate.Factory.insert(:form, user: user, team: team)

      first_submission = FormDelegate.Factory.insert(:submission, form: first_form)
      second_submission = FormDelegate.Factory.insert(:submission, form: second_form)
      FormDelegate.Factory.insert(:submission, form: third_form)

      response =
        conn
        |> authorize(jwt)
        |> get(Routes.team_submission_path(conn, :index, team.id), %{
          "form" => [first_form.id, second_form.id]
        })
        |> json_response(200)

      assert response |> submission_ids() |> MapSet.new() ==
               MapSet.new([first_submission.id, second_submission.id])
    end

    @tag :as_inserted_user
    test "does not return submissions for cross-team form filters", %{
      conn: conn,
      jwt: jwt,
      user: user,
      team: team
    } do
      {_other_user, other_team, _other_membership} =
        FormDelegate.Factory.insert_user_with_membership()

      owned_form = FormDelegate.Factory.insert(:form, user: user, team: team)
      other_team_form = FormDelegate.Factory.insert(:form, team: other_team)

      FormDelegate.Factory.insert(:submission, form: owned_form)
      FormDelegate.Factory.insert(:submission, form: other_team_form)

      response =
        conn
        |> authorize(jwt)
        |> get(Routes.team_submission_path(conn, :index, team.id), %{
          "form" => [other_team_form.id]
        })
        |> json_response(200)

      assert response == %{"data" => []}
    end

    @tag :as_inserted_user
    test "rejects malformed form filters", %{
      conn: conn,
      jwt: jwt,
      user: user,
      team: team
    } do
      form = FormDelegate.Factory.insert(:form, user: user, team: team)
      FormDelegate.Factory.insert(:submission, form: form)

      response =
        conn
        |> authorize(jwt)
        |> get(Routes.team_submission_path(conn, :index, team.id), %{
          "form" => ["not-a-uuid"]
        })
        |> json_response(400)

      assert response == %{
               "error" => %{
                 "code" => 400,
                 "type" => "INVALID_FORM_FILTER"
               }
             }
    end

    @tag :as_inserted_user
    test "rejects blank, mixed, map, and unsupported form filters", %{
      conn: conn,
      jwt: jwt,
      team: team
    } do
      valid_id = Ecto.UUID.generate()

      for form_filter <- ["", [valid_id, "not-a-uuid"], %{"id" => valid_id}] do
        response =
          conn
          |> authorize(jwt)
          |> get(Routes.team_submission_path(conn, :index, team.id), %{
            "form" => form_filter
          })
          |> json_response(400)

        assert get_in(response, ["error", "type"]) == "INVALID_FORM_FILTER"
      end

      for unsupported_filter <- [nil, 123] do
        assert {:error, :invalid_form_filter} =
                 Submissions.list_submissions_of_team(team, %{"form" => unsupported_filter})
      end
    end

    @tag :as_inserted_user
    test "rejects ambiguous form filter keys", %{team: team} do
      form_id = Ecto.UUID.generate()

      assert {:error, :invalid_form_filter} =
               Submissions.list_submissions_of_team(team, %{
                 "form" => form_id,
                 "form[]" => form_id
               })
    end

    @tag :as_inserted_user
    test "accepts the form bracket key, scalar IDs, empty lists, and duplicate IDs", %{
      user: user,
      team: team
    } do
      selected_form = FormDelegate.Factory.insert(:form, user: user, team: team)
      selected_submission = FormDelegate.Factory.insert(:submission, form: selected_form)

      assert {:ok, scalar_page} =
               Submissions.list_submissions_of_team(team, %{"form[]" => selected_form.id})

      assert Enum.map(scalar_page.entries, & &1.id) == [selected_submission.id]

      assert {:ok, duplicate_page} =
               Submissions.list_submissions_of_team(team, %{
                 "form" => [selected_form.id, selected_form.id]
               })

      assert Enum.map(duplicate_page.entries, & &1.id) == [selected_submission.id]

      assert {:ok, unfiltered_page} =
               Submissions.list_submissions_of_team(team, %{"form" => []})

      assert Enum.map(unfiltered_page.entries, & &1.id) == [selected_submission.id]
    end

    @tag :as_inserted_user
    test "returns an empty page for a valid deleted form ID", %{
      user: user,
      team: team
    } do
      deleted_form = FormDelegate.Factory.insert(:form, user: user, team: team)
      deleted_form_id = deleted_form.id
      FormDelegate.Repo.delete!(deleted_form)

      assert {:ok, page} =
               Submissions.list_submissions_of_team(team, %{"form" => deleted_form_id})

      assert page.entries == []
    end

    @tag :as_inserted_user
    test "combines form filters with search", %{
      conn: conn,
      jwt: jwt,
      user: user,
      team: team
    } do
      selected_form = FormDelegate.Factory.insert(:form, user: user, team: team)
      other_form = FormDelegate.Factory.insert(:form, user: user, team: team)

      matching_submission =
        FormDelegate.Factory.insert(:submission,
          form: selected_form,
          fields: %{message: "Needle in selected form"}
        )

      FormDelegate.Factory.insert(:submission,
        form: selected_form,
        fields: %{message: "No match here"}
      )

      FormDelegate.Factory.insert(:submission,
        form: other_form,
        fields: %{message: "Needle in another form"}
      )

      response =
        conn
        |> authorize(jwt)
        |> get(Routes.team_submission_path(conn, :index, team.id), %{
          "form" => [selected_form.id],
          "query" => "Needle"
        })
        |> json_response(200)

      assert submission_ids(response) == [matching_submission.id]
    end
  end

  describe "show/3" do
    @tag :as_inserted_user
    test "Responds with submission info if the submission is found", %{
      conn: conn,
      jwt: jwt,
      user: user,
      team: team
    } do
      form = FormDelegate.Factory.insert(:form, user: user, team: team)
      submission = FormDelegate.Factory.insert(:submission, form: form)

      response =
        conn
        |> put_req_header("authorization", "bearer: " <> jwt)
        |> get(Routes.submission_path(conn, :show, submission.id))
        |> json_response(200)

      expected = %{
        "data" => %{
          "body" => submission.body,
          "moderation_status" => "pending",
          "spam_assessment" => nil,
          "reviewed_at" => nil,
          "reviewed_by_id" => nil,
          "read" => false,
          "data" => %{"message" => "Content submission body"},
          "deliveries" => [],
          "delivery_state" => nil,
          "flagged_at" => nil,
          "flagged_type" => nil,
          "form" => %{"id" => form.id, "name" => form.name},
          "id" => submission.id,
          "inserted_at" => DateTime.to_iso8601(submission.inserted_at),
          "sender" => submission.sender,
          "sender_ip" => nil,
          "sender_referrer" => nil,
          "sender_user_agent" => nil,
          "updated_at" => DateTime.to_iso8601(submission.updated_at)
        }
      }

      assert response == expected
    end
  end

  describe "spam/3" do
    setup [:use_invalid_akismet_key]

    @tag :as_inserted_user
    test "marks a submission as spam when Akismet feedback fails", %{
      conn: conn,
      jwt: jwt,
      user: user,
      team: team
    } do
      form = FormDelegate.Factory.insert(:form, user: user, team: team)
      submission = FormDelegate.Factory.insert(:submission, form: form)

      response =
        conn
        |> put_req_header("authorization", "bearer: " <> jwt)
        |> put(Routes.team_submission_spam_path(conn, :spam, team.id, submission.id))
        |> json_response(200)

      assert %{
               "data" => %{
                 "flagged_at" => flagged_at,
                 "flagged_type" => %{"type" => "spam"}
               }
             } = response

      assert flagged_at
    end
  end

  describe "ham/3" do
    setup [:use_invalid_akismet_key]

    @tag :as_inserted_user
    test "marks a submission as ham when Akismet feedback fails", %{
      conn: conn,
      jwt: jwt,
      user: user,
      team: team
    } do
      form = FormDelegate.Factory.insert(:form, user: user, team: team)
      submission = FormDelegate.Factory.insert(:submission, form: form)

      {:ok, submission} =
        submission.id
        |> Submissions.get_submission!()
        |> Submissions.flag_submission(%{
          flagged_at: DateTime.utc_now(),
          flagged_type: Submissions.get_or_create_flagged_type(%{type: "spam"})
        })

      response =
        conn
        |> put_req_header("authorization", "bearer: " <> jwt)
        |> put(Routes.team_submission_ham_path(conn, :ham, team.id, submission.id))
        |> json_response(200)

      assert %{
               "data" => %{
                 "flagged_at" => nil,
                 "flagged_type" => nil,
                 "read" => true
               }
             } = response
    end

    @tag :as_inserted_user
    test "approval only reads the submission for the reviewer", %{
      conn: conn,
      jwt: jwt,
      user: user,
      team: team
    } do
      form = FormDelegate.Factory.insert(:form, user: user, team: team)
      held = FormDelegate.Factory.insert(:submission, form: form, moderation_status: :review)
      teammate = FormDelegate.Factory.insert(:user)
      Submissions.mark_read(team, teammate, [held.id], false)
      Submissions.mark_read(team, user, [held.id], false)

      response =
        conn
        |> authorize(jwt)
        |> put(Routes.team_submission_ham_path(conn, :ham, team.id, held.id))
        |> json_response(200)

      assert response["data"]["read"]
      assert Submissions.put_read(held, user).read
      refute Submissions.put_read(held, teammate).read
    end
  end

  describe "recent_activity/3" do
    @tag :as_inserted_user
    test "counts spam by arrival date within the team and reflects reclassification", %{
      conn: conn,
      jwt: jwt,
      user: user,
      team: team
    } do
      form = FormDelegate.Factory.insert(:form, user: user, team: team)
      now = NaiveDateTime.utc_now() |> NaiveDateTime.truncate(:second)
      yesterday = NaiveDateTime.add(now, -86_400, :second)
      spam_type = Submissions.get_or_create_flagged_type(%{type: "spam"})

      spam =
        FormDelegate.Factory.insert(:submission,
          form: form,
          inserted_at: yesterday,
          flagged_at: now,
          flagged_type: spam_type
        )

      FormDelegate.Factory.insert(:submission, form: form)
      other_form = FormDelegate.Factory.insert(:form)

      FormDelegate.Factory.insert(:submission,
        form: other_form,
        flagged_at: now,
        flagged_type: spam_type
      )

      response =
        conn
        |> authorize(jwt)
        |> get(Routes.team_submission_recent_activity_path(conn, :recent_activity, team.id))
        |> json_response(200)

      assert %{"submission_count" => 1, "spam_count" => 1} =
               activity_for(response, NaiveDateTime.to_date(yesterday))

      assert %{"submission_count" => 1, "spam_count" => 0} =
               activity_for(response, Date.utc_today())

      assert %{"submission_count" => 0, "spam_count" => 0} =
               activity_for(response, Date.add(Date.utc_today(), -2))

      {:ok, _} = Submissions.flag_submission(spam, %{flagged_at: nil, flagged_type: nil})

      response =
        conn
        |> authorize(jwt)
        |> get(Routes.team_submission_recent_activity_path(conn, :recent_activity, team.id))
        |> json_response(200)

      assert %{"spam_count" => 0} = activity_for(response, NaiveDateTime.to_date(yesterday))
    end

    @tag :as_inserted_user
    test "returns recent activity for the requested team only", %{
      conn: conn,
      jwt: jwt,
      user: user,
      team: team
    } do
      {_other_user, other_team, _other_membership} =
        FormDelegate.Factory.insert_user_with_membership()

      form = FormDelegate.Factory.insert(:form, user: user, team: team)
      other_team_form = FormDelegate.Factory.insert(:form, team: other_team)

      FormDelegate.Factory.insert(:submission, form: form)
      FormDelegate.Factory.insert(:submission, form: other_team_form)

      response =
        conn
        |> authorize(jwt)
        |> get(Routes.team_submission_recent_activity_path(conn, :recent_activity, team.id))
        |> json_response(200)

      assert %{"submission_count" => 1} = activity_for(response, Date.utc_today())
    end

    @tag :as_inserted_user
    test "does not authorize recent activity for another team", %{
      conn: conn,
      jwt: jwt
    } do
      other_team = FormDelegate.Factory.insert(:team)

      conn =
        conn
        |> authorize(jwt)
        |> get(Routes.team_submission_recent_activity_path(conn, :recent_activity, other_team.id))

      assert json_response(conn, 404)
    end

    @tag :as_inserted_user
    test "legacy route returns activity for the user's oldest membership", %{
      conn: conn,
      jwt: jwt,
      user: user,
      team: oldest_team
    } do
      newer_team = FormDelegate.Factory.insert(:team)

      FormDelegate.Repo.insert!(%FormDelegate.Memberships.Membership{
        user_id: user.id,
        team_id: newer_team.id
      })

      oldest_form = FormDelegate.Factory.insert(:form, user: user, team: oldest_team)
      newer_form = FormDelegate.Factory.insert(:form, user: user, team: newer_team)

      FormDelegate.Factory.insert(:submission, form: oldest_form)
      FormDelegate.Factory.insert(:submission, form: newer_form)
      FormDelegate.Factory.insert(:submission, form: newer_form)

      response =
        conn
        |> authorize(jwt)
        |> get(Routes.submission_recent_activity_path(conn, :recent_activity))
        |> json_response(200)

      assert %{"submission_count" => 1} = activity_for(response, Date.utc_today())
    end
  end

  @tag :as_inserted_user
  test "another team's counts and read state are private", %{conn: conn, jwt: jwt} do
    team = FormDelegate.Factory.insert(:team)
    conn = authorize(conn, jwt)

    assert conn
           |> get(Routes.team_submission_path(conn, :index, team.id), %{summary: "counts"})
           |> json_response(404)

    assert conn
           |> put(Routes.team_submission_read_path(conn, :read, team.id), %{ids: [], read: true})
           |> json_response(404)
  end

  describe "export/3" do
    @tag :as_inserted_user
    test "exports the filtered view as CSV with one column per field", %{
      conn: conn,
      jwt: jwt,
      user: user,
      team: team
    } do
      form = FormDelegate.Factory.insert(:form, user: user, team: team, name: "Contact")

      first =
        FormDelegate.Factory.insert(:submission,
          form: form,
          sender: "Ada",
          moderation_status: :accepted,
          fields: %{"email" => "ada@example.com", "message" => "Hello, \"world\""}
        )

      second =
        FormDelegate.Factory.insert(:submission,
          form: form,
          sender: "=cmd()",
          moderation_status: :accepted,
          fields: %{"phone" => "+15550100", "message" => "@SUM(A1)"}
        )

      insert_attachment(second, "resume", "cv.pdf", 10)

      FormDelegate.Factory.insert(:submission,
        form: form,
        sender: "Spammer",
        moderation_status: :spam,
        fields: %{"spam_only" => "x"}
      )

      {other_user, other_team, _membership} = FormDelegate.Factory.insert_user_with_membership()
      other_form = FormDelegate.Factory.insert(:form, user: other_user, team: other_team)

      FormDelegate.Factory.insert(:submission,
        form: other_form,
        moderation_status: :accepted,
        fields: %{"other_team" => "secret"}
      )

      conn =
        conn
        |> authorize(jwt)
        |> get(Routes.team_submission_export_path(conn, :export, team.id, view: "inbox"))

      body = response(conn, 200)
      [header | rows] = String.split(body, "\r\n", trim: true)

      assert get_resp_header(conn, "content-type") == ["text/csv; charset=utf-8"]
      assert [disposition] = get_resp_header(conn, "content-disposition")
      assert disposition =~ ~r/^attachment; filename="submissions-\d{4}-\d{2}-\d{2}\.csv"$/

      assert header ==
               "Submission ID,Received at (UTC),Form,Status,Sender,email,message,phone,resume (files)"

      assert length(rows) == 2

      assert Enum.find(rows, &String.starts_with?(&1, first.id)) =~
               ~s(,Contact,Inbox,Ada,ada@example.com,"Hello, ""world""",,)

      # Values a spreadsheet would run as formulas are neutralised.
      assert Enum.find(rows, &String.starts_with?(&1, second.id)) =~
               ",Contact,Inbox,'=cmd(),,'@SUM(A1),'+15550100,cv.pdf"

      refute body =~ "secret"
      refute body =~ "Spammer"
    end

    @tag :as_inserted_user
    test "applies form and search filters to CSV columns and rows across pages", %{
      conn: conn,
      jwt: jwt,
      user: user,
      team: team
    } do
      form = FormDelegate.Factory.insert(:form, user: user, team: team)
      other = FormDelegate.Factory.insert(:form, user: user, team: team)
      matches = FormDelegate.Factory.insert_list(2, :submission, form: form, sender: "Needle")
      FormDelegate.Factory.insert(:submission, form: form, fields: %{"excluded" => "unrelated"})
      hidden = FormDelegate.Factory.insert(:submission, form: other, sender: "Needle")
      insert_attachment(hidden, "excluded_file", "private.pdf", 10)

      [header | rows] =
        conn
        |> authorize(jwt)
        |> get(Routes.team_submission_export_path(conn, :export, team.id), %{
          "form" => [form.id],
          "query" => "needle",
          "page" => 2,
          "page_size" => 1
        })
        |> response(200)
        |> String.split("\r\n", trim: true)

      assert header == "Submission ID,Received at (UTC),Form,Status,Sender,message"
      ids = Enum.map(rows, fn row -> row |> String.split(",", parts: 2) |> hd() end)
      assert Enum.sort(ids) == Enum.sort(Enum.map(matches, & &1.id))
    end

    @tag :as_inserted_user
    test "quotes spreadsheet operators after whitespace in headers, values and file names", %{
      conn: conn,
      jwt: jwt,
      user: user,
      team: team
    } do
      form = FormDelegate.Factory.insert(:form, user: user, team: team)

      submission =
        FormDelegate.Factory.insert(:submission,
          form: form,
          sender: "  +1",
          fields: %{" =2" => "\n-3", "message" => "  ordinary text"}
        )

      insert_attachment(submission, "file", " @4.txt", 7)

      body =
        conn
        |> authorize(jwt)
        |> get(Routes.team_submission_export_path(conn, :export, team.id))
        |> response(200)

      assert body =~ "Sender,' =2,message,file (files)\r\n"
      assert body =~ ",'  +1,\"'\n-3\",  ordinary text,' @4.txt\r\n"
    end

    @tag :as_inserted_user
    test "exports newline-delimited JSON", %{conn: conn, jwt: jwt, user: user, team: team} do
      form = FormDelegate.Factory.insert(:form, user: user, team: team)

      submission =
        FormDelegate.Factory.insert(:submission, form: form, fields: %{"message" => "Hi"})

      insert_attachment(submission, "file", "notes.txt", 7)

      conn =
        conn
        |> authorize(jwt)
        |> get(Routes.team_submission_export_path(conn, :export, team.id, format: "json"))

      assert [line] = conn |> response(200) |> String.split("\n", trim: true)
      assert get_resp_header(conn, "content-type") == ["application/x-ndjson; charset=utf-8"]

      # Exclude member read state, integration settings and signed attachment URLs.
      assert Jason.decode!(line) == %{
               "id" => submission.id,
               "received_at" => DateTime.to_iso8601(submission.inserted_at),
               "status" => "review",
               "sender" => submission.sender,
               "body" => submission.body,
               "fields" => %{"message" => "Hi"},
               "form" => %{"id" => form.id, "name" => form.name},
               "attachments" => [
                 %{
                   "field_name" => "file",
                   "file_name" => "notes.txt",
                   "file_size" => 7,
                   "content_type" => "text/plain"
                 }
               ]
             }
    end

    @tag :as_inserted_user
    test "rejects bad filters, an unknown format and an export over the row limit", %{
      conn: conn,
      jwt: jwt,
      user: user,
      team: team
    } do
      form = FormDelegate.Factory.insert(:form, user: user, team: team)
      FormDelegate.Factory.insert_list(2, :submission, form: form)

      assert %{"error" => %{"type" => "INVALID_FORM_FILTER"}} =
               conn
               |> authorize(jwt)
               |> get(Routes.team_submission_export_path(conn, :export, team.id), %{
                 "form" => [form.id, "not-a-uuid"]
               })
               |> json_response(400)

      assert %{"error" => %{"type" => "INVALID_EXPORT_FORMAT"}} =
               conn
               |> authorize(jwt)
               |> get(Routes.team_submission_export_path(conn, :export, team.id, format: "xml"))
               |> json_response(400)

      previous = Application.fetch_env(:form_delegate, :export_row_limit)
      Application.put_env(:form_delegate, :export_row_limit, 1)

      on_exit(fn ->
        case previous do
          {:ok, limit} -> Application.put_env(:form_delegate, :export_row_limit, limit)
          :error -> Application.delete_env(:form_delegate, :export_row_limit)
        end
      end)

      assert %{"error" => %{"type" => "EXPORT_TOO_LARGE"}} =
               conn
               |> authorize(jwt)
               |> get(Routes.team_submission_export_path(conn, :export, team.id))
               |> json_response(400)
    end

    @tag :as_inserted_user
    test "refuses another team's export", %{conn: conn, jwt: jwt} do
      {_user, other_team, _membership} = FormDelegate.Factory.insert_user_with_membership()

      conn =
        conn
        |> authorize(jwt)
        |> get(Routes.team_submission_export_path(conn, :export, other_team.id))

      assert conn.status in [403, 404]
    end
  end

  describe "deleted form submissions" do
    @tag :as_inserted_user
    test "hides all inbox views, counts, exported columns and files", %{
      conn: conn,
      jwt: jwt,
      team: team,
      user: user
    } do
      form = insert(:form, user: user, team: team)

      submitted =
        insert(:submission,
          form: form,
          moderation_status: :accepted,
          fields: %{"hidden" => "private"}
        )

      insert_attachment(submitted, "secret", "notes.txt", 17)
      insert(:submission, form: form, moderation_status: :review)
      insert(:submission, form: form, moderation_status: :spam)
      Submissions.mark_read(team, user, [submitted.id], false)
      assert %{review: 1, unread: 1, spam: 1} = Submissions.view_counts(team, user)
      mark_form_deleted(form)

      conn = authorize(conn, jwt)
      path = Routes.team_submission_path(conn, :index, team.id)

      assert get(conn, path, summary: "counts") |> json_response(200) ==
               %{"review" => 0, "unread" => 0, "unread_by_form" => %{}, "spam" => 0}

      for view <- ~w(inbox review spam) do
        assert %{"data" => []} = conn |> get(path, view: view) |> json_response(200)
      end

      export = Routes.team_submission_export_path(conn, :export, team.id)

      assert conn |> get(export) |> response(200) ==
               "Submission ID,Received at (UTC),Form,Status,Sender\r\n"

      assert conn |> get(export, format: "json") |> response(200) == ""
    end

    @tag :as_inserted_user
    test "hidden ids cannot be opened, moderated, marked read or deleted for a storage refund", %{
      conn: conn,
      jwt: jwt,
      team: team,
      user: user
    } do
      form = insert(:form, user: user, team: team, submission_count: 1)
      submission = insert(:submission, form: form)
      insert_attachment(submission, "secret", "notes.txt", 17)
      period = BillingCounts.current_period_for_team!(team.id)

      {:ok, period} =
        BillingCounts.update_billing_count(period, %{submission_count: 1, storage_count: 17})

      mark_form_deleted(form)
      conn = authorize(conn, jwt)

      assert_error_sent 404, fn ->
        get(conn, Routes.team_submission_path(conn, :show, team.id, submission.id))
      end

      assert_error_sent 404, fn ->
        put(conn, Routes.team_submission_ham_path(conn, :ham, team.id, submission.id))
      end

      assert_error_sent 404, fn ->
        put(conn, Routes.team_submission_spam_path(conn, :spam, team.id, submission.id))
      end

      assert_error_sent 404, fn ->
        delete(conn, Routes.team_submission_path(conn, :delete, team.id, submission.id))
      end

      assert %{"marked" => 0} =
               conn
               |> put(Routes.team_submission_read_path(conn, :read, team.id), %{
                 ids: [submission.id],
                 read: true
               })
               |> json_response(200)

      Oban.Testing.with_testing_mode(:manual, fn ->
        assert %{"deleted" => 0} =
                 conn
                 |> post(Routes.team_submission_bulk_delete_path(conn, :bulk_delete, team.id), %{
                   ids: [submission.id]
                 })
                 |> json_response(200)

        refute_enqueued(worker: FormDelegate.Jobs.PurgeSubmission)
      end)

      assert %{submission_count: 1, storage_count: 17} = Repo.reload!(period)
      assert Repo.reload!(form).submission_count == 1
      assert is_nil(Repo.reload!(submission).deleted_at)
    end
  end

  describe "delete/3" do
    setup [:use_local_storage]

    @tag :as_inserted_user
    test "removes the submission, its files and its storage usage", %{
      conn: conn,
      jwt: jwt,
      user: user,
      team: team,
      storage_root: storage_root
    } do
      form = FormDelegate.Factory.insert(:form, user: user, team: team)
      submission = FormDelegate.Factory.insert(:submission, form: form)
      kept = FormDelegate.Factory.insert(:submission, form: form)
      attachment = insert_attachment(submission, "file", "notes.txt", 7)
      path = write_stored_file(storage_root, attachment)

      team.id
      |> BillingCounts.get_latest_billing_count_of_team()
      |> Ecto.Changeset.change(submission_count: 2, storage_count: 7)
      |> Repo.update!()

      assert conn
             |> authorize(jwt)
             |> delete(Routes.team_submission_path(conn, :delete, team.id, submission.id))
             |> response(204) == ""

      refute Repo.get(Submission, submission.id)
      refute Repo.get(Attachment, attachment.id)
      refute File.exists?(path)

      billing_count = BillingCounts.get_latest_billing_count_of_team(team.id)
      assert billing_count.storage_count == 0
      # Deleting does not give submission quota back.
      assert billing_count.submission_count == 2

      assert conn
             |> authorize(jwt)
             |> get(Routes.team_submission_path(conn, :index, team.id))
             |> json_response(200)
             |> submission_ids() == [kept.id]
    end

    @tag :as_inserted_user
    test "hides the submission at once and purges it in a job", %{
      conn: conn,
      jwt: jwt,
      user: user,
      team: team
    } do
      form = FormDelegate.Factory.insert(:form, user: user, team: team)
      submission = FormDelegate.Factory.insert(:submission, form: form, sender: "Pending purge")
      query = %{"query" => submission.sender}
      assert [%Submission{}] = Submissions.list_search_submissions_of_user(user, query).entries

      Oban.Testing.with_testing_mode(:manual, fn ->
        conn
        |> authorize(jwt)
        |> delete(Routes.team_submission_path(conn, :delete, team.id, submission.id))
        |> response(204)

        assert_enqueued(
          worker: FormDelegate.Jobs.PurgeSubmission,
          args: %{submission_id: submission.id}
        )

        assert Repo.get(Submission, submission.id).deleted_at
        assert Submissions.list_search_submissions_of_user(user, query).entries == []
        assert Submissions.mark_read(team, user, [submission.id], true) == 0
        assert %{review: 0} = Submissions.view_counts(team, user)

        activity =
          conn
          |> authorize(jwt)
          |> get(Routes.team_submission_recent_activity_path(conn, :recent_activity, team.id))
          |> json_response(200)

        assert %{"submission_count" => 0} =
                 activity_for(activity, DateTime.to_date(submission.inserted_at))

        assert_error_sent 404, fn ->
          conn
          |> authorize(jwt)
          |> get(Routes.team_submission_path(conn, :show, team.id, submission.id))
        end

        assert_error_sent 404, fn ->
          conn
          |> authorize(jwt)
          |> delete(Routes.team_submission_path(conn, :delete, team.id, submission.id))
        end

        assert conn
               |> authorize(jwt)
               |> get(Routes.team_submission_path(conn, :index, team.id))
               |> json_response(200)
               |> submission_ids() == []

        assert conn
               |> authorize(jwt)
               |> get(Routes.team_submission_export_path(conn, :export, team.id))
               |> response(200)
               |> String.split("\r\n", trim: true)
               |> length() == 1

        # A delivery queued before the delete finds nothing to send.
        assert :ok =
                 perform_job(FormDelegate.Jobs.SubmissionIntegrations, %{
                   submission_id: submission.id
                 })

        assert :ok =
                 perform_job(FormDelegate.Jobs.PurgeSubmission, %{submission_id: submission.id})
      end)

      refute Repo.get(Submission, submission.id)
    end

    @tag :as_inserted_user
    test "retains the purge records on storage failure and releases usage only once", %{
      conn: conn,
      jwt: jwt,
      user: user,
      team: team,
      storage_root: root
    } do
      form = FormDelegate.Factory.insert(:form, user: user, team: team, submission_count: 2)
      [submission, kept] = FormDelegate.Factory.insert_list(2, :submission, form: form)
      attachment = insert_attachment(submission, "file", "notes.txt", 7)
      insert_attachment(kept, "file", "retained.txt", 5)

      team.id
      |> BillingCounts.get_latest_billing_count_of_team()
      |> Ecto.Changeset.change(submission_count: 2, storage_count: 12)
      |> Repo.update!()

      # A directory in place of the stored file makes File.rm/1 fail reliably.
      path = stored_file_path(root, attachment)
      File.mkdir_p!(path)
      args = %{submission_id: submission.id}
      bulk_path = Routes.team_submission_bulk_delete_path(conn, :bulk_delete, team.id)

      Oban.Testing.with_testing_mode(:manual, fn ->
        delete_batch = fn ->
          conn
          |> authorize(jwt)
          |> post(bulk_path, %{ids: [submission.id, submission.id]})
          |> json_response(200)
        end

        assert %{"deleted" => 1} = delete_batch.()

        assert {:error, :attachment_delete_failed} =
                 perform_job(FormDelegate.Jobs.PurgeSubmission, args)

        assert Repo.get!(Submission, submission.id).deleted_at
        assert Repo.get(Attachment, attachment.id)
        assert %{"deleted" => 0} = delete_batch.()
        assert Repo.reload!(form).submission_count == 1

        assert %{submission_count: 2, storage_count: 5} =
                 BillingCounts.get_latest_billing_count_of_team(team.id)

        assert {:ok, %{submission_count: 2, storage_count: 5}} =
                 BillingCounts.reconcile_current_period(team.id)

        File.rmdir!(path)
        write_stored_file(root, attachment)
        assert :ok = perform_job(FormDelegate.Jobs.PurgeSubmission, args)
        refute File.exists?(path)
        refute Repo.get(Attachment, attachment.id)
        refute Repo.get(Submission, submission.id)
        assert Repo.get(Submission, kept.id)
      end)
    end

    @tag :as_inserted_admin
    test "does not report a wrong-team delete as successful for a site admin", %{
      conn: conn,
      jwt: jwt,
      team: team
    } do
      foreign = FormDelegate.Factory.insert(:submission)

      conn
      |> authorize(jwt)
      |> delete(Routes.team_submission_path(conn, :delete, team.id, foreign.id))
      |> response(403)

      assert is_nil(Repo.reload!(foreign).deleted_at)
    end

    @tag :as_inserted_user
    test "refuses to delete another team's submission", %{conn: conn, jwt: jwt, team: team} do
      {other_user, other_team, _membership} = FormDelegate.Factory.insert_user_with_membership()
      other_form = FormDelegate.Factory.insert(:form, user: other_user, team: other_team)
      submission = FormDelegate.Factory.insert(:submission, form: other_form)

      conn =
        conn
        |> authorize(jwt)
        |> delete(Routes.team_submission_path(conn, :delete, team.id, submission.id))

      assert conn.status == 403
      assert is_nil(Repo.get(Submission, submission.id).deleted_at)
    end
  end

  describe "bulk_delete/3" do
    @tag :as_inserted_user
    test "a non-billing member deletes only the team's submissions and each just once", %{
      conn: conn,
      jwt: jwt,
      user: user
    } do
      {owner, team, _} = FormDelegate.Factory.insert_user_with_membership()
      Repo.insert!(%FormDelegate.Memberships.Membership{user_id: user.id, team_id: team.id})

      form = FormDelegate.Factory.insert(:form, user: owner, team: team, submission_count: 3)
      other = FormDelegate.Factory.insert(:form, user: owner, team: team, submission_count: 1)
      [first, second, kept] = FormDelegate.Factory.insert_list(3, :submission, form: form)
      third = FormDelegate.Factory.insert(:submission, form: other)

      {other_user, other_team, _membership} = FormDelegate.Factory.insert_user_with_membership()
      other_form = FormDelegate.Factory.insert(:form, user: other_user, team: other_team)
      foreign = FormDelegate.Factory.insert(:submission, form: other_form)

      event = [:form_delegate, :submission, :deleted]
      ref = :telemetry_test.attach_event_handlers(self(), [event])
      on_exit(fn -> :telemetry.detach(ref) end)

      response =
        conn
        |> authorize(jwt)
        |> post(Routes.team_submission_bulk_delete_path(conn, :bulk_delete, team.id), %{
          ids: [first.id, first.id, second.id, third.id, foreign.id, "not-a-uuid"]
        })
        |> json_response(200)

      assert response == %{"deleted" => 3}
      refute Repo.get(Submission, first.id)
      refute Repo.get(Submission, second.id)
      refute Repo.get(Submission, third.id)
      assert Repo.get(Submission, kept.id)
      assert is_nil(Repo.get(Submission, foreign.id).deleted_at)
      assert Repo.reload!(form).submission_count == 1
      assert Repo.reload!(other).submission_count == 0

      assert_received {^event, ^ref, %{count: 3}, metadata}
      assert metadata.team_id == team.id
      assert metadata.actor_id == user.id

      assert Map.new(Enum.zip(metadata.submission_ids, metadata.form_ids)) ==
               %{first.id => form.id, second.id => form.id, third.id => other.id}

      assert Map.drop(metadata, [:team_id, :actor_id, :submission_ids, :form_ids]) == %{}
    end

    @tag :as_inserted_user
    test "refuses a bulk delete against a team the actor has not joined", %{conn: conn, jwt: jwt} do
      form = FormDelegate.Factory.insert(:form)
      submission = FormDelegate.Factory.insert(:submission, form: form)

      conn
      |> authorize(jwt)
      |> post(Routes.team_submission_bulk_delete_path(conn, :bulk_delete, form.team_id), %{
        ids: [submission.id]
      })
      |> response(404)

      assert is_nil(Repo.reload!(submission).deleted_at)
    end

    @tag :as_inserted_user
    test "rejects more than 100 ids and a missing list", %{conn: conn, jwt: jwt, team: team} do
      path = Routes.team_submission_bulk_delete_path(conn, :bulk_delete, team.id)
      ids = for _ <- 1..101, do: Ecto.UUID.generate()

      for params <- [%{ids: ids}, %{}] do
        assert %{"error" => %{"type" => "INVALID_BULK_DELETE"}} =
                 conn |> authorize(jwt) |> post(path, params) |> json_response(400)
      end
    end
  end

  describe "without logged in user" do
    test "requires user authentication on all actions", %{conn: conn} do
      team_id = Ecto.UUID.generate()

      Enum.each(
        [
          get(conn, Routes.submission_path(conn, :index)),
          get(conn, Routes.submission_path(conn, :show, "1")),
          get(conn, Routes.team_submission_path(conn, :index, team_id), %{summary: "counts"}),
          get(conn, Routes.team_submission_export_path(conn, :export, team_id)),
          post(
            conn,
            Routes.team_submission_delivery_retry_path(
              conn,
              :retry_delivery,
              team_id,
              Ecto.UUID.generate(),
              1
            )
          ),
          delete(conn, Routes.team_submission_path(conn, :delete, team_id, Ecto.UUID.generate())),
          post(conn, Routes.team_submission_bulk_delete_path(conn, :bulk_delete, team_id), %{
            ids: [Ecto.UUID.generate()]
          }),
          put(conn, Routes.team_submission_read_path(conn, :read, team_id), %{ids: [], read: true}),
          get(conn, Routes.team_submission_recent_activity_path(conn, :recent_activity, team_id)),
          get(conn, Routes.submission_recent_activity_path(conn, :recent_activity))
        ],
        fn conn ->
          assert json_response(conn, 401)
          assert conn.halted
        end
      )
    end
  end

  defp create_form(_context) do
    {user, team, _membership} = FormDelegate.Factory.insert_user_with_membership()
    user = user |> User.confirmed_changeset() |> Repo.update!()
    form = FormDelegate.Factory.insert(:form, user: user, team: team)

    {:ok, form: form}
  end

  defp mark_form_deleted(form) do
    form
    |> Ecto.Changeset.change(deleted_at: DateTime.utc_now(), deletion_generation: 1)
    |> Repo.update!()
  end

  defp insert_attachment(submission, field_name, file_name, file_size) do
    Repo.insert!(%Attachment{
      submission_id: submission.id,
      field_name: field_name,
      file: %{file_name: file_name, updated_at: nil},
      file_name: file_name,
      file_size: file_size,
      content_type: "text/plain"
    })
  end

  defp use_local_storage(_context) do
    root =
      Path.join(System.tmp_dir!(), "formdelegate-delete-#{System.unique_integer([:positive])}")

    File.mkdir_p!(root)
    options = [storage: Waffle.Storage.Local, storage_dir_prefix: root, asset_host: nil]
    previous = Enum.map(options, fn {key, _} -> {key, Application.fetch_env(:waffle, key)} end)
    Enum.each(options, fn {key, value} -> Application.put_env(:waffle, key, value) end)

    on_exit(fn ->
      Enum.each(previous, fn
        {key, {:ok, value}} -> Application.put_env(:waffle, key, value)
        {key, :error} -> Application.delete_env(:waffle, key)
      end)

      File.rm_rf!(root)
    end)

    {:ok, storage_root: root}
  end

  defp write_stored_file(root, attachment) do
    path = stored_file_path(root, attachment)
    File.mkdir_p!(Path.dirname(path))
    File.write!(path, "stored")
    path
  end

  defp stored_file_path(root, attachment) do
    Path.join([
      root,
      FormDelegate.Uploaders.SubmissionAttachment.storage_dir(:original, {nil, attachment}),
      attachment.file_name
    ])
  end

  defp restrict_form(form, hosts) do
    form
    |> Form.changeset(%{hosts: hosts, submission_source_policy: :restricted})
    |> Repo.update!()
  end

  defp use_invalid_akismet_key(_context) do
    previous_api_key = Application.get_env(:form_delegate, :akismet_api_key)

    Application.put_env(:form_delegate, :akismet_api_key, "invalid")

    on_exit(fn ->
      Application.put_env(:form_delegate, :akismet_api_key, previous_api_key)
    end)
  end

  defp authorize(conn, jwt), do: put_req_header(conn, "authorization", "bearer: " <> jwt)

  defp submission_ids(%{"data" => submissions}) do
    Enum.map(submissions, & &1["id"])
  end

  defp activity_for(%{"data" => activity}, date) do
    Enum.find(activity, &(&1["day"] == Date.to_iso8601(date)))
  end
end
