defmodule FormDelegateWeb.MailService do
  use Bamboo.Mailer, otp_app: :form_delegate
  require Logger

  @doc """
  Sends each recipient a separate copy, so none sees another's address.

  After trying everyone, a retryable failure returns `{:partial, reason}`
  if any copy was accepted, or `{:error, reason}` if none was accepted.
  A recipient the provider refuses for good does not hold back the others.
  """
  def deliver_job_to_each(recipients, %Oban.Job{} = job, build) do
    results =
      Enum.map(recipients, fn recipient ->
        # Each copy needs its own key. A retry repeats the key, so Resend
        # does not send again to a recipient it has already accepted.
        digest = :crypto.hash(:sha256, String.downcase(recipient))
        suffix = "/" <> Base.url_encode64(binary_part(digest, 0, 12), padding: false)
        deliver_job(build.(recipient), job, suffix)
      end)

    retry = Enum.find(results, &match?({:error, _}, &1))

    case {retry, :ok in results} do
      {{:error, reason}, true} -> {:partial, reason}
      {nil, true} -> :ok
      {_, false} -> retry || List.first(results)
    end
  end

  def deliver_job(email, %Oban.Job{id: id} = job, key_suffix \\ "") do
    # A fresh job represents a new explicit send attempt. Retries keep its key.
    email =
      Bamboo.Email.put_private(email, :resend_key, "platform/#{job.worker}/#{id}#{key_suffix}")

    case deliver_email(email) do
      {:ok, _, %{provider: :resend, id: message_id}} ->
        Logger.info("FD: Resend accepted email job_id=#{id} email_id=#{message_id}")
        :ok

      {:ok, _, _} ->
        :ok

      {:error, {:permanent, reason}} ->
        {:cancel, reason}

      {:error, {:retryable, reason}} ->
        {:error, reason}

      {:error, _} ->
        {:error, :mail_delivery_failed}
    end
  end

  # Bamboo debug logging inspects the full email, including auth links. Keep
  # Resend production sends out of that logging path.
  defp deliver_email(email) do
    config = Application.fetch_env!(:form_delegate, __MODULE__) |> Map.new()

    if config.adapter == FormDelegateWeb.ResendAdapter do
      case FormDelegateWeb.ResendAdapter.deliver(email, config) do
        {:ok, response} -> {:ok, email, response}
        error -> error
      end
    else
      deliver_now(email, response: true)
    end
  end
end
