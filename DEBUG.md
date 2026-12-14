# Brand Invite Demo — debug notes

This Worker hosts the brand’s own creator invite app: public page, applications, admin, and creator portal. Vyral does not host those pages. `BrandAffiliateInvite` is not used.

This sample Worker is branded **Acme SaaS**. The brand app keeps invite and application records; Vyral is used for OAuth, organization read, webhooks, creators, links, orders, analytics, KYC, and payouts.

## Routes

- `GET /` — public invite. OAuth returns here with `code` and `state`. Register **this origin** as `redirect_uri` (no `/callback` suffix).
- `GET /apply`, `GET /apply/success` — creator application. New rows are Pending.
- `GET /auth` — team sign-in. No public sign-up.
- `GET /admin` — applications, filters, CSV, credentials card (secret masked unless `?showSecret=1`).
- `POST /admin/applications/:id/resend-email` — resend status email without changing status.
- `GET /admin/integration` — save client credentials, connect, webhook enable/disable, diagnostics.
- `POST /admin/integration/webhook/enable` — `PUT` Platform webhooks + approval mode `PLATFORM`.
- `POST /admin/integration/webhook/disable` — approval mode `DASHBOARD` (stops deliveries; URL stays).
- `GET /admin/orders` — post one sample store order.
- `GET|POST /admin/creators` — create/look up brand-scoped creators; list all; open creator portal.
- Creator portal (no creator login in this sample): `/creator/select` → cookie `brand_demo_creator`. Then `/creator`, `/creator/link`, `/creator/kyc`, `/creator/earnings`, `/creator/payouts`, `/creator/posts`.
- `GET|POST /admin/ambassador-program` — AmbassadorProgram for settlement.
- `GET /admin/analytics` — brand summary + creator breakdown (`from`/`to` Asia/Kolkata).
- `GET /admin/payouts` — brand payouts, or one creator when `email` is set.
- `GET /admin/logs` — webhook payload and decision request/response.
- `POST /api/vyral/webhooks` — signature `X-Vyral-Signature: sha256=<hex>` over raw body.
- `POST /process` — same store-order write as the sample form. Admin email/password as HTTP Basic.

Default sample commission is a flat 10%.

## Vyral Platform calls

With the saved install token:

- `POST /api/platform/oauth/token` · `revoke`
- `GET /api/platform/v1/org`
- `PUT /api/platform/v1/webhooks`
- `PUT /api/platform/v1/partnership-requests/status`
- `GET|POST /api/platform/v1/creators` · `GET .../creators/list`
- `GET|POST /api/platform/v1/affiliate-links` — `shortLink` + `affiliateLink`
- Analytics, social-media-posts, payouts, KYC, store-orders, ambassador-programs

`APP_ORIGIN` is the OAuth redirect. Webhook URL: `{APP_ORIGIN}/api/vyral/webhooks`.

## Database

D1 binding `DB`. Create databases, put ids in `wrangler.jsonc`, apply `migrations/`.

## Secrets

Set with `wrangler secret put`. **Do not commit.**

- `SESSION_SECRET` — admin session cookie
- `ADMIN_EMAIL` / `ADMIN_PASSWORD` — bootstrap admin (`/auth` and `POST /process`)

Changing `ADMIN_PASSWORD` later does not rotate an already-created admin row.
