# This file runs only from the preview release's one-shot initialization job.
unless Application.fetch_env!(:form_delegate, FormDelegate.Repo)[:database] ==
         "fd_actions_preview" do
  raise "Refusing non-preview database"
end

pw = System.fetch_env!("PREVIEW_PASSWORD")
true = byte_size(pw) >= 20
FormDelegate.Release.migrate()
{:ok, _} = Application.ensure_all_started(:form_delegate)

alias FormDelegate.{
  Repo,
  Accounts.User,
  Teams.Team,
  Memberships.Membership,
  Plans.Plan,
  Forms.Form,
  Submissions.Submission,
  BillingCounts,
  BillingCounts.BillingCount
}

db = Repo.query!("SELECT current_database()").rows

unless db == [["fd_actions_preview"]],
  do: raise("Refusing non-preview database")

team_id = "30303030-3030-4030-8030-303030303030"
email = "robin@example.com"

{:ok, _} =
  Repo.transaction(fn ->
    Repo.query!("SELECT pg_advisory_xact_lock(712305)")

    if Repo.get(Team, team_id) do
      user = Repo.get_by!(User, email: email)
      true = Pbkdf2.verify_pass(pw, user.password_hash)
      Repo.get_by!(Membership, user_id: user.id, team_id: team_id)
    else
      for schema <- [User, Team, Form, Submission], do: 0 = Repo.aggregate(schema, :count)
      now = DateTime.utc_now()
      Repo.insert!(%Team{id: team_id, name: "Letterpress Studio"})

      u =
        Repo.insert!(%User{
          name: "Robin Vale",
          email: email,
          password_hash: Pbkdf2.hash_pwd_salt(pw),
          confirmed_at: now,
          form_count: 4
        })

      Repo.insert!(%Membership{user_id: u.id, team_id: team_id, is_billing_account: true})

      {:ok, _} =
        BillingCounts.create_billing_count(%BillingCount{}, %{
          team_id: team_id,
          started_at: DateTime.add(now, -86400),
          submission_count: 12,
          form_count: 4
        })

      unless Repo.get_by(Plan, name: "Free"),
        do: Repo.insert!(%Plan{name: "Free", stripe_product_id: "preview_free"})

      rows = [
        {0, "Ada Lovelace", "Could we book the studio for a small workshop in March?", :accepted},
        {1, "Mina Castillo", "Two seats for the Saturday letterpress session, please.",
         :accepted},
        {0, "Growth Partners", "Congratulations! Your site was selected for a free SEO audit.",
         :review},
        {0, "Sam Ortiz", "Is there a student discount for the spring course?", :accepted},
        {0, "Lee Park", "Can I bring a PDF of my poster?", :accepted},
        {2, "Elena Rossi", "The confirmation email was helpful.", :accepted},
        {3, "Anonymous", "Cheap followers available now", :spam},
        {0, "Jonas Weber", "Is the entrance wheelchair accessible?", :accepted},
        {1, "Noah Green", "Please add me to the wait list.", :accepted},
        {2, "Promo Desk", "Special listing offer", :review},
        {3, "Lila West", "Please send me studio news.", :accepted},
        {0, "Sales Team", "Bulk marketing package", :spam}
      ]

      forms =
        for {name, i} <-
              Enum.with_index(["Contact", "Workshop sign-up", "Feedback", "Newsletter"]) do
          Repo.insert!(%Form{
            name: name,
            user_id: u.id,
            team_id: team_id,
            verified: true,
            submission_source_policy: :restricted,
            hosts: [System.fetch_env!("PREVIEW_HOST")],
            submission_count: Enum.count(rows, &(elem(&1, 0) == i))
          })
        end

      for {{i, name, body, status}, n} <- Enum.with_index(rows) do
        sender = "guest#{n + 1}@example.com"
        at = DateTime.add(now, -(n + 1) * 600)

        Repo.insert!(%Submission{
          form_id: Enum.at(forms, i).id,
          sender: sender,
          body: body,
          moderation_status: status,
          sender_ip: "192.0.2.1",
          inserted_at: at,
          updated_at: at,
          fields: %{"name" => name, "email" => sender, "message" => body}
        })
      end
    end
  end)

IO.puts("Preview sample workspace ready")
