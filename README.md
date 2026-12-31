# Form Delegate

[Form Delegate](https://formdelegate.com) collects HTML form submissions for a team inbox.
Register, confirm your email using the welcome message, then create a form and copy its endpoint.
Replace `YOUR_FORM_ID` in this example with the form UUID.

```html
<form action="https://www.formdelegate.com/f/YOUR_FORM_ID" method="post">
  <label>Email <input type="email" name="email" required /></label>
  <label>Message <textarea name="message" required></textarea></label>
  <button type="submit">Send</button>
</form>
```

Use `enctype="multipart/form-data"` for file uploads. Next.js proxies `/f/:form_id` to the public
Phoenix route `POST /v1/submissions/:form_id`. Send form fields at the top level. An unconfirmed
form owner causes a `403` before storage, usage accounting, or delivery.

## Moderation and delivery

The built-in classifier runs locally. Set `spam_filter_mode` on each form to control delivery.

- `balanced` (default) accepts clean submissions and holds suspicious content for review or as spam.
- `review_all` holds every submission for manual approval.
- `off` accepts submissions without a spam hold.

In Balanced mode, marking a submission as spam teaches that form to hold
matching repeats and closely related campaigns. Approving a match corrects
that feedback. Independent content and volume checks still apply. The inbox
shows the reasons for each hold. Both **Needs review** and **Spam** pause email
and webhooks until approval. See the [spam filter evaluation](docs/spam-filter-evaluation.md)
for the matching rules, limits and regression results.

Accepted and approved submissions can trigger [email notifications](#email-provider-verification-byo-credentials)
and [signed outbound webhooks](docs/outbound-webhooks.md). Configure up to three webhooks per form
with a public HTTPS URL and a separate signing secret for each receiver. Oban handles delivery
and retries. Recipients should deduplicate webhook events by submission ID.

## Submission responses

In the form editor, leave **Success page URL** blank to send visitors to the
public Form Delegate confirmation page. Enter an absolute HTTP or HTTPS URL to
send them to your own page. The optional checkbox adds submitted fields and
attachment links to that URL. Existing destination query parameters take
precedence and fragments are preserved.

Clients requesting `Accept: application/json` receive HTTP 202 with
`{"submission":"Accepted"}` after successful intake, including when a custom page
is configured. Acceptance records the submission. Email delivery depends on
moderation and the form’s enabled, verified integrations.

## Inbox Reply Feature Flag

The inbox reply composer is hidden by default. To show it for development, set
`FORMDELEGATE_ENABLE_INBOX_REPLIES=true` in the Next.js server environment and
restart the frontend. Only the exact value `true` enables it; leave it unset or
set it to `false` to hide it. Submission browsing, selection, and attachments are
unaffected.

This flag exposes only the prototype UI. Email sending remains disabled even
when the flag is enabled; it does not authorize or implement outbound replies.

### Decision: defer outbound inbox replies

Keep replies off until their delivery and abuse controls are designed and
implemented. A submission's email address is untrusted input: allowing replies
through a shared platform mail account could expose that account's reputation
and quota to abuse. The existing composer is a UI prototype, not a supported
delivery workflow. Hiding it avoids implying that replies can be sent today.

### Potential implementation steps

The following is a proposed direction, not a committed provider or delivery
design:

1. Decide whether an email-app handoff is sufficient or whether in-app sending
   is needed. For in-app sending, consider team-owned Postmark or SendGrid
   credentials; defer general-purpose SMTP initially. Keep replies separate
   from the platform's authentication email account.
2. Define a manual, single-recipient reply flow with explicit confirmation.
   Validate the recipient instead of guessing it from a sender display name;
   require authenticated team membership and submission ownership on the server.
3. Verify provider credentials and sender identity, use least-privilege access,
   and protect stored credentials with encryption, rotation, and log redaction.
4. Add server-side rate limits, team quotas, spam/abuse restrictions, and an
   operational kill switch. The UI flag must not serve as authorization for a
   future send endpoint.
5. Implement reliable delivery with duplicate prevention, clear failure states,
   and delivery/audit records. Define Reply-To and threading behavior, and how
   bounces, complaints, and suppression are handled before rollout.
6. Test cross-team access denial, invalid recipients, quota enforcement,
   duplicate requests, provider failures, and secret handling. Enable for a
   limited pilot only after those checks pass and operational monitoring exists.

## Submission Source Allowlists

Forms can optionally reject browser submissions that do not come from an allowed host. Existing
and newly created forms default to `unrestricted`; saving host rules alone does not activate them.
Choose `restricted` in the form editor after reviewing the effective list.

Host rules use normalized hostnames rather than URLs:

- `example.com` matches only that exact host.
- `*.example.com` matches descendants such as `www.example.com`, but not the apex `example.com`.
- Schemes, ports, paths, credentials, queries, and fragments are not valid host rules.
- Restricted forms require 1–50 host rules. The API checks `Origin` first and uses `Referer`
  only when `Origin` is absent. Missing, malformed, or disallowed sources are rejected.

Rejected JSON submissions return `403` with `SUBMISSION_SOURCE_NOT_ALLOWED`. HTML submissions
receive a generic non-redirecting error page. A rejection creates no submission or attachment,
uses no billing quota, and starts no spam or integration processing.

This control reduces unintended cross-site browser submissions; it is not caller authentication.
Non-browser clients can forge source headers. Use rate limits, CAPTCHA, or a trusted server relay
when stronger abuse protection is required. Exact page allowlists are not supported because an
`Origin` has no path and browsers may omit the path from `Referer`.

CORS is separate: `CORS_ORIGINS` controls whether browser JavaScript can read API responses, while
the per-form source policy controls whether the API accepts and persists a submission.

## Email Provider Verification (BYO Credentials)

Each enabled entry in `form.email_integrations` needs a provider, its configuration and secrets,
and at least one `email_integration_recipients` entry with `type: "to"` and an email address.
Keep secrets on the server. Responses omit `email_provider_secrets`.

| `email_provider` | Required `email_provider_config` fields | `email_provider_secrets` field |
| --- | --- | --- |
| `smtp` | `from_address`, `host`, `port`, `username` | `password` |
| `postmark` | `from_address` | `server_token` |
| `sendgrid` | `from_address` | `api_key` |
| `resend` | `from_address` | `api_key` |

### Form Create/Update Verification Trigger

To verify an enabled integration when creating or updating a form, set both fields on that integration.

- `email_provider_status: "pending_verification"`
- `verify_provider: true`

On success the backend sets `email_provider_status` to `verified` and records
`email_provider_last_verified_at`. A failed provider check rolls back the mutation and returns
`400` with a typed error. Invalid fields, including attempts to set `verified` directly, return
`422`. Resend verification sends a test message to the Resend simulator.

### Manual Verification Endpoint

Use the team route for the selected team. The shorter route uses the earliest membership.

- `POST /v1/teams/:team_id/forms/:form_id/email_integrations/:id/verify`
- `POST /v1/forms/:form_id/email_integrations/:id/verify`

Successful response returns the updated integration with:

- `email_provider_status`
- `email_provider_last_verified_at`

### Verification Error Types

`400` responses use one of:

- `UNSUPPORTED_EMAIL_PROVIDER`
- `EMAIL_PROVIDER_VERIFICATION_FAILED_INVALID_CREDENTIALS`
- `EMAIL_PROVIDER_VERIFICATION_FAILED_CONNECTION_FAILED`
- `EMAIL_PROVIDER_VERIFICATION_FAILED_INVALID_CONFIGURATION`
- `EMAIL_PROVIDER_VERIFICATION_FAILED_UNSUPPORTED_AUTH_METHOD`
- `EMAIL_PROVIDER_VERIFICATION_FAILED_UNKNOWN`

## Local Development

Install PostgreSQL separately. From the repository root, run `asdf install` with the Erlang,
Elixir and Node.js plugins to use the versions pinned in [`.tool-versions`](.tool-versions).
The project uses Erlang 28.5, Elixir 1.19.5 for OTP 28, and Node.js 24.24.0. Run
`npm install --global pnpm@12.3.4` to match [`assets/package.json`](assets/package.json).

### Phoenix API

Start PostgreSQL. [Development configuration](config/dev.exs) defaults to `form_delegate_dev`
on localhost with the username and password `postgres`. Check that `DATABASE_URL` is unset
or points to your local development database before running migrations.

```bash
export FRONTEND_URL=http://localhost:3000
mix deps.get
mix ecto.create
mix ecto.migrate
mix phx.server
```

The API runs at `http://localhost:4000/v1`. In development, hCaptcha uses a mock and Bamboo
captures account emails at [sent emails](http://localhost:4000/sent_emails). Setting
`MAIL_DELIVERY=resend` opts into real account mail and requires `RESEND_API_KEY` and a verified
sender in `MAIL_FROM`. Form integrations have separate credentials and can contact real providers.

For Stripe testing, run `stripe listen --forward-to localhost:4000/webhooks/stripe` with the
Stripe CLI in test mode. Set `STRIPE_SECRET` and the listener’s `STRIPE_WEBHOOK_SECRET` before
starting Phoenix. Checkout needs a plan with a matching test price ID.

### Next.js frontend

In another terminal, run these commands from the repository root.

```bash
cd assets
pnpm install --frozen-lockfile
pnpm dev
```

Open [localhost:3000](http://localhost:3000). For a different host or port, set
`NEXT_PUBLIC_API_HOST` (API origin without `/v1`) and `NEXT_PUBLIC_FORM_ORIGIN` (public frontend
origin without a path) in `assets/.env.development.local`. Keep `FRONTEND_URL` in sync for email
links and redirects. For browser signups with the development hCaptcha mock, set
`NEXT_PUBLIC_CAPTCHA_SITE_KEY=10000000-ffff-ffff-ffff-000000000001` in the same file to use
hCaptcha’s test widget. See [`.sample.env`](.sample.env) for the contact and support settings.

### Trying the API with Postman

Import the [Postman collection](./.postman_collection.json) and select a private environment.
The collection defaults to `base_url=http://localhost:4000/v1`. Keep passwords, bearer tokens,
and provider secrets in local environment values. Send requests individually against test data.
The collection includes deletions, billing changes, and requests that trigger external delivery.

1. Set `email` and `password` (at least eight characters). Send **Register** for a new account
   or **Log in** for an existing one. Both save `access_token` and `user_id`. The sample
   `captcha` works with the development mock. Duplicate signup returns `422` with an email
   error under `error.errors.user.email`.
2. Send **Get my profile** to save `team_id`. To switch teams, use a team ID from
   `data.memberships`. Protected requests inherit `Authorization: Bearer {{access_token}}`.
3. Follow the welcome link or copy its token into `confirmation_token` and send **Confirm email**.
   **Resend confirmation** uses the signed-in account and takes no body. It returns `202` for
   `sent` or `already_queued`, `200` for `already_verified`, or `429` with `Retry-After` when
   throttled. The welcome email counts toward the 60-second cooldown, five sends per hour,
   and ten per day.
4. Send **Create form** to save `form_id`, then **Submit JSON** or **Submit multipart form**.
   Public intake sends no bearer token. For restricted forms, set `origin` to an allowed origin.
5. Send **List submissions** and copy the desired `data[].id` into `submission_id` before
   reviewing or moderating it. **Mark as read** affects only the signed-in member. Set
   `read` to `false` in the request to mark it unread again.

#### Filtering, export and retries

Filter submissions by `view` (`inbox`, `review`, or `spam`), `delivery=failed`, `query`, or
`form`. For multiple forms, repeat `form[]` with one UUID per entry. An invalid form filter
returns `400 INVALID_FORM_FILTER`. **Export submissions** applies the same filters across all
pages. Use `format=csv` for CSV or `format=json` for newline-delimited JSON.

To retry a failure, use **Get submission** and find an entry in `data.deliveries` with
`can_retry: true`. Check the current destination, copy the entry’s `id` to `delivery_id`,
and send **Retry failed delivery**. A `202` means the retry was queued.

#### Deletion and recovery

Deleting a form hides it and its submissions for seven days. To recover it, send **List
deleted forms**, set `form_id` and replace the example `deletion_generation` in **Restore
form** with the integer from that row before `restore_deadline`. Team administrators can
use **Purge deleted form** to end the recovery period immediately and queue permanent cleanup.

Individual and bulk submission deletions have no restore window. **Bulk delete submissions**
accepts up to 100 IDs at a time.

### Checks

Run `mix test` and `mix format --check-formatted` from the repository root. Use a dedicated
test database and unset `DATABASE_URL` so the [test configuration](config/test.exs) applies.
From `assets/`, run `pnpm test`, `pnpm lint`, `pnpm format:check`, and `pnpm typecheck`.
For browser tests, install Chromium with `pnpm exec playwright install chromium` and run
`pnpm test:e2e`.

## Running Your Own Instance

Form Delegate is self-hosted with container images. The Phoenix API and Next.js frontend are
published as separate images and are intended to run behind a reverse proxy such as Traefik.

The deployment requires the following components.

- The Phoenix API container, published as `ghcr.io/mjhale/formdelegate-api`
- The Next.js frontend container, published as `ghcr.io/mjhale/formdelegate-web`
- Postgres for application data
- A reverse proxy for HTTPS, routing, compression, and redirects
- An S3-compatible object storage service for submission files

The application also uses these services.

- [hCaptcha](https://www.hcaptcha.com/) for serving CAPTCHAs
- [Resend](https://resend.com/) for transactional email delivery
- [Stripe](https://stripe.com/) for subscription billing and the customer portal

_Note: Production domains, CORS origins, frontend URLs, and public form endpoints must match your
own deployment. Update environment variables rather than reusing the official Form Delegate domains._

### Container Environment

Set these API environment variables in your Compose stack or container orchestrator.

- `DATABASE_URL`
- `POOL_SIZE`
- `SECRET_KEY_BASE`
- `GUARDIAN_SECRET`
- `RESEND_API_KEY`
- `MAIL_FROM`
- `HCAPTCHA_SECRET_API_KEY`
- `AWS_ACCESS_KEY_ID`
- `AWS_SECRET_ACCESS_KEY`
- `AWS_REGION`
- `AWS_S3_SCHEME`
- `AWS_S3_HOST`
- `AWS_S3_BUCKET`
- `AWS_S3_ASSET_HOST`
- `STRIPE_SECRET`
- `STRIPE_WEBHOOK_SECRET`
- `FRONTEND_URL`
- `CORS_ORIGINS`
- `PHX_HOST`
- `PORT`

Pass these public values to the Next.js image build.

- `NEXT_PUBLIC_API_HOST`
- `NEXT_PUBLIC_SUPPORT_TICKET_ENDPOINT`
- `NEXT_PUBLIC_CONTACT_FORM_ENDPOINT`
- `NEXT_PUBLIC_CAPTCHA_SITE_KEY`
- `NEXT_PUBLIC_FORM_ORIGIN` for copied form links. Set this to your public frontend origin.
  If omitted or blank, it defaults to `https://www.formdelegate.com`.

The web image defaults `INTERNAL_API_HOST` to `http://formdelegate-api-1:4000`. If your API
has a different internal address, pass it as a build argument so the `/f/:form_id` rewrite
points to the correct host. The image also uses this value for server-side requests at
runtime. Outside the image, the frontend falls back to `NEXT_PUBLIC_API_HOST`.

### First Run

These commands assume your own Compose stack with an `api` service, a `db` service and a
`migrate` service that runs `/app/bin/migrate` under the `tools` profile.

Create a `.env` file next to `compose.yaml` using `.sample.env` as the variable checklist. For the
Postgres service, `DATABASE_URL` should point at the Compose service host, for example:

```bash
DATABASE_URL=ecto://formdelegate:replace_me@db:5432/formdelegate_prod
```

Run database migrations before starting traffic against the API:

```bash
docker compose --profile tools run --rm migrate
```

Then start the stack:

```bash
docker compose up -d
```

Register and confirm the first account through the frontend. Registration creates the team,
billing account membership, and usage counters. To grant site administration privileges, open
a remote shell and use the confirmed account’s exact email address.

```bash
docker compose exec api /app/bin/form_delegate remote
```

```elixir
alias FormDelegate.{Accounts.User, Repo}
%User{confirmed_at: %DateTime{}} = user = Repo.get_by!(User, email: "owner@example.com")
user |> Ecto.Changeset.change(is_admin: true) |> Repo.update!()
```

If there is no plan named `Free`, the API defaults to 100 submissions, unlimited forms
(`limit_forms: 0`), and 1,000,000,000 bytes of storage. Use the administrator plan requests
to configure limits and Stripe product and price IDs. Team administrators can manage
subscriptions and view usage under **Account → Billing**.

### Deployment Checklist

- Route the frontend domain to the web container.
- Route the API domain to the API container.
- Configure Stripe webhooks to post to `/webhooks/stripe` on the API domain.
- Allow your production frontend origins in `CORS_ORIGINS`.
- Configure hCaptcha allowed domains.
- Configure Resend sender/domain authentication.
- Confirm S3 upload and asset URLs work.
- Back up Postgres and your object storage bucket.
- Follow the [form host allowlist rollout](docs/form-host-allowlist-rollout.md) before restricting
  production forms.

## Publishing Container Images

The API and web containers are published to GHCR as multi-architecture images for `linux/amd64`
and `linux/arm64`.

Log in to GHCR with a GitHub personal access token that has `write:packages` access:

```bash
podman login ghcr.io
GIT_SHA=$(git rev-parse --short HEAD)
```

If local `latest` tags already exist as regular images or stale manifests, remove them first:

```bash
podman rmi ghcr.io/mjhale/formdelegate-api:latest 2>/dev/null || true
podman rmi ghcr.io/mjhale/formdelegate-web:latest 2>/dev/null || true
podman manifest rm ghcr.io/mjhale/formdelegate-api:latest 2>/dev/null || true
podman manifest rm ghcr.io/mjhale/formdelegate-web:latest 2>/dev/null || true
```

Replace the example domains, form IDs and captcha site key before building both architectures.

```bash
podman build \
  --platform linux/amd64,linux/arm64 \
  --manifest ghcr.io/mjhale/formdelegate-api:latest \
  .

podman build \
  --platform linux/amd64,linux/arm64 \
  --manifest ghcr.io/mjhale/formdelegate-web:latest \
  --build-arg NEXT_PUBLIC_API_HOST=https://api.example.com \
  --build-arg NEXT_PUBLIC_SUPPORT_TICKET_ENDPOINT=https://forms.example.com/f/YOUR_SUPPORT_FORM_ID \
  --build-arg NEXT_PUBLIC_CONTACT_FORM_ENDPOINT=https://forms.example.com/f/YOUR_CONTACT_FORM_ID \
  --build-arg NEXT_PUBLIC_CAPTCHA_SITE_KEY=captcha_public_key \
  --build-arg NEXT_PUBLIC_FORM_ORIGIN=https://forms.example.com \
  ./assets
```

The `NEXT_PUBLIC_*` values are embedded in the browser bundle during the Next.js build. Rebuild and
republish the web image whenever one of these values changes.

Push the manifests to GHCR with both `latest` and the current git SHA:

```bash
podman manifest push --format docker \
  ghcr.io/mjhale/formdelegate-api:latest \
  docker://ghcr.io/mjhale/formdelegate-api:latest

podman manifest push --format docker \
  ghcr.io/mjhale/formdelegate-api:latest \
  docker://ghcr.io/mjhale/formdelegate-api:$GIT_SHA

podman manifest push --format docker \
  ghcr.io/mjhale/formdelegate-web:latest \
  docker://ghcr.io/mjhale/formdelegate-web:latest

podman manifest push --format docker \
  ghcr.io/mjhale/formdelegate-web:latest \
  docker://ghcr.io/mjhale/formdelegate-web:$GIT_SHA
```

Verify the published manifests:

```bash
podman manifest inspect ghcr.io/mjhale/formdelegate-api:latest
podman manifest inspect ghcr.io/mjhale/formdelegate-api:$GIT_SHA
podman manifest inspect ghcr.io/mjhale/formdelegate-web:latest
podman manifest inspect ghcr.io/mjhale/formdelegate-web:$GIT_SHA
```

When building the API image under QEMU emulation, the Dockerfile sets `ERL_FLAGS="+JMsingle true"`
to avoid Erlang JIT issues during `mix` compilation.

## Learn More

- Official website: https://formdelegate.com
- Phoenix Docs: https://hexdocs.pm/phoenix
- React Docs: https://react.dev/learn
- Source: https://github.com/mjhale/formdelegate
