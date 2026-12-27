defmodule FormDelegateWeb.Mailers.DeliveryFailureMailer do
  use Bamboo.Phoenix, view: FormDelegateWeb.EmailView
  import FormDelegateWeb.Mailers.BaseEmail, only: [base_email: 0]

  def delivery_failure_email(recipients, form, receipt) do
    retrying = is_nil(receipt.failed_at)
    base = String.trim_trailing(Application.fetch_env!(:form_delegate, :frontend_url), "/")

    {subject_line, url} =
      if retrying do
        {"Form Delegate is retrying delivery of a submission",
         "#{base}/submissions/#{form.team_id}/#{receipt.submission_id}"}
      else
        {"Form Delegate could not deliver a submission",
         "#{base}/submissions?delivery=failed&form%5B%5D=#{form.id}&teamId=#{form.team_id}"}
      end

    base_email()
    |> to(recipients)
    |> subject(subject_line)
    |> assign(:form_name, form.name)
    |> assign(:destination, receipt.destination_label)
    |> assign(:error_code, receipt.error_code)
    |> assign(:retrying, retrying)
    |> assign(:url, url)
    |> render(:delivery_failure)
  end
end
