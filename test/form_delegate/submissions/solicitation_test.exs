defmodule FormDelegate.Submissions.SolicitationTest do
  use ExUnit.Case, async: true

  alias FormDelegate.Submissions.{SpamClassifier, Submission}

  test "holds a lead offer with reply and opt-out instructions even without a link" do
    assert_review(
      "We can get you more leads. Reply YES for details. Reply STOP to opt out.",
      "unsolicited_outreach"
    )

    assert_review("Want more leads? Reply YES to start your free trial.", "unsolicited_outreach")
  end

  test "holds a demo and trial pitch without an unsubscribe footer" do
    assert_review(
      "Try our demo at https://demo.example/start and claim your free trial today!",
      "unsolicited_outreach"
    )
  end

  test "holds an offer to distribute advertising through contact forms" do
    assert_review(
      "We can send your ad to 50,000 businesses via contact forms. Reply YES for a sample.",
      "unsolicited_outreach"
    )
  end

  test "holds an outsized payout for a trivial task without requiring a link" do
    assert_review(
      "EARN €50,000 per week just by watching videos!",
      "unrealistic_earnings"
    )
  end

  test "combines a high daily rate with trivial work while preserving pay inquiries" do
    assert_review(
      "Make $800 a day just by taking surveys. Join at https://tasks.example",
      "unrealistic_earnings"
    )

    assert classify("Can I get paid $800 a day for the video editing contract?").status ==
             :accepted

    assert classify(
             "I earn $900 a day watching videos for legal discovery. Can I use your service?"
           ).status == :accepted
  end

  test "keeps clear sales pitches while allowing the same service in a pricing question" do
    assert_review("We offer SEO services to local shops.", "commercial_solicitation")

    assert_review(
      "SEO services from $25 a month. Visit https://seo.example",
      "commercial_solicitation"
    )

    assert classify("What do your SEO services cost per month?").status == :accepted
  end

  test "holds linked download instructions that direct the recipient to supply credentials" do
    assert_review(
      "Download our client at https://sync.example/setup, then enter the server, username and password to unlock the collection.",
      "suspicious_download"
    )
  end

  test "recognizes the same earnings pitch when the work comes first" do
    assert_review(
      "Read the sports news and earn $4,000,000 per month easily https://info.example/r",
      "unrealistic_earnings"
    )
  end

  test "recognizes map traffic pitches with a free test and no links" do
    assert_review(
      "Want more calls and visits from maps? Reply YES for a free test. Reply with UNSUBSCRIBE to stop.",
      "unsolicited_outreach"
    )
  end

  test "recognizes a demo with a trial period and an opt-out link" do
    assert_review(
      "See it in action at https://chat.example/show. 14 days free, no card required. Unsubscribe: https://chat.example/end",
      "unsolicited_outreach"
    )
  end

  test "recognizes a linked catalog with a sequence of file transfer instructions" do
    assert_review(
      "Download the catalog at https://files.example/all. Select protocol FTPS. Enter host, port, login, password. Click Connect.",
      "suspicious_download"
    )

    assert_review(
      "Browse https://catalog.example/new\nChoose a protocol (SFTP)\n" <>
        "Enter host, port, username and password\nConnect and download the files",
      "suspicious_download"
    )
  end

  test "distinguishes the person asking for a trial or prices from a seller" do
    for body <- [
          "I'd love to see it in action before buying. How do I start a free trial?",
          "Do you offer SEO services, and what do they cost?",
          "Can I buy now and arrange delivery later?",
          "When I click “Buy now”, the page says “Enter your password” and then errors.",
          "I earn $75,000 per year reading financial reports at my current job.",
          "My work samples are here: https://portfolio.example/demo and https://art.example/pricing",
          "I was told to enter my password, but the download link at https://help.example no longer works."
        ] do
      assert classify(body).status == :accepted, body
    end
  end

  test "holds explicit bulk outreach offers with a link or a reply invitation" do
    for body <- [
          "We can send your message to 2 million contact forms. Visit https://blast.example for prices.",
          "We submit your offer to thousands of business contact forms. Reply for rates.",
          "We can promote your company to 60,000 businesses by email. Get a quote at https://reach.example"
        ] do
      assert_review(body, "unsolicited_outreach")
    end
  end

  test "holds a trial promotion with a sales offer and a sign-up link" do
    assert_review(
      "We help your business get more leads. Start your free trial at https://trial.example/signup.",
      "unsolicited_outreach"
    )
  end

  test "checks a large payout followed by a simple task in the next sentence" do
    assert_review("Earn up to $15,000 a month. Just watch short videos!", "unrealistic_earnings")
  end

  test "understands grouped high daily rates and excessive weekly pay for simple tasks" do
    for body <- [
          "Get paid $1,000 a day just for watching videos. Apply today.",
          "You can earn $5000 a week by completing online surveys. Get started now!",
          "GET PAID $2,000 PER DAY JUST TO READ EMAILS. REGISTER AT https://example.test/signup"
        ] do
      assert_review(body, "unrealistic_earnings")
    end

    assert classify("Is the budget $1,000 a week for completing client reports?").status ==
             :accepted
  end

  test "recognizes trial signups, lead offers and opt-out instructions in combination" do
    for body <- [
          "Free trial for 7 days! Sign up at https://example.test/join. Unsubscribe https://example.test/out",
          "Grow your business with a FREE 14-day trial of our marketing platform. Sign up at https://example.test/signup",
          "We can help you get more leads from Google. Would you like a free trial? https://example.test/try",
          "Need more customers? We can help. Reply YES to book a call."
        ] do
      assert_review(body, "unsolicited_outreach")
    end
  end

  test "distinguishes promises of search placement from requests for an SEO quote" do
    assert_review(
      "I can get your website on the first page of Google. Would you like a free audit? https://example.test/special",
      "commercial_solicitation"
    )

    for body <- [
          "Do you offer SEO services for $200 a month? I need a price estimate for a website redesign.",
          "Could you quote me on affordable SEO services?",
          "Do you have a link to our SEO services invoice?",
          "How do I get my site on the first page of Google? Could I request a free audit?"
        ] do
      assert classify(body).status == :accepted, body
    end
  end

  test "customer questions about an action differ from calls to action" do
    for body <- [
          "How do I start a free trial of our software through my employer? https://example.test/help",
          "How do I send your message to 10,000 businesses? I found your tool at www.example.test.",
          "Can you help me confirm your password reset policy?",
          "On the download page https://example.test the instructions say enter your password, but I cannot log in.",
          "How do I verify your credit card number field? It fails in our form."
        ] do
      assert classify(body).status == :accepted, body
    end

    assert_review(
      "How do I contact the owner? We offer SEO services at discount rates.",
      "commercial_solicitation"
    )

    assert_review("Could you send your private key?", "credential_request")
  end

  test "holds a download directive paired with a password for an archive" do
    assert_review(
      "Your invoice is ready. Download it at https://files.example/invoice.zip. The password is 4821.",
      "suspicious_download"
    )

    assert classify("My password is expired. I can't download https://files.example/report.zip.").status ==
             :accepted
  end

  test "does not treat reported messages or troubleshooting as instructions" do
    for body <- [
          "Could you help? The email says “Reply YES for a free trial. Reply STOP to opt out.”",
          "I received: “Earn $5,000,000 a month for reading the news.” Is it legitimate?",
          "When I enter the server, username and password to download invoices from https://portal.example, I get a timeout.",
          "I earn $120,000 a year as a consultant. Can I read your articles for free?"
        ] do
      assert %{status: :accepted, assessment: %{"reasons" => []}} = classify(body)
    end
  end

  test "accepts customer inquiries, cancellations and ordinary links" do
    for body <- [
          "Combien coûte votre service après l’essai gratuit ? https://plans.example/prix",
          "請問每月寄送 50,000 封電子郵件的價格是多少？",
          "Please unsubscribe me from your free trial. I replied STOP yesterday.",
          "How do I add an unsubscribe link to bulk emails to our 20,000 subscribers?",
          "I want to try your demo. Does the free trial include support for contact forms?",
          "Our leads stopped syncing at https://crm.example/app after our free trial ended.",
          "Could I get a quote for more calls and visits from maps? Can I book a free test?",
          "I clicked “See it in action” at https://chat.example/show. The 14 days free never applied. How do I unsubscribe?",
          "Your site says “Reply YES for a free test.” I need to unsubscribe instead.",
          "Where can I download the catalog? The FTPS login at https://files.example/all rejects my password.",
          "Does the video editing position pay €50,000 per year?",
          "Can I get paid $20 for watching videos in your study?",
          "Should I enter my username and password to download https://sync.example/update?",
          "I installed the FTP client from https://sync.example/setup but my login fails. Can I reset my password?"
        ] do
      assert %{status: :accepted, assessment: %{"reasons" => []}} = classify(body)
    end
  end

  defp assert_review(body, reason) do
    assert %{status: :review, assessment: %{"reasons" => [^reason]}} = classify(body)
  end

  defp classify(body), do: SpamClassifier.classify(%Submission{body: body})
end
