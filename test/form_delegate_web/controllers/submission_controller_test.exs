defmodule FormDelegateWeb.SubmissionControllerTest do
  use FormDelegateWeb.ConnCase
  use Oban.Testing, repo: FormDelegate.Repo

  alias FormDelegate.Accounts.User
  alias FormDelegate.BillingCounts
  alias FormDelegate.Forms.Form
  alias FormDelegate.Repo
  alias FormDelegate.Submissions
  alias FormDelegate.Submissions.{Attachment, Submission}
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
            "flagged_at" => nil,
            "flagged_type" => nil,
            "form" => %{
              "callback_success_includes_data" => false,
              "callback_success_url" => nil,
              "email_integrations" => [],
              "webhook_integrations" => [],
              "hosts" => nil,
              "id" => form.id,
              "inserted_at" => DateTime.to_iso8601(form.inserted_at),
              "name" => form.name,
              "submission_source_policy" => "unrestricted",
              "spam_filter_mode" => "balanced",
              "submission_count" => 0,
              "updated_at" => DateTime.to_iso8601(form.updated_at),
              "verified" => false
            },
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
          "flagged_at" => nil,
          "flagged_type" => nil,
          "form" => response["data"]["form"],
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

  describe "without logged in user" do
    test "requires user authentication on all actions", %{conn: conn} do
      team_id = Ecto.UUID.generate()

      Enum.each(
        [
          get(conn, Routes.submission_path(conn, :index)),
          get(conn, Routes.submission_path(conn, :show, "1")),
          get(conn, Routes.team_submission_path(conn, :index, team_id), %{summary: "counts"}),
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
