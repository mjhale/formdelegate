defmodule FormDelegate.Submissions.SpamCampaignTest do
  use ExUnit.Case, async: true

  alias FormDelegate.Submissions.SpamCampaign

  test "recognizes a repeated pitch despite typography, wording and tracking changes" do
    prior =
      "ＧＥＴ weekly listing reports for independent retailers in your neighborhood. " <>
        "Reserve priority placement today at https://listings.example/offer?ref=12"

    candidate =
      "Get WEEKLY listing reports for independent retailers in your area!\n" <>
        "Reserve priority place\u200Bment today at https://listings.example/r/97?src=new"

    assert match_campaign?(prior, candidate)
    assert match_campaign?(candidate, prior)
  end

  test "the destination domain can rotate on a repeated earnings offer" do
    prior = "Read reports and earn $8,000,000 per month instantly https://summer.example/a"
    variant = "READ reports and EARN $8,000,000 per month online https://fall.example/b"

    assert match_campaign?(prior, variant)
  end

  test "changed payout, salutation, and tracking link do not hide a recurring offer" do
    prior =
      "Dear Sir, get paid $7,500,000 a month for reading articles today https://ads.example/a"

    variant =
      "Get paid $4,500,000 a month for reading news articles today https://new.example/r?v=2"

    assert match_campaign?(prior, variant)
    assert match_campaign?(variant, prior)
  end

  test "distinctive offers can change several terms while retaining their wording" do
    offer =
      "Reserve your exclusive spot in our local business directory today https://ads.example/a"

    assert match_campaign?(
             offer,
             "Reserve your premium spot in our local business directory now https://ads.example/b"
           )

    refute match_campaign?(
             offer,
             "Reserve your seat at our local business networking event today https://events.example"
           )

    assert match_campaign?(
             "We can boost your online sales and get you more leads for your local business. Reply yes to get started.",
             "We can increase your online sales and get you more customers for your small business. Reply YES to get started!"
           )
  end

  test "a short linked offer still needs a distinctive repeated phrase" do
    prior =
      "Reserve featured directory placement for neighborhood restaurants today https://ad.example/a"

    variant =
      "Reserve featured directory placement for neighborhood restaurants now https://ad.example/b"

    question =
      "Is directory placement available for neighborhood restaurants today? https://ad.example/a"

    assert match_campaign?(prior, variant)
    assert match_campaign?(prior, String.replace(prior, "neighborhood", "local"))
    refute match_campaign?(prior, question)
  end

  test "substantial repeated prose also works without a URL" do
    prior =
      "Grow your catering orders with exclusive referrals from nearby weddings and " <>
        "private events. Reply interested for details."

    assert match_campaign?(prior, String.replace(prior, "nearby", "local"))
  end

  test "short or repetitive messages are insufficient even with identical links" do
    for body <- [
          "How much do your services cost?",
          "Hola, ¿cuánto cuesta la consulta?",
          "Сколько стоит доставка в мой город?",
          "Could you send a quote? https://forms.example/pricing/plans/rates?plan=family",
          "How much do you charge for a call? https://forms.example/call",
          "¿Cuánto me cuesta el envío a mi casa? https://forms.example/envio",
          "Сколько стоит доставка в мой город? https://forms.example/city",
          String.duplicate("Interested in pricing. ", 50)
        ] do
      refute match_campaign?(body, body)
    end
  end

  test "ordinary pricing inquiries and rows of numeric identifiers are not campaigns" do
    for body <- [
          "I would like to know how much you charge for your services.",
          "Could you please tell me what your services cost? https://contact.example/fee",
          "¿Cuánto cuesta el envío de este paquete a México? https://shipping.example/options",
          "Combien coûte le transport de ces produits en France ? https://shipping.example/options",
          "1 280 890 878 870 882 837 423 462 878 901 832 801 201 021 903 452"
        ] do
      refute match_campaign?(body, body)
    end
  end

  test "similar wording in longer price requests is insufficient" do
    shipping = "Hello, I would like to know how much it would cost to ship an item to Canada?"

    rates =
      "Good afternoon, I am interested in your product and would like to know your prices for monthly delivery."

    refute match_campaign?(shipping, String.replace(shipping, "Canada", "France"))
    refute match_campaign?(rates, String.replace(rates, "monthly", "weekly"))
  end

  test "shared links and contact details do not supply the matching words" do
    contact =
      " sales.team@directory.example https://directory.example/find/a/local/vendor/near/me" <>
        "?campaign=summer&source=listing&region=east&sort=recent"

    refute match_campaign?("Check our directory" <> contact, "Please remove me" <> contact)
  end

  test "ordinary portfolio notes from different senders are not campaigns" do
    note = "My portfolio is available here for your review "

    refute match_campaign?(
             note <> "https://artist.example/a",
             note <> "https://designer.example/b"
           )

    refute match_campaign?(
             note <> "https://hosting.example/a",
             note <> "https://hosting.example/b"
           )

    help = "I need help to unlock my account with your service. "

    refute match_campaign?(
             help <> "https://accounts.example/a",
             help <> "https://accounts.example/b"
           )
  end

  test "sharing a topic or quoting a pitch in a longer support request is insufficient" do
    pitch =
      "Book priority placement in our regional business directory and reach new buyers " <>
        "throughout your county this month."

    inquiry =
      "This month our county business directory lost your placement. " <>
        "Can new buyers still reach our regional office?"

    report =
      "A stranger keeps sending me this message. Can you help me report the sender? " <>
        pitch

    refute match_campaign?(pitch, inquiry)
    refute match_campaign?(pitch, report)
    refute match_campaign?(report, pitch)
  end

  test "missing and oversized bodies are skipped before comparison" do
    pitch =
      "Reserve priority placement in our new regional directory of local businesses and " <>
        "retail sellers today."

    limit = String.pad_trailing(pitch, 4_096)

    assert SpamCampaign.signature(limit)

    for body <- [nil, "", "  ", limit <> " "] do
      assert is_nil(SpamCampaign.signature(body))
    end

    refute SpamCampaign.similar?(nil, nil)
  end

  defp match_campaign?(prior, candidate) do
    SpamCampaign.similar?(SpamCampaign.signature(prior), SpamCampaign.signature(candidate))
  end
end
