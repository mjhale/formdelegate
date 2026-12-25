defmodule FormDelegateWeb.Mailers.PaymentFailedMailer do
  use Bamboo.Phoenix, view: FormDelegateWeb.EmailView
  import FormDelegateWeb.Mailers.BaseEmail, only: [base_email: 0]

  def payment_failed_email(recipients) do
    base_email()
    |> to(recipients)
    |> subject("Your Form Delegate payment did not go through")
    |> assign(:billing_url, billing_url())
    |> render(:payment_failed)
  end

  defp billing_url do
    String.trim_trailing(Application.get_env(:form_delegate, :frontend_url), "/") <>
      "/account/billing"
  end
end
