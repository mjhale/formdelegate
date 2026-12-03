# This file is responsible for configuring your application
# and its dependencies with the aid of the Mix.Config module.
#
# This configuration file is loaded before any dependency and
# is restricted to this project.
import Config

# Webhook URLs may contain receiver tokens as well as signing credentials.
config :phoenix, :filter_parameters, [
  "password",
  "signing_secret",
  "webhook_integrations",
  "email_provider_secrets",
  "api_key",
  "server_token"
]

# General application configuration
config :form_delegate,
  namespace: FormDelegate,
  ecto_repos: [FormDelegate.Repo]

# Configures the endpoint
config :form_delegate, FormDelegateWeb.Endpoint,
  url: [host: "localhost"],
  secret_key_base: "GkaatwxvDjnh98SB762NswtanDoaBP0/cyeLPl0G/dUoHNKvd70FMXGSrJjH/y5q",
  render_errors: [view: FormDelegateWeb.ErrorView, accepts: ~w(json)],
  pubsub_server: FormDelegate.PubSub

config :form_delegate,
  akismet_api_key: System.get_env("AKISMET_API_KEY"),
  hcaptcha_secret_api_key: System.get_env("HCAPTCHA_SECRET_API_KEY")

# Configures Elixir's Logger
config :logger, :console,
  format: "$time $metadata[$level] $message\n",
  metadata: [:request_id]

# Configures the defaults for Guardian
config :form_delegate, FormDelegateWeb.Guardian,
  allowed_algos: ["HS512"],
  issuer: "form_delegate_web",
  secret_key: %{
    "k" =>
      "EBz9UGZXtQNUTsW5pAFMARky3_AhjSYZd5GEAUqunrBiph0zEieEQSJ6sX3W4mFEFu8u_TZxO0jTygAfvL5c4Q",
    "kty" => "oct"
  },
  ttl: {14, :days},
  verify_issuer: true

config :form_delegate, Oban,
  engine: Oban.Engines.Basic,
  plugins: [
    {Oban.Plugins.Pruner, max_age: 86_400},
    {Oban.Plugins.Cron, crontab: [{"17 * * * *", FormDelegate.Jobs.PruneConfirmationSends}]}
  ],
  queues: [default: 10, billing_count: 1, submission_integrations: 5, mailer: 5],
  repo: FormDelegate.Repo

# Use Jason for JSON parsing in Phoenix and Bamboo
config :phoenix, :json_library, Jason
config :bamboo, :json_library, Jason

# HTTP client adapter for Tesla
config :tesla, adapter: Tesla.Adapter.Hackney

# Configures ExAws and ExAws S3
config :ex_aws,
  http_client: ExAws.Request.Req,
  json_codec: Jason,
  access_key_id: {:system, "AWS_ACCESS_KEY_ID"},
  secret_access_key: {:system, "AWS_SECRET_ACCESS_KEY"},
  region: {:system, "AWS_REGION"}

config :ex_aws, :s3,
  host: {:system, "AWS_S3_HOST"},
  scheme: {:system, "AWS_S3_SCHEME"}

# Configures Waffle
config :waffle,
  http_client: Waffle.HTTPClient.Req,
  storage: Waffle.Storage.S3,
  bucket: {:system, "AWS_S3_BUCKET"},
  asset_host: {:system, "AWS_S3_ASSET_HOST"}

# Keep Stripe requests aligned with the webhook endpoint and SDK schema.
config :stripity_stripe, api_version: "2025-11-17.clover"

# Configures Stripe
config :form_delegate, :stripe_api, FormDelegate.Services.Stripe.Impl

# Configures frontend URL for user-targetted actions and messaging
config :form_delegate, frontend_url: System.get_env("FRONTEND_URL", "http://localhost:3000")

# Import environment specific config. This must remain at the bottom
# of this file so it overrides the configuration defined above.
import_config "#{Mix.env()}.exs"
