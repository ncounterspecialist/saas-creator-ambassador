# SaaS Creator Ambassador (sample app)

Reference **Cloudflare Worker** for a brand that runs its own creator ambassador program on top of the [Vyral Platform API](https://vyral.co.in/platform/INTEGRATION.md).

The brand app owns invite pages, applications, admin, and the creator portal. Vyral is used only for:

- OAuth install
- Creators + affiliate short links
- Store orders (attribution)
- Analytics, posts, KYC, payouts
- Optional partnership webhooks

Demo branding in the UI is **Lush Hair Africa** (sample only).

## Docs

| Resource | URL |
|---|---|
| Platform integration guide | https://vyral.co.in/platform/INTEGRATION.md |
| Docs hub | https://vyral.co.in/platform/docs |
| OpenAPI | https://vyral.co.in/api/platform/openapi |
| This sample (debug notes) | [DEBUG.md](./DEBUG.md) |

## Prerequisites

1. Cloudflare account + Wrangler
2. Vyral Platform app credentials (`client_id`, `client_secret`) from Vyral
3. A brand org on Vyral with a **SAAS** `StoreIntegration` for your domain

## Quick start

```bash
npm install
npx wrangler d1 create saas-creator-ambassador-app-dev
# paste the database_id into wrangler.jsonc → d1_databases[0].database_id

npx wrangler d1 migrations apply saas-creator-ambassador-app-dev --local
npx wrangler d1 migrations apply saas-creator-ambassador-app-dev --remote

# set secrets (never commit these)
npx wrangler secret put SESSION_SECRET
npx wrangler secret put ADMIN_EMAIL
npx wrangler secret put ADMIN_PASSWORD

# point APP_ORIGIN at your worker URL in wrangler.jsonc
npm run dev
```

Production:

```bash
npx wrangler d1 create saas-creator-ambassador-app-prod
# set env.production.d1_databases[0].database_id in wrangler.jsonc

npx wrangler d1 migrations apply saas-creator-ambassador-app-prod --remote --env production
npx wrangler secret put SESSION_SECRET --env production
npx wrangler secret put ADMIN_EMAIL --env production
npx wrangler secret put ADMIN_PASSWORD --env production

npm run deploy:prod
```

Register the Worker **origin** (no `/callback` path) as the OAuth `redirect_uri` in Vyral. Webhook URL: `{APP_ORIGIN}/api/vyral/webhooks`.

## Secrets (Wrangler only)

| Secret | Purpose |
|---|---|
| `SESSION_SECRET` | Signs admin session cookies |
| `ADMIN_EMAIL` | Bootstrap admin email |
| `ADMIN_PASSWORD` | Bootstrap admin password (hashed at first request) |

Platform `client_id` / `client_secret` are entered in the admin UI (**Vyral connection**) and stored in D1 — not in git.

## Main routes

- `GET /` — public invite (OAuth returns here)
- `GET /apply` — creator application
- `GET /auth` — team sign-in
- `GET /admin/integration` — credentials + Connect Vyral + webhooks
- `GET /admin/creators` — onboard creators
- `GET /creator/link` — affiliate short link
- `GET /creator/kyc` — bank details
- `POST /api/vyral/webhooks` — partnership events

## Attribution & payouts (short)

1. Create creator → create affiliate link → share `shortLink`
2. Capture `vyral_affid` on landing
3. On paid order: `POST /api/platform/v1/store-orders` with `affiliateCode` + `commission`
4. Report via analytics / payouts APIs; collect KYC before bank payouts

UTMs on destinations are analytics-only. Payout attribution uses `affiliateCode` / `vyral_affid`.

## License

Sample code for integrating with Vyral Platform. See Vyral for Platform API terms.
