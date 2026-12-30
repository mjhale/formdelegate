defmodule FormDelegateWeb.SubmissionView do
  use FormDelegateWeb, :view

  alias FormDelegate.Submissions.DeliveryLog
  alias FormDelegateWeb.AttachmentView
  alias FormDelegateWeb.FlaggedTypeView
  alias FormDelegateWeb.SubmissionView

  def render("index.json", %{submissions: submissions}) do
    %{data: render_many(submissions, SubmissionView, "submission.json")}
  end

  def render("show.json", %{submission: submission}) do
    %{data: render_one(submission, SubmissionView, "submission.json")}
  end

  def render("submission.json", %{submission: submission}) do
    attachments =
      render_many(
        submission.attachments,
        AttachmentView,
        "attachment.json"
      )

    # Group attachments by their field_name
    attachment_field_map =
      Enum.reduce(attachments, %{}, fn attachment, accumulator ->
        case Map.get(accumulator, attachment.field_name) do
          nil ->
            Map.put(accumulator, attachment.field_name, attachment)

          value when is_list(value) ->
            Map.replace!(accumulator, attachment.field_name, [attachment | value])

          value when is_map(value) ->
            Map.replace!(accumulator, attachment.field_name, [attachment, value])
        end
      end)

    text_field_map = submission.fields || %{}
    deliveries = DeliveryLog.entries(submission)

    %{
      body: submission.body,
      moderation_status: submission.moderation_status,
      spam_assessment: submission.spam_assessment,
      reviewed_at: submission.reviewed_at,
      reviewed_by_id: submission.reviewed_by_id,
      read: submission.read,
      data: Map.merge(attachment_field_map, text_field_map),
      deliveries: deliveries,
      delivery_state: DeliveryLog.rollup(deliveries),
      flagged_at: submission.flagged_at,
      flagged_type:
        render_one(
          submission.flagged_type,
          FlaggedTypeView,
          "flagged_type.json"
        ),
      form: Map.take(submission.form, [:id, :name]),
      id: submission.id,
      sender: submission.sender,
      sender_ip: submission.sender_ip,
      sender_referrer: submission.sender_referrer,
      sender_user_agent: submission.sender_user_agent,
      inserted_at: submission.inserted_at,
      updated_at: submission.updated_at
    }
  end

  def render("recent_activity.json", %{activity: activity}) do
    %{
      data: activity
    }
  end
end
