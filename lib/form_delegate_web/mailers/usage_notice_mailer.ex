defmodule FormDelegateWeb.Mailers.UsageNoticeMailer do
  use Bamboo.Phoenix, view: FormDelegateWeb.EmailView
  import FormDelegateWeb.Mailers.BaseEmail, only: [base_email: 0]

  def usage_notice_email(recipients, %{resource: resource, threshold: threshold} = notice) do
    base_email()
    |> to(recipients)
    |> subject(subject_line(resource, threshold))
    |> assign(:resource, resource)
    |> assign(:threshold, threshold)
    |> assign(:used, format_amount(resource, notice.used))
    |> assign(:limit, format_amount(resource, notice.limit))
    |> assign(:grace_limit, format_amount(resource, notice.grace_limit))
    |> assign(:billing_url, billing_url())
    |> render(:usage_notice)
  end

  defp subject_line("submissions", "warning"),
    do: "Your Form Delegate team is close to its submission limit"

  defp subject_line("submissions", "over_limit"),
    do: "Your Form Delegate team is over its submission limit"

  defp subject_line("submissions", "blocked"),
    do: "Form Delegate is rejecting new submissions for your team"

  defp subject_line("storage", "warning"),
    do: "Your Form Delegate team is close to its storage limit"

  defp subject_line("storage", "over_limit"),
    do: "Your Form Delegate team is over its storage limit"

  defp subject_line("storage", "blocked"),
    do: "Form Delegate is rejecting new uploads for your team"

  defp format_amount("submissions", count), do: "#{delimit(count)} submissions"
  defp format_amount("storage", bytes), do: format_bytes(bytes)

  defp delimit(number) do
    number
    |> Integer.to_string()
    |> String.reverse()
    |> String.replace(~r/(\d{3})(?=\d)/, "\\1,")
    |> String.reverse()
  end

  defp format_bytes(bytes) when bytes >= 1_000_000_000,
    do: "#{Float.round(bytes / 1_000_000_000, 1)} GB"

  defp format_bytes(bytes) when bytes >= 1_000_000, do: "#{Float.round(bytes / 1_000_000, 1)} MB"
  defp format_bytes(bytes), do: "#{delimit(bytes)} bytes"

  defp billing_url do
    String.trim_trailing(Application.get_env(:form_delegate, :frontend_url), "/") <>
      "/account/billing"
  end
end
