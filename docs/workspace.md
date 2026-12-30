# Self-hosting the Freeflow workspace example

The optional workspace example demonstrates accounts, teams, operator support requests and team seat limits. All Freeflow examples, templates and source downloads are public. Anyone can use them without a workspace account or payment.

Local mode is the default. It simulates plan changes inside the local database and never contacts a payment provider. Stripe mode is an operator-controlled integration that can create real checkout sessions and charges.

## Start locally

Use Node.js 24 or newer.

```sh
npm ci
npx playwright install chromium
npm run dev
```

Open `/workspace/dashboard` to create a workspace or `/workspace/plans` to try the seat configuration demo.

The local database is created on demand under `data/workspace.sqlite`.

## Choose data locations

| Setting                   | Purpose                                                   | Default  |
| ------------------------- | --------------------------------------------------------- | -------- |
| `FREEFLOW_DATA_DIR`       | Directory containing `workspace.sqlite` and its WAL files | `data`   |
| `FREEFLOW_MAIL_SPOOL_DIR` | Private directory for locally spooled email messages      | Disabled |

Both paths are resolved from the process working directory. Freeflow rejects configured private directories that are inside `public/` or `dist/`. Use persistent storage with permissions restricted to the service account in a deployed installation.

The value `:memory:` is supported for the workspace database in tests. It does not persist accounts or workspace state.

## Local and Stripe billing modes

### Local mode

Set `FREEFLOW_BILLING_MODE=local` or leave the setting absent. The workspace operator can simulate two or six seats. Changes are stored in the local database and no payment is collected.

### Stripe mode

Stripe mode belongs to the operator deploying the workspace example. It requires all of these settings.

| Setting                          | Requirement                                          |
| -------------------------------- | ---------------------------------------------------- |
| `FREEFLOW_BILLING_MODE`          | `stripe`                                             |
| `FREEFLOW_PUBLIC_URL`            | Canonical HTTPS origin, or localhost for development |
| `FREEFLOW_STRIPE_SECRET_KEY`     | Stripe secret key held by the server                 |
| `FREEFLOW_STRIPE_WEBHOOK_SECRET` | Signing secret for the configured webhook            |
| `FREEFLOW_STRIPE_PRICES`         | JSON array of 1–32 unique price selections           |

A price selection contains a seat configuration (`pair` or `team`), `month` or `year`, a lowercase three-letter currency, and a Stripe price ID.

```json
[
  {
    "plan": "pair",
    "interval": "month",
    "currency": "usd",
    "priceId": "price_EXAMPLE"
  }
]
```

Register `POST /api/workspace/billing/webhook` in Stripe. Freeflow verifies the signature against the raw body, rejects subscriptions belonging to a different Freeflow origin, validates the configured price, and applies each event once. Seat limits change only after a verified billing event.

The workspace UI tells users when an installation is connected to Stripe and that checkout may charge their payment method.

## Password, email, and session security

Passwords are hashed with `scrypt` using a random salt. Password length is restricted to 12–256 characters. Sessions and one-time tokens are stored as hashes.

Set `FREEFLOW_MAIL_FROM` together with one delivery mechanism.

| Setting                   | Purpose                                         |
| ------------------------- | ----------------------------------------------- |
| `FREEFLOW_SMTP_URL`       | SMTP transport used by Nodemailer               |
| `FREEFLOW_MAIL_SPOOL_DIR` | Local JSON spool used for development and tests |

Freeflow refuses a configured mail transport without `FREEFLOW_MAIL_FROM`. Spool directories are created with owner-only permissions and messages are written with mode `0600`.

Set `FREEFLOW_PUBLIC_URL` to the canonical deployed origin so email and invitation links use the correct HTTPS address.

## GitHub sign-in and issue actions

GitHub sign-in requires both `FREEFLOW_GITHUB_CLIENT_ID` and `FREEFLOW_GITHUB_CLIENT_SECRET`. Set neither to disable it. The default endpoints target `github.com` and `api.github.com`. Self-hosted GitHub installations can override them with these HTTP or HTTPS URLs.

- `FREEFLOW_GITHUB_AUTHORIZE_URL`
- `FREEFLOW_GITHUB_TOKEN_URL`
- `FREEFLOW_GITHUB_API_URL`

Priority issue verification is separate from authentication. Configure `FREEFLOW_GITHUB_REPOSITORY` with the supported owner and repository. Set `FREEFLOW_GITHUB_TOKEN` and `FREEFLOW_GITHUB_PRIORITY_LABEL` only when the operator should apply the label from the support queue.

## OpenID Connect

OpenID Connect is enabled only when all six settings are present.

- `FREEFLOW_OIDC_ISSUER`
- `FREEFLOW_OIDC_AUTHORIZATION_URL`
- `FREEFLOW_OIDC_TOKEN_URL`
- `FREEFLOW_OIDC_CLIENT_ID`
- `FREEFLOW_OIDC_CLIENT_SECRET`
- `FREEFLOW_OIDC_PUBLIC_KEY`

Issuer, authorization, and token URLs must use HTTPS. The public key must be RSA. Freeflow verifies RS256 signatures, issuer, a single expected audience, nonce, timestamps, optional authorized party, subject, and a verified email claim. An existing account must be signed in before it can be linked to an external identity.

## Operate support workflows

Create the operator account normally, read its numeric user ID from the account screen, and set `FREEFLOW_SUPPORT_OPERATOR_USER_ID` before starting the server. That immutable configuration grants access to the cross-workspace support queue.

The workspace example supports technical requests, priority issue requests, introduction scheduling, replies, calendar downloads, and support-time records. These are software workflows. The deploying operator is responsible for defining eligibility, staffing the queue, and fulfilling any commitments described to users.

## Run in production

Build the site and start the standalone Node server instead of `vite dev` or `vite preview`:

```sh
npm run release:site
HOST=0.0.0.0 PORT=4173 npm run serve
```

> **Single-instance limit:** Login throttling, collaboration rooms, and the render queue live in process memory, and SQLite runs synchronously on local disk. Run a single instance per `workspace.sqlite` file behind a TLS-terminating reverse proxy.

## Deployment checklist

1. Verify that example downloads work in a signed-out browser.
2. Keep the database, mail spool, secrets, and OAuth keys outside `public/` and `dist/`.
3. Use HTTPS for `FREEFLOW_PUBLIC_URL` in production.
4. Back up `workspace.sqlite` together with its WAL files.
5. Configure the support operator explicitly or leave operator-only workflows unavailable.
6. If Stripe is enabled, verify prices, webhook signing and seat changes in a test tenant before accepting payments.
7. Verify sign-in, invitation, password reset and team isolation after deployment.
