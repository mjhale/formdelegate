defmodule FormDelegate.Jobs.UsageNoticeEmail do
  @moduledoc "Emails a team's billing admins when plan usage reaches a threshold."
  use Oban.Worker, queue: :mailer, max_attempts: 5

  alias FormDelegate.{BillingCounts, Teams}
  alias FormDelegateWeb.MailService
  alias FormDelegateWeb.Mailers.UsageNoticeMailer

  @impl Oban.Worker
  def perform(%Oban.Job{args: %{"team_id" => team_id} = args} = job) do
    recipients = Teams.list_billing_admin_emails(team_id)

    if recipients != [] and current_period?(args) do
      recipients
      |> UsageNoticeMailer.usage_notice_email(notice(args))
      |> MailService.deliver_job(job)
    else
      :ok
    end
  end

  # A notice queued for a period that has since rolled over describes usage
  # that has already reset.
  defp current_period?(%{"team_id" => team_id, "billing_count_id" => billing_count_id}) do
    case BillingCounts.get_latest_billing_count_of_team(team_id) do
      %{id: ^billing_count_id} -> true
      _other -> false
    end
  end

  defp notice(args) do
    %{
      resource: args["resource"],
      threshold: args["threshold"],
      used: args["used"],
      limit: args["limit"],
      grace_limit: args["grace_limit"]
    }
  end
end
