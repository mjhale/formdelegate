defmodule FormDelegate.Submissions.DeliveryTest do
  use ExUnit.Case, async: true

  alias FormDelegate.Submissions.Delivery

  test "a new receipt is pending until the first attempt" do
    assert Delivery.state(%Delivery{}) == "pending"
    assert Delivery.state(%Delivery{attempts: 1, error_code: "timeout"}) == "retrying"
  end

  test "terminal failure, queued retry and success retain the attempt history" do
    now = DateTime.utc_now()
    failed = %Delivery{attempts: 20, failed_at: now, last_failure_at: now}
    assert Delivery.state(failed) == "failed"
    retry = %{failed | failed_at: nil, retry_token: Ecto.UUID.generate()}
    assert Delivery.state(retry) == "retrying"
    assert Delivery.state(%{retry | attempts: 21, delivered_at: now}) == "delivered"
  end

  test "a hold hides pending, retrying and failed states but preserves delivery" do
    now = DateTime.utc_now()
    assert Delivery.state(%Delivery{}, true) == "held"
    assert Delivery.state(%Delivery{attempts: 2}, true) == "held"
    assert Delivery.state(%Delivery{failed_at: now}, true) == "held"
    assert Delivery.state(%Delivery{delivered_at: now}, true) == "delivered"
  end

  test "webhook snapshots contain only the host, including when the URL cannot be used" do
    webhook = %{integration_type: :webhook, url: "https://Hooks.Vendor.com:443/private?key=value"}

    assert Delivery.snapshot(webhook) == %{
             integration_type: "webhook",
             destination_label: "hooks.vendor.com"
           }

    assert Delivery.snapshot(%{webhook | url: "https://user:secret@bad/path"}).destination_label ==
             "Webhook"
  end

  test "email snapshots contain only a known provider name" do
    for {provider, label} <- [
          smtp: "SMTP",
          postmark: "Postmark",
          sendgrid: "SendGrid",
          resend: "Resend"
        ] do
      assert Delivery.snapshot(%{integration_type: :email, email_provider: provider}) ==
               %{integration_type: "email", destination_label: label}
    end
  end
end
