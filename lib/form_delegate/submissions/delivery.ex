defmodule FormDelegate.Submissions.Delivery do
  @moduledoc "Per-integration receipts prevent replaying successful deliveries during retries."
  use Ecto.Schema
  alias FormDelegate.Integrations.Webhooks.Target

  @providers %{smtp: "SMTP", postmark: "Postmark", sendgrid: "SendGrid", resend: "Resend"}
  @timestamps_opts [type: :utc_datetime_usec]

  schema "submission_deliveries" do
    field :submission_id, Ecto.UUID
    field :form_integration_id, Ecto.UUID
    field :integration_type, :string
    field :destination_label, :string
    field :attempts, :integer, default: 0
    field :last_attempt_at, :utc_datetime_usec
    field :response_status, :integer
    field :error_code, :string
    field :delivered_at, :utc_datetime_usec
    field :last_error, :string
    field :failed_at, :utc_datetime_usec
    # Retain the last terminal failure for the overview even after a successful retry.
    field :last_failure_at, :utc_datetime_usec
    field :deletion_generation, :integer, default: 0
    # Disabled while queued. Keep the generation so approval cannot revive stale work.
    field :interrupted, :boolean, default: false
    # Only the current batch or manual retry may consume this reservation.
    field :retry_token, Ecto.UUID
    field :provider_message_id, :string
    timestamps()
  end

  @doc "Moderation can hold unfinished deliveries but cannot undo a success."
  def state(receipt, held? \\ false)
  def state(%__MODULE__{delivered_at: at}, _) when not is_nil(at), do: "delivered"
  def state(%__MODULE__{}, true), do: "held"
  def state(%__MODULE__{failed_at: at}, _) when not is_nil(at), do: "failed"
  def state(%__MODULE__{attempts: attempts}, _) when attempts > 0, do: "retrying"
  def state(%__MODULE__{}, false), do: "pending"

  @doc "A display-only snapshot. Parsing a label must never perform DNS or return the URL."
  def snapshot(%{integration_type: :webhook, url: url}) do
    label =
      case Target.parse(url) do
        {:ok, uri} -> uri.host
        {:error, _} -> "Webhook"
      end

    %{integration_type: "webhook", destination_label: label}
  end

  def snapshot(%{integration_type: :email, email_provider: provider}) do
    %{integration_type: "email", destination_label: Map.get(@providers, provider, "Email")}
  end
end
