defmodule FormDelegateWeb.Router do
  use FormDelegateWeb, :router

  pipeline :api do
    plug :accepts, ["json"]
  end

  pipeline :browser_and_api do
    plug :accepts, ["html", "json"]
  end

  pipeline :check_authenticated do
    @claims %{typ: "access"}

    plug Guardian.Plug.Pipeline,
      otp_app: :form_delegate,
      module: FormDelegateWeb.Guardian,
      error_handler: FormDelegateWeb.AuthErrorHandler

    plug Guardian.Plug.VerifySession, claims: @claims
    plug Guardian.Plug.VerifyHeader, claims: @claims, scheme: "Bearer"

    plug Guardian.Plug.LoadResource, allow_blank: true
  end

  pipeline :ensure_authenticated do
    plug Guardian.Plug.EnsureAuthenticated
  end

  pipeline :load_user do
    plug FormDelegateWeb.LoadUser
  end

  if Mix.env() == :dev do
    forward "/sent_emails", Bamboo.SentEmailViewerPlug
  end

  scope "/v1", FormDelegateWeb do
    pipe_through [:browser_and_api]

    post "/submissions/:form_id", SubmissionController, :create, as: :submission
  end

  # Unathenticated routes
  scope "/v1", FormDelegateWeb do
    pipe_through :api

    resources "/sessions", SessionController,
      only: [:create, :delete],
      singleton: true

    resources "/users", UserController, only: [:create]

    get "/users/confirm", UserConfirmationController, :confirm, as: :user_confirmation

    post "/users/reset-password", ResetPasswordController, :create, as: :reset_password
    put "/users/reset-password", ResetPasswordController, :update, as: :reset_password
    patch "/users/reset-password", ResetPasswordController, :update, as: :reset_password

    post "/validations/email", ValidationController, :email, as: :email_validation
  end

  # Authenticated routes
  scope "/v1", FormDelegateWeb do
    pipe_through [:api, :check_authenticated, :ensure_authenticated, :load_user]

    post "/users/confirm", UserConfirmationController, :create, as: :user_confirmation

    post "/teams/:team_id/stripe/checkout-sessions", StripeController, :create_checkout_session,
      as: :team_stripe_checkout_session

    get "/teams/:team_id/stripe/subscriptions/:id", StripeController, :retrieve_subscription,
      as: :team_stripe_subscription

    put "/teams/:team_id/stripe/subscriptions/:id/price_id",
        StripeController,
        :update_subscription_price, as: :team_stripe_subscription

    patch "/teams/:team_id/stripe/subscriptions/:id/price_id",
          StripeController,
          :update_subscription_price, as: :team_stripe_subscription

    get "/teams/:team_id/stripe/portal", StripeController, :create_portal, as: :team_stripe_portal

    get "/teams/:team_id/billing/usage", BillingController, :usage, as: :team_billing_usage

    put "/teams/:team_id", TeamController, :update, as: :team
    patch "/teams/:team_id", TeamController, :update, as: :team

    resources "/teams/:team_id/memberships", TeamMembershipController,
      only: [:index, :update, :delete],
      as: :team_membership

    resources "/teams/:team_id/invitations", TeamInvitationController,
      only: [:index, :create, :delete],
      as: :team_invitation

    resources "/teams/:team_id/subscriptions", SubscriptionController,
      only: [:index],
      as: :team_subscription

    get "/teams/:team_id/forms/deleted", FormController, :deleted, as: :team_form
    post "/teams/:team_id/forms/:id/restore", FormController, :restore, as: :team_form
    post "/teams/:team_id/forms/:id/purge", FormController, :purge, as: :team_form

    resources "/teams/:team_id/forms", FormController,
      except: [:edit, :new],
      as: :team_form

    post "/teams/:team_id/forms/:form_id/email_integrations/:id/verify",
         FormEmailIntegrationController,
         :verify,
         as: :team_form_email_integration

    scope "/teams/:team_id/submissions" do
      get "/recent_activity", SubmissionController, :recent_activity,
        as: :team_submission_recent_activity

      post "/:id/deliveries/:delivery_id/retry", SubmissionController, :retry_delivery,
        as: :team_submission_delivery_retry

      get "/export", SubmissionController, :export, as: :team_submission_export
      post "/bulk-delete", SubmissionController, :bulk_delete, as: :team_submission_bulk_delete
      put "/read", SubmissionController, :read, as: :team_submission_read
      patch "/:id/ham", SubmissionController, :ham, as: :team_submission_ham
      put "/:id/ham", SubmissionController, :ham, as: :team_submission_ham
      patch "/:id/spam", SubmissionController, :spam, as: :team_submission_spam
      put "/:id/spam", SubmissionController, :spam, as: :team_submission_spam
    end

    resources "/teams/:team_id/submissions", SubmissionController,
      only: [:index, :show, :delete],
      as: :team_submission

    post "/stripe/checkout-sessions", StripeController, :create_checkout_session,
      as: :stripe_checkout_session

    get "/stripe/subscriptions/:id", StripeController, :retrieve_subscription,
      as: :stripe_subscription

    put "/stripe/subscriptions/:id/price_id", StripeController, :update_subscription_price,
      as: :stripe_subscription

    patch "/stripe/subscriptions/:id/price_id", StripeController, :update_subscription_price,
      as: :stripe_subscription

    get "/stripe/portal", StripeController, :create_portal, as: :stripe_portal

    resources "/forms", FormController, except: [:edit, :new]

    post "/forms/:form_id/email_integrations/:id/verify", FormEmailIntegrationController, :verify,
      as: :form_email_integration

    resources "/subscriptions", SubscriptionController, only: [:index, :show]

    post "/team-invitations/:token/accept", TeamInvitationController, :accept,
      as: :team_invitation_acceptance

    scope "/submissions" do
      # @TODO: Refactor and move to different namespace
      get "/recent_activity", SubmissionController, :recent_activity,
        as: :submission_recent_activity

      patch "/:id/ham", SubmissionController, :ham, as: :submission_ham
      put "/:id/ham", SubmissionController, :ham, as: :submission_ham
      patch "/:id/spam", SubmissionController, :spam, as: :submission_spam
      put "/:id/spam", SubmissionController, :spam, as: :submission_spam
    end

    resources "/submissions", SubmissionController, only: [:index, :show]

    post "/users/:id/change-password", UserController, :change_password, as: :user_change_password

    resources "/users", UserController, except: [:create, :edit, :new]

    resources "/plans", PlanController, except: [:edit, :new]
  end
end
