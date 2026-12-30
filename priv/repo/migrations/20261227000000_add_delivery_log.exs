defmodule FormDelegate.Repo.Migrations.AddDeliveryLog do
  use Ecto.Migration

  def change do
    alter table(:submission_deliveries) do
      modify(
        :form_integration_id,
        references(:form_integrations, type: :binary_id, on_delete: :nilify_all),
        null: true,
        from:
          {references(:form_integrations, type: :binary_id, on_delete: :delete_all), null: false}
      )

      add(:last_attempt_at, :utc_datetime_usec)
      add(:response_status, :integer)
      add(:error_code, :string)
      add(:integration_type, :string)
      add(:destination_label, :string)
      add(:last_failure_at, :utc_datetime_usec)
      add(:deletion_generation, :integer, null: false, default: 0)
      add(:interrupted, :boolean, null: false, default: false)
      add(:retry_token, :uuid)
    end

    alter table(:form_integrations) do
      add(:delivery_alerted_at, :utc_datetime_usec)
    end

    # Old receipts did not snapshot the destination or the reason for an error.
    # Recover only a host/provider from the remaining configuration. The old
    # worker updated the receipt on each attempt and used Oban's limit of 20.
    execute(
      """
      UPDATE submission_deliveries AS d
      SET integration_type = i.integration_type::text,
          destination_label = CASE i.integration_type::text
            WHEN 'webhook' THEN coalesce(
              substring(lower(i.webhook_url) from '^https://([a-z0-9.-]+)(:443)?([/?]|$)'),
              'Webhook')
            WHEN 'email' THEN CASE i.email_provider
              WHEN 'smtp' THEN 'SMTP'
              WHEN 'postmark' THEN 'Postmark'
              WHEN 'sendgrid' THEN 'SendGrid'
              WHEN 'resend' THEN 'Resend'
              ELSE 'Email' END
          END,
          last_attempt_at = CASE WHEN d.attempts > 0
            THEN coalesce(d.delivered_at, d.failed_at, d.updated_at) END,
          failed_at = CASE WHEN d.delivered_at IS NULL AND d.attempts >= 20
            THEN coalesce(d.failed_at, d.updated_at) ELSE d.failed_at END,
          last_failure_at = CASE WHEN d.delivered_at IS NULL AND d.attempts >= 20
            THEN coalesce(d.failed_at, d.updated_at) ELSE d.failed_at END,
          error_code = CASE WHEN d.delivered_at IS NULL AND d.failed_at IS NULL AND d.attempts >= 20
            THEN 'retries_exhausted' END
      FROM form_integrations AS i
      WHERE i.id = d.form_integration_id
      """,
      "SELECT 1"
    )

    create(
      constraint(:submission_deliveries, :submission_deliveries_error_code_check,
        check: """
        error_code IN ('timeout', 'dns', 'connection', 'http_4xx', 'http_5xx',
                       'auth', 'rejected', 'unsafe_destination', 'retries_exhausted')
        """
      )
    )

    create(
      constraint(:submission_deliveries, :submission_deliveries_response_status_check,
        check:
          "response_status IS NULL OR (integration_type = 'webhook' AND response_status BETWEEN 100 AND 599)"
      )
    )

    create(
      constraint(:submission_deliveries, :submission_deliveries_label_check,
        check: "destination_label ~ '^[A-Za-z0-9.-]+$'"
      )
    )

    create(index(:submission_deliveries, [:form_integration_id]))
    create(index(:submission_deliveries, [:submission_id], where: "failed_at IS NOT NULL"))
  end
end
