defmodule FormDelegate.Integrations.WebhookDispatcher do
  @moduledoc "Signed submission events with bounded, DNS-pinned HTTPS delivery."
  alias FormDelegate.Integrations.Webhooks.{Bounded, HTTPClient, Target}
  @test_build Mix.env() == :test

  # Request Timeout, Too Early and Too Many Requests ask the sender to try again.
  @retryable_4xx [408, 425, 429]

  def deliver(integration, submission) do
    case Bounded.run(fn -> deliver_bounded(integration, submission) end, 15_000) do
      {:ok, status} when status in 200..299 ->
        {:ok, %{response_status: status}}

      {:ok, status} when status in @retryable_4xx ->
        failure("http_4xx", status)

      {:ok, status} when status in 400..499 ->
        permanent("http_4xx", status)

      {:ok, status} when status in 500..599 ->
        failure("http_5xx", status)

      {:ok, status} when status in 100..399 ->
        failure("rejected", status)

      {:error, :timeout} ->
        failure("timeout")

      {:error, :dns_failed} ->
        failure("dns")

      {:error, reason} when reason in [:unsafe_destination, :invalid_url] ->
        permanent("unsafe_destination")

      _ ->
        failure("connection")
    end
  end

  # Server errors, timeouts, redirects and DNS or connection failures can clear
  # on their own, so they are retried.
  defp failure(code, status \\ nil), do: {:error, {:retryable, code, status}}

  # The destination refused the request or is not one we may call. Repeating
  # it unchanged will not help; the team fixes the destination and retries.
  defp permanent(code, status \\ nil), do: {:error, {:permanent, code, status}}

  defp deliver_bounded(integration, submission) do
    with {:ok, target} <- Target.validate(integration.url) do
      body = Jason.encode!(payload(submission))
      timestamp = Integer.to_string(System.system_time(:second))
      headers = headers(submission.id, timestamp, body, integration.signing_secret)

      client().post(target, headers, body)
    end
  end

  def payload(submission) do
    %{
      id: submission.id,
      type: "submission.received",
      form_id: submission.form_id,
      submission: %{
        id: submission.id,
        fields: submission.fields || %{},
        sender: submission.sender,
        body: submission.body,
        inserted_at: submission.inserted_at,
        updated_at: submission.updated_at
      }
    }
  end

  def headers(id, timestamp, body, secret) do
    signature =
      :crypto.mac(:hmac, :sha256, secret, timestamp <> "." <> body) |> Base.encode16(case: :lower)

    [
      {"Content-Type", "application/json"},
      {"X-FormDelegate-Id", id},
      {"X-FormDelegate-Timestamp", timestamp},
      {"X-FormDelegate-Signature", "v1=" <> signature}
    ]
  end

  if @test_build do
    defp client, do: Application.get_env(:form_delegate, :webhook_http_client, HTTPClient)
  else
    defp client, do: HTTPClient
  end
end
