defmodule FormDelegateWeb.ErrorView do
  use FormDelegateWeb, :view

  def render("403.html", %{type: "SUBMISSION_SOURCE_NOT_ALLOWED"} = assigns) do
    render(
      "submission_error.html",
      Map.put(
        assigns,
        :message,
        "This form cannot accept submissions from this website. Return to the original form or contact the site owner."
      )
    )
  end

  def render("403.html", assigns) do
    render(
      "submission_error.html",
      Map.put(assigns, :message, "This form cannot accept submissions. Contact the site owner.")
    )
  end

  def render("404.html", assigns) do
    render(
      "submission_error.html",
      Map.put(assigns, :message, "This form could not be found. Contact the site owner.")
    )
  end

  def render("503.html", assigns) do
    render(
      "submission_error.html",
      Map.put(assigns, :message, "This form has reached its usage limit. Contact the site owner.")
    )
  end

  def render("400.json", %{type: "USER_OWNS_FORMS" = type}) do
    %{
      error: %{
        code: 400,
        type: type,
        message:
          "You still own forms. Your account can be deleted once all your forms, including those in Recently deleted, are permanently removed."
      }
    }
  end

  def render("400.json", %{type: type}) do
    %{
      error: %{
        code: 400,
        type: type
      }
    }
  end

  def render("400.json", _) do
    %{
      error: %{
        code: 400,
        type: "BAD_REQUEST"
      }
    }
  end

  def render("401.json", %{type: type}) do
    %{
      error: %{
        code: 401,
        type: type
      }
    }
  end

  def render("401.json", _assigns) do
    %{
      error: %{
        code: 401,
        type: "LOGIN_REQUIRED"
      }
    }
  end

  def render("403.json", %{type: type}) do
    %{
      error: %{
        code: 403,
        type: type
      }
    }
  end

  def render("403.json", _assigns) do
    %{
      error: %{
        code: 403,
        type: "FORBIDDEN"
      }
    }
  end

  def render("404.json", _assigns) do
    %{
      error: %{
        code: 404,
        type: "PAGE_NOT_FOUND"
      }
    }
  end

  def render("409.json", %{type: type}) do
    message =
      case type do
        "STALE_FORM_DELETION" ->
          "This form has changed since it was deleted. Refresh the Forms page and try again."

        "FORM_DELETION_EXPIRED" ->
          "The 7-day restore period has ended. This form can no longer be restored."

        "FORM_LIMIT_EXCEEDED" ->
          "Restoring this form would exceed your team's form limit. Delete another form or upgrade your plan before restoring it."

        "DELIVERY_NOT_FAILED" ->
          "Only failed deliveries can be retried. Refresh the submission to see its current status."

        "SUBMISSION_HELD" ->
          "Approve this submission before retrying a delivery."

        "INTEGRATION_REMOVED" ->
          "This destination has been removed. The delivery cannot be retried."

        "INTEGRATION_DISABLED" ->
          "Enable this destination in the form settings before retrying."
      end

    %{error: %{code: 409, type: type, message: message}}
  end

  def render("500.json", _assigns) do
    %{
      error: %{
        code: 500,
        type: "INTERNAL_SERVER_ERROR"
      }
    }
  end

  def render("503.json", %{type: "DELIVERY_RETRY_UNAVAILABLE" = type}) do
    %{error: %{code: 503, type: type, message: "The retry could not be queued. Try again later."}}
  end

  def render("503.json", %{type: type}) do
    %{
      error: %{
        code: 503,
        type: type
      }
    }
  end

  # In case no render clause matches or no
  # template is found, let's render it as 500
  def template_not_found(_template, assigns) do
    render("500.json", assigns)
  end
end
