import Config

if config_env() == :prod do
  host = System.fetch_env!("PREVIEW_HOST")

  config :form_delegate, FormDelegate.Repo,
    hostname: "db",
    username: "postbox",
    database: "fd_actions_preview",
    password: System.fetch_env!("DB_PASSWORD"),
    pool_size: 4

  config :form_delegate, FormDelegateWeb.Endpoint,
    server: System.get_env("PHX_SERVER") == "true",
    url: [host: host, port: 443, scheme: "https"],
    http: [ip: {0, 0, 0, 0}, port: 4000],
    secret_key_base: System.fetch_env!("SECRET_KEY_BASE")

  config :form_delegate, FormDelegateWeb.Guardian,
    secret_key: %{"kty" => "oct", "k" => System.fetch_env!("GUARDIAN_SECRET")}

  config :cors_plug, origin: ["https://" <> host], expose: ["Per-Page", "Total", "Link"]

  config :form_delegate,
    frontend_url: "https://" <> host,
    akismet_api: FormDelegate.Services.Akismet.InMemory,
    hcaptcha_api: FormDelegate.Services.Hcaptcha.InMemory

  config :form_delegate, FormDelegateWeb.MailService, adapter: Bamboo.LocalAdapter
  config :form_delegate, Oban, testing: :manual, queues: false, plugins: false
  config :waffle, storage: Waffle.Storage.Local, storage_dir_prefix: "/tmp/form_delegate_preview"
end
