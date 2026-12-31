defmodule FormDelegateWeb.SpamRegressionTest do
  use FormDelegateWeb.ConnCase
  import Ecto.Query

  alias FormDelegate.Repo
  alias FormDelegate.Submissions.{Moderation, Submission}
  alias FormDelegateWeb.Router.Helpers, as: Routes

  @external_resource Path.expand("../../fixtures/spam_regression.json", __DIR__)
  @cases @external_resource |> File.read!() |> Jason.decode!() |> Map.fetch!("cases")
  @hold_reasons %{
    "exact_repeat_after_manual_spam" => ["manual_spam_match"],
    "first_improbable_earnings_pitch" => ["unrealistic_earnings"],
    "earnings_variant_changed_address_text_and_path" => [
      "similar_spam_campaign",
      "unrealistic_earnings"
    ],
    "zero_link_local_leads_pitch" => ["unsolicited_outreach"],
    "two_link_callback_pitch" => ["unsolicited_outreach"],
    "library_download_with_credential_instructions" => ["suspicious_download"]
  }

  @moduletag :as_inserted_user

  for example <- @cases do
    @tag example: example
    test "balanced mode: #{example["id"]}", %{example: example, user: user, team: team} do
      user = user |> Ecto.Changeset.change(confirmed_at: DateTime.utc_now()) |> Repo.update!()
      contact = insert(:form, user: user, team: team)
      candidate = example["candidate"]

      if prior = example["prior"] do
        assert prior["form"] == "contact"
        seed_history(contact, user, prior)
      end

      form =
        if candidate["form"] == "contact",
          do: contact,
          else: insert(:form, user: user, team: team)

      submission = submit(form, candidate["fields"])
      assessment = submission.spam_assessment
      decision = to_string(submission.moderation_status)
      assert assessment["decision"] == decision

      if System.get_env("SPAM_REPLAY_REPORT") == "1" do
        IO.puts("REPLAY " <> Jason.encode!(Map.put(assessment, "id", example["id"])))
      end

      assert decision in example["suggested_status"]
      assert assessment["reasons"] == Map.get(@hold_reasons, example["id"], [])
      assert submission.fields == candidate["fields"]
      assert submission.sender == candidate["fields"]["name"]
      assert submission.body == candidate["fields"]["message"]

      if decision == "accepted" do
        assert assessment["score"] == 0
      else
        assert is_nil(submission.integrations_enqueued_at)
      end
    end
  end

  defp seed_history(form, user, prior) do
    now = DateTime.utc_now()
    received_at = DateTime.add(now, -prior["received_seconds_before"])

    original =
      form
      |> submit(prior["fields"])
      |> Ecto.Changeset.change(inserted_at: received_at)
      |> Repo.update!()

    original =
      if seconds = prior["previous_manual_spam_seconds_before"] do
        review_at(original, :spam, user.id, DateTime.add(now, -seconds))
      else
        original
      end

    case prior["manual_verdict"] do
      nil ->
        status = String.to_existing_atom(prior["moderation_status"])

        flagged_at =
          if status == :spam,
            do: received_at |> DateTime.to_naive() |> NaiveDateTime.truncate(:second)

        original
        |> Ecto.Changeset.change(moderation_status: status, flagged_at: flagged_at)
        |> Repo.update!()

      verdict ->
        reviewed_at = DateTime.add(now, -prior["reviewed_seconds_before"])
        review_at(original, String.to_existing_atom(verdict), user.id, reviewed_at)
    end
  end

  defp review_at(original, verdict, reviewer_id, reviewed_at) do
    {:ok, reviewed} = Moderation.review(original, verdict, reviewer_id)
    reviewed |> Ecto.Changeset.change(reviewed_at: reviewed_at) |> Repo.update!()
  end

  defp submit(form, fields) do
    conn = build_conn() |> put_req_header("accept", "application/json")

    assert %{"submission" => "Accepted"} =
             conn
             |> post(Routes.submission_path(conn, :create, form.id), fields)
             |> json_response(202)

    Repo.one!(
      from s in Submission,
        where: s.form_id == ^form.id,
        order_by: [desc: s.inserted_at],
        limit: 1
    )
  end
end
