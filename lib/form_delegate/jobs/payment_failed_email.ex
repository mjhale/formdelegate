defmodule FormDelegate.Jobs.PaymentFailedEmail do
  @moduledoc "Emails a team's billing admins when Stripe reports a failed invoice payment."

  # Stripe reports each retry of the same invoice. One email a day per invoice
  # is enough; completed jobs are pruned after a day, which bounds the window.
  use Oban.Worker,
    queue: :mailer,
    max_attempts: 5,
    unique: [
      period: 86_400,
      keys: [:invoice_id],
      states: [:available, :scheduled, :executing, :retryable, :completed]
    ]

  alias FormDelegate.Teams
  alias FormDelegateWeb.MailService
  alias FormDelegateWeb.Mailers.PaymentFailedMailer

  @impl Oban.Worker
  def perform(%Oban.Job{args: %{"team_id" => team_id}} = job) do
    case Teams.list_billing_admin_emails(team_id) do
      [] ->
        :ok

      recipients ->
        recipients
        |> MailService.deliver_job_to_each(job, &PaymentFailedMailer.payment_failed_email/1)
        |> retry_partial()
    end
  end

  # The retry repeats each recipient's key, so an accepted copy is not resent.
  defp retry_partial({:partial, reason}), do: {:error, reason}
  defp retry_partial(result), do: result
end
