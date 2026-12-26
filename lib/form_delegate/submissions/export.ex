defmodule FormDelegate.Submissions.Export do
  @moduledoc """
  Encodes submissions as CSV rows or newline-delimited JSON.

  Submitted values are untrusted and will be opened in spreadsheets, so CSV
  cells that a spreadsheet would run as a formula are neutralised.
  """

  alias FormDelegate.Submissions.Submission

  @fixed_columns ["Submission ID", "Received at (UTC)", "Form", "Status", "Sender"]
  @formula_starts ["=", "+", "-", "@"]

  @doc "The header line for a CSV export with these field and attachment keys."
  def csv_header(field_keys, attachment_keys) do
    csv_line(@fixed_columns ++ field_keys ++ Enum.map(attachment_keys, &"#{&1} (files)"))
  end

  @doc "One CSV line for a submission, in the column order of `csv_header/2`."
  def csv_row(%Submission{} = submission, form_name, field_keys, attachment_keys) do
    fields = submission.fields || %{}
    files = Enum.group_by(submission.attachments, & &1.field_name, & &1.file_name)

    csv_line(
      [
        submission.id,
        DateTime.to_iso8601(submission.inserted_at),
        form_name,
        status_label(submission),
        submission.sender
      ] ++
        Enum.map(field_keys, &Map.get(fields, &1)) ++
        Enum.map(attachment_keys, &(files |> Map.get(&1, []) |> Enum.join("; ")))
    )
  end

  @doc "One JSON line for a submission."
  def json_row(%Submission{} = submission, form_name) do
    Jason.encode_to_iodata!(%{
      id: submission.id,
      received_at: submission.inserted_at,
      form: %{id: submission.form_id, name: form_name},
      status: status(submission),
      sender: submission.sender,
      body: submission.body,
      fields: submission.fields || %{},
      attachments:
        Enum.map(submission.attachments, fn attachment ->
          %{
            field_name: attachment.field_name,
            file_name: attachment.file_name,
            content_type: attachment.content_type,
            file_size: attachment.file_size
          }
        end)
    })
    |> then(&[&1, "\n"])
  end

  @doc "Which inbox view holds the submission."
  def status(%Submission{flagged_at: flagged_at}) when not is_nil(flagged_at), do: :spam
  def status(%Submission{moderation_status: :spam}), do: :spam

  def status(%Submission{moderation_status: status}) when status in [:review, :pending],
    do: :review

  def status(%Submission{}), do: :inbox

  defp status_label(submission) do
    case status(submission) do
      :inbox -> "Inbox"
      :review -> "Needs review"
      :spam -> "Spam"
    end
  end

  defp csv_line(cells), do: [cells |> Enum.map(&csv_cell/1) |> Enum.intersperse(","), "\r\n"]

  defp csv_cell(nil), do: ""

  defp csv_cell(value) do
    value = value |> to_string() |> neutralise_formula()

    if String.contains?(value, [",", "\"", "\n", "\r"]) do
      ["\"", String.replace(value, "\"", "\"\""), "\""]
    else
      value
    end
  end

  defp neutralise_formula(value) do
    if String.starts_with?(value, ["\t", "\r", "\n"]) or
         String.starts_with?(String.trim_leading(value), @formula_starts) do
      "'" <> value
    else
      value
    end
  end
end
