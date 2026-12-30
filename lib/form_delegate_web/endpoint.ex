defmodule FormDelegateWeb.Endpoint do
  use Phoenix.Endpoint, otp_app: :form_delegate

  socket "/socket", FormDelegateWeb.UserSocket,
    websocket: [timeout: 45_000],
    longpoll: false

  # Code reloading can be explicitly enabled under the
  # :code_reloader configuration of your endpoint.
  if code_reloading? do
    plug Phoenix.CodeReloader
  end

  plug Plug.RequestId
  plug Plug.Logger

  plug Stripe.WebhookPlug,
    at: "/webhooks/stripe",
    handler: FormDelegateWeb.StripeHandler,
    secret: {Application, :get_env, [:form_delegate, :stripe_webhook_secret]}

  plug Plug.Parsers,
    parsers: [:urlencoded, :multipart, :json],
    pass: ["*/*"],
    json_decoder: Phoenix.json_library()

  plug Plug.MethodOverride
  plug Plug.Head

  plug CORSPlug

  plug FormDelegateWeb.Router
end
