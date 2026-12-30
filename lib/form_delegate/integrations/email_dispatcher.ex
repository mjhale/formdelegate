defmodule FormDelegate.Integrations.EmailDispatcher do
  alias Bamboo.Email

  alias FormDelegate.Integrations.EmailIntegration
  alias FormDelegate.Integrations.EmailProviders.{Postmark, Resend, SMTP, SendGrid}

  @provider_modules %{
    smtp: SMTP,
    postmark: Postmark,
    sendgrid: SendGrid,
    resend: Resend
  }

  @spec deliver_submission_email(%EmailIntegration{}, %Email{}) ::
          {:ok, map()} | {:error, {:retryable | :permanent, String.t(), nil}}
  def deliver_submission_email(%EmailIntegration{} = email_integration, %Email{} = email) do
    case Map.get(@provider_modules, email_integration.email_provider) do
      nil ->
        {:error, {:retryable, "rejected", nil}}

      provider_module ->
        case provider_module.deliver_submission_email(email_integration, email) do
          {:ok, result} -> {:ok, result}
          {:error, {:permanent, reason}} -> {:error, {:permanent, category(reason), nil}}
          {:error, reason} -> {:error, {:retryable, category(reason), nil}}
        end
    end
  end

  # Only the category crosses the dispatcher boundary. In particular, SMTP
  # errors can include server text and Resend uses its own fixed error names.
  defp category({:http_status, status}) when status in [401, 403], do: "auth"
  defp category({:http_status, status}) when status in 500..599, do: "http_5xx"
  defp category({:http_status, _}), do: "rejected"

  defp category(code)
       when code in ["resend_http_401", "resend_http_403", "missing_resend_api_key"], do: "auth"

  defp category("resend_http_" <> _), do: "rejected"
  defp category("invalid_resend_configuration"), do: "rejected"
  defp category({:retryable, :resend_server_error}), do: "http_5xx"
  defp category({:retryable, reason}) when reason in [:timeout, :dns], do: category(reason)

  defp category({:retryable, reason})
       when reason in [:resend_concurrent_request, :resend_unavailable],
       do: "rejected"

  # AUTH also wraps socket errors. Only a server rejection indicates an
  # authentication problem. Let read and write failures keep their category.
  defp category("smtp AUTH PLAIN failed: unexpected SMTP status " <> _), do: "auth"
  defp category("smtp AUTH LOGIN failed: unexpected SMTP status " <> _), do: "auth"
  defp category("smtp server does not support AUTH " <> _), do: "auth"
  defp category("unexpected SMTP status " <> _), do: "rejected"
  defp category("missing required value: " <> _), do: "rejected"
  defp category("smtp delivery requires " <> _), do: "rejected"
  defp category("invalid SMTP port"), do: "rejected"
  defp category("smtp connection failed: :nxdomain"), do: "dns"

  defp category("smtp " <> reason) do
    if String.ends_with?(reason, "failed: :timeout"), do: "timeout", else: "connection"
  end

  defp category(reason) when reason in [:timeout, :connect_timeout, :recv_timeout], do: "timeout"
  defp category(reason) when reason in [:dns, :nxdomain, :nodata], do: "dns"
  defp category(_), do: "connection"
end
