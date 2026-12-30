defmodule FormDelegate.Integrations.FormIntegration do
  use Ecto.Schema

  alias FormDelegate.Forms.Form
  alias FormDelegate.Integrations.EmailIntegrationRecipient

  @primary_key {:id, :binary_id, autogenerate: true}
  @timestamps_opts [type: :utc_datetime_usec]

  schema "form_integrations" do
    field :enabled, :boolean, default: false
    field :delivery_alerted_at, :utc_datetime_usec

    field :email_provider, Ecto.Enum, values: [:smtp, :postmark, :sendgrid, :resend]
    field :email_provider_config, :map
    field :email_provider_secrets, :map, redact: true

    field :email_provider_status, Ecto.Enum,
      values: [:unconfigured, :pending_verification, :verified, :invalid],
      default: :unconfigured

    field :email_provider_last_verified_at, :utc_datetime_usec

    has_many :email_integration_recipients, EmailIntegrationRecipient,
      foreign_key: :form_integration_id

    field :integration_type, Ecto.Enum, values: [:email, :zapier, :ifttt, :webhook]
    belongs_to :form, Form, type: Ecto.UUID

    timestamps()
  end
end
