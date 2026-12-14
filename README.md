# SaaS Ambassador Integration PRD

**Product:** Vyral Platform — creator ambassador program  
**Audience:** Partner product + engineering (existing **web app** and **mobile apps**)  
**Reference sample:** this repo (Cloudflare Worker demo branded as *Lush Hair Africa*)  
**Platform docs:** <a href="https://vyral.co.in/platform/INTEGRATION.md" target="_blank" rel="noopener noreferrer">Integration guide</a> · <a href="https://vyral.co.in/api/platform/openapi" target="_blank" rel="noopener noreferrer">OpenAPI</a> · <a href="https://vyral.co.in/platform/docs" target="_blank" rel="noopener noreferrer">Docs hub</a>

**Creator journey (end-to-end, web + mobile):** <a href="https://github.com/ncounterspecialist/saas-creator-ambassador/blob/main/docs/CREATOR_JOURNEY.md" target="_blank" rel="noopener noreferrer">docs/CREATOR_JOURNEY.md</a>  
Gated: apply → approve → short link → … · Open access: no invite/apply — eligible users go straight to **Get my link**.  

Brand operators can also use the **Vyral brand dashboard** (`/brand/ambassador`, program settings, `/brand/dashboard`) for program controls and approvals when partnership mode is `DASHBOARD`.

**Brand-facing setup checklist** (what the brand must do before / during integration): <a href="https://github.com/ncounterspecialist/saas-creator-ambassador/blob/main/README.md#brand-facing-steps-what-you-do-on-vyral--in-your-product" target="_blank" rel="noopener noreferrer">§ Brand-facing steps</a>.

---

## Brand-facing steps (what you do on Vyral + in your product)

Registering the SAAS store alone is **not** enough. Work through these in order. Steps marked **Vyral** are in the Vyral brand UI; **Your product** are in your web/mobile app or this sample Worker.

| # | Step | Where | Done when |
|---|---|---|---|
| **B1** | Brand account exists (email login, brand org, enterprise profile) | **Vyral** sign-up / onboarding | You can open `/brand/settings` |
| **B2** | Ask Vyral ops to register your SAAS store *(or confirm it’s done)* | Vyral admin `/admin/brands/register` | Store domain live as `SAAS` (e.g. `headroomapp.ai`) |
| **B3** | Create a **Platform app** → copy `client_id` + `client_secret` | **Vyral** → Brand → **Settings** → **Platform apps** → **Create app** | Credentials copied; redirect URI(s) set; scopes `read` + `write` |
| **B4** | Store credentials on your **server only** | **Your product** (or sample `/admin/integration`) | Secret never in mobile, git, or Slack |
| **B5** | **Connect Vyral** (OAuth install) | **Your product** admin “Connect Vyral” (uses B3) | `GET /api/platform/v1/org` returns your org |
| **B6** | Register / activate **ambassador program** | **Vyral** `/brand/ambassador` → Program **or** your admin via Platform API | Program `ACTIVE` with terms + drives |
| **B7** | Choose how creators join | **Your product** | Gated apply **or** open access (“Get my link” for everyone eligible) |
| **B8** | Choose where applications are approved *(if gated)* | **Vyral** partnership approval mode | `DASHBOARD` = approve in Vyral `/brand/dashboard` · `PLATFORM` = webhooks to your admin |
| **B9** | Ship creator UX | **Your product** web + mobile | Short link, share, stats, earnings, KYC |
| **B10** | Capture UTMs on landing; post paid orders and each subscription renewal | **Your product** backend | `utm_campaign` → `affiliateCode` on `store-orders`; unique `orderId` per paid period |
| **B11** | Month-end reconciliation of confirmed earnings | **Your product** finance + Vyral analytics | Align paid invoices with Vyral monthly totals before payout |
| **B12** | (Optional) Register webhooks | **Your product** + Platform `PUT /webhooks` | Enable mode `PLATFORM` if you approve in-app |

### After B2 only (“store registered”)

You are **not** integration-ready yet. You still need **B3–B6** at minimum (credentials → Connect → program), then **B7–B10** for a live creator loop.

### Brand checklist (print / ticket)

- [ ] **B1** Brand login works on Vyral  
- [ ] **B2** SAAS `StoreIntegration` confirmed for your domain  
- [ ] **B3** Platform app created; Client ID + secret saved in vault  
- [ ] **B4** Secret never shared with creators or client apps  
- [ ] **B5** Connect Vyral succeeded; org verified  
- [ ] **B6** Ambassador program ACTIVE  
- [ ] **B7** Join path chosen (apply vs open access)  
- [ ] **B8** Approval mode chosen (Vyral dashboard vs your app)  
- [ ] **B9** Creator can get and share `shortLink` (web and/or mobile)  
- [ ] **B10** First paid order and a renewal both appear in `/brand/ambassador` payouts / analytics  
- [ ] **B11** Month-end reconciliation process defined (billing vs Vyral analytics)  
- [ ] **B12** Webhooks verified (only if `PLATFORM` mode)  

Detailed UI clicks for **B3**: <a href="https://github.com/ncounterspecialist/saas-creator-ambassador/blob/main/README.md#step-0b--get-client_id-and-client_secret-vyral-brand-settings" target="_blank" rel="noopener noreferrer">Step 0b</a>.  
Engineering detail for **B5–B12**: <a href="https://github.com/ncounterspecialist/saas-creator-ambassador/blob/main/README.md#7-step-by-step-integration" target="_blank" rel="noopener noreferrer">§ 7 Step-by-step integration</a>.

---

## 1. Purpose

Add Vyral’s creator ambassador stack into an **existing** product without rewriting checkout or moving the brand UI onto Vyral.

| Your app keeps | Vyral Platform provides |
|---|---|
| Web + mobile UX | OAuth install on the brand org |
| Creator invite / apply / admin | Brand-scoped creators |
| Session, auth, billing | Affiliate `shortLink` + tracker |
| Order / subscription source of truth | Order attribution + commission rows |
| Push / email to users | Analytics, posts, KYC, payouts APIs |
| | Optional partnership webhooks |

This repo is a **reference Worker** that implements those Platform calls end-to-end. Copy the flows into your web backend and mobile clients — do not require creators to use this Worker in production.

---

## 2. Goals

1. Brand admin connects Vyral once (OAuth); every API call is org-scoped by the access token.
2. Creators (web or mobile) get a shareable **`shortLink`**; clicks and paid conversions attribute to them.
3. Your backend posts paid and refunded orders, including each subscription renewal, with `affiliateCode` and `commission`.
4. Web admin + mobile creator surfaces show analytics, earnings, KYC, payouts.
5. Optional: approve creator applications inside your app via webhooks.

## 3. Non-goals (v1)

- Replacing your payment gateway or subscription billing.
- Hosting your creator portal on `vyral.co.in`.
- OAuth `refresh_token` grant (use `/oauth/token/renew` while the access token is valid).
- Shipping this Worker as your production app (it is a sample).
- Teaching partners Vyral-internal click params — on the landing you only need **UTMs**.

---

## 4. Architecture (web + mobile)

```
┌─────────────────────────────────────────────────────────────┐
│  Your product                                               │
│  ┌──────────────┐  ┌──────────────┐  ┌───────────────────┐ │
│  │ Web (admin / │  │ iOS / Android│  │ Your API / BFF    │ │
│  │  creator UI) │  │  creator app │  │ (only place with  │ │
│  └──────┬───────┘  └──────┬───────┘  │  client_secret +  │ │
│         │                 │          │  access_token)    │ │
│         └────────┬────────┘          └─────────┬─────────┘ │
│                  │ HTTPS (your session)          │ Bearer    │
└──────────────────┼───────────────────────────────┼───────────┘
                   │                               │
                   ▼                               ▼
            Your auth                          Vyral Platform
                                            /api/platform/*
```

**Rules**

1. Call **only** `/api/platform/*` with Platform access tokens.
2. **`client_secret`, install `access_token`, and webhook `signingSecret` stay on your server** — never in web JS bundles, mobile apps, or public repos.
3. Organization context comes from the token — do not send an org id header.
4. Mobile and web UIs talk to **your** API; your API talks to Vyral.

---

## 5. How attribution works

Attribution answers: *which creator drove this conversion?*

### 5.1 Path

1. Your backend creates a brand-scoped creator (`POST /api/platform/v1/creators` `{ email }`).
2. Your backend creates an affiliate link (`POST /api/platform/v1/affiliate-links` `{ email }`).
3. Response includes:
   - `affiliateCode` — tracking id  
   - `shortLink` — `https://vyral.co.in/p/…` (what creators share)  
   - `affiliateLink` — onelink tracker under the short link  
   - `storeDomain` — your brand domain (SAAS store integration)
4. Creator shares **`shortLink`** (web or mobile share sheet).
5. Visitor opens short link → lands on your site/app with **UTM params only** (what your product should read):

| Param | Value |
|---|---|
| `utm_source` | `vyral` |
| `utm_medium` | `ambassador` |
| `utm_campaign` | the creator’s `affiliateCode` |

6. **Web:** persist those UTMs (especially `utm_campaign`) in a first-party cookie / local storage.  
   **Mobile:** same via universal link / App Link / install referrer / deferred deep link query string.
7. On **paid** conversion, your backend posts the order to Vyral. Use **`utm_campaign` as `affiliateCode`**:

```http
POST /api/platform/v1/store-orders
Authorization: Bearer {access_token}
Content-Type: application/json

{
  "orderId": "your-idempotent-id",
  "amount": 1999,
  "currency": "INR",
  "status": "paid",
  "affiliateCode": "<utm_campaign from the session>",
  "commission": 200
}
```

8. Also post `status: "refunded"` | `"cancelled"` when those events happen.

### 5.2 What partners care about on the landing

**UTMs only.** Wire your analytics and session stitching to `utm_source` / `utm_medium` / `utm_campaign`.  
`utm_campaign` is the creator key you send back as `affiliateCode` on `store-orders`.

Do **not** invent your own tracking URLs. Always give creators Platform `shortLink` / `affiliateLink` so those UTMs are stamped for you.

---

## 6. How payouts work

1. Register an **ambassador program** (`POST /api/platform/v1/ambassador-programs`) — required for settlement context (`ACTIVE` / `PAUSED`, `terms`, `drives`).
2. You calculate **commission** in your product (%, flat, tier) and send it on each `store-orders` call.
3. Vyral stores attributed payout rows for reporting.
4. **Creator mobile/web:** `GET /api/platform/v1/creators/payouts?email=&from=&to=` (via your BFF).
5. **Brand admin web:** `GET /api/platform/v1/payouts?from=&to=`.
6. Before bank payouts: `POST /api/platform/v1/creators/kyc` (bank fields); `GET .../kyc` for `hasBankDetails`, `bankAccountLast4`, beneficiary status.
7. Customer payment still happens on **your** gateway. Vyral is not the customer PSP.

Dates `from` / `to` are **Asia/Kolkata** calendar days (`YYYY-MM-DD`).

---

## 7. Step-by-step integration

### Step 0 — Vyral prerequisites

1. Brand user exists on Vyral (email + brand org + enterprise profile).
2. Admin registers SAAS store: Vyral admin **`/admin/brands/register`**  
   - `storeDomain` e.g. `headroomapp.ai` (no `https://`)  
   - `storeType`: `SAAS`  
   - `planId` required  
3. Create Platform app credentials on the **Vyral brand page** (next subsection).

### Step 0b — Get `client_id` and `client_secret` (Vyral brand settings)

Brand operators create the OAuth app themselves in Vyral (no need to wait for a Vyral engineer to email secrets).

1. Sign in to Vyral as the **brand** (same org that owns the SAAS store).
2. Open **Brand → Settings**: <a href="https://vyral.co.in/brand/settings" target="_blank" rel="noopener noreferrer">https://vyral.co.in/brand/settings</a>  
   (development: <a href="https://development.vyral.co.in/brand/settings" target="_blank" rel="noopener noreferrer">https://development.vyral.co.in/brand/settings</a>).
3. Scroll to the **Platform apps** section (`PlatformOAuthAppsSettings`).
4. Click **Create app**.
5. Fill in:
   - **App name** — e.g. `Headroom ambassador` or `Creator invite app`
   - **Redirect URIs** — one per line, **exact** match for OAuth return  
     - Your production web Connect callback origin, **or**  
     - Sample Worker: `{APP_ORIGIN}` with **no `/callback` suffix** (OAuth returns to `GET /`)
   - **Scopes** — enable `read` and `write` for create flows (links, orders, KYC)
6. Click **Create Platform app**.
7. On the new app card:
   - Copy **Client ID**
   - Reveal and copy **Client secret** (eye icon; keep server-side only)
8. Paste both into your product (or this sample’s **Admin → Vyral connection** / `/admin/integration`). Never put the secret in mobile apps or public git.

**Never reveal `client_secret` to anyone** — not creators, not contractors without need-to-know, not client-side code, not screenshots in tickets/Slack, not public repos.

With `client_secret` (and a stolen or minted install token), an attacker can call Platform **write** APIs as your brand — including **`POST /api/platform/v1/store-orders`**. That means they can post **false paid sales**, attribute fake commissions to chosen creators, and **distort revenue / payout reporting**. Treat the secret like a production bank credential: server vault only, rotate if leaked, revoke installs when staff leave.

You can create more than one Platform app per brand (e.g. staging vs production) with different redirect URIs.

### Step 1 — Server: OAuth install (web admin)

1. Admin clicks **Connect Vyral** in your web settings (uses the `client_id` / secret from Step 0b).
2. Browser → `{HOST}/oauth/authorize?response_type=code&client_id&redirect_uri&scope=write&state`.
3. Your **server** exchanges the code:

`POST /api/platform/oauth/token` with `client_secret` (never from mobile).

4. Persist `access_token`, `org_id`, `install_id` in your vault / DB.
5. Verify `GET /api/platform/v1/org`.
6. Renew: `POST /api/platform/oauth/token/renew`. Disconnect: `/oauth/revoke`.

**Mobile apps do not run OAuth for the brand install.** Only your web admin (or trusted server) does.

### Step 2 — Ambassador program

`POST /api/platform/v1/ambassador-programs` from your admin API. Expose ACTIVE/PAUSED in web admin.

### Step 3 — Creators

When a creator is approved in your product (web or mobile apply flow):

- Your BFF: `POST /api/platform/v1/creators` `{ email }` (idempotent).
- Store `creatorOrgId` if useful; **email** is the key for most Platform APIs.

### Step 4 — Affiliate links

- BFF: `POST` / `GET /api/platform/v1/affiliate-links?email=`.
- **Web creator UI** and **mobile creator screen:** show `shortLink`, native share sheet on mobile.
- Keep `affiliateCode` server-side for order posting.

### Step 5 — Capture affiliate (web + mobile)

| Surface | Capture |
|---|---|
| Web | Capture UTMs on first hit (`utm_campaign` especially); first-party cookie (SameSite=Lax), 30d+ TTL |
| Mobile | Universal Links / App Links / Play Install Referrer / deferred deep link — keep the UTM query params until first paid conversion |
| Cross-device | Prefer email/login stitching: bind stored `utm_campaign` to the account on your server |

Your checkout must read stored **`utm_campaign`** → send as `affiliateCode` on `store-orders`.

### Step 6 — Record orders (backend only)

Hook your existing **paid** / **refunded** / **cancelled** webhooks (Stripe, Razorpay, Play Billing, App Store, etc.) → `POST /api/platform/v1/store-orders`.

`orderId` must be idempotent. Retries with the same id are safe and do not duplicate the commission.

#### Subscription renewals

Recurring creator commissions are recorded only when your product reports each successful paid period. Your billing system remains the source of truth for charges; Vyral does not generate renewal commissions independently.

For the initial purchase and for **each subsequent renewal**, call `POST /api/platform/v1/store-orders` with:

1. A **unique `orderId`** for that billing period (for example your gateway invoice id, or `{subscriptionId}-{YYYY-MM}`). Reusing a previous period’s `orderId` will not create an additional commission.
2. The **same `affiliateCode`** retained for that customer from `utm_campaign`.
3. That period’s `amount` and `commission`, with `status: "paid"`.

A renewal that is charged in your billing system but not posted to Vyral will not appear in creator earnings for that period.

#### Month-end reconciliation

Before treating commissions as final for a calendar month, compare Vyral analytics and payout rows for that range with your billing export of paid invoices. Post any missing periods, then proceed with creator payouts from the reconciled ledger.

Reference: <a href="https://vyral.co.in/platform/INTEGRATION.md" target="_blank" rel="noopener noreferrer">Platform INTEGRATION.md — Store orders</a>.

### Step 7 — Analytics & posts

| Surface | APIs (via BFF) |
|---|---|
| Brand web admin | `analytics/summary`, `analytics/creators`, `social-media-posts` |
| Creator web + mobile | `analytics/creator?email=&from=&to=` (includes `clickCount`) |

### Step 8 — Payouts & KYC UX

| Surface | Behavior |
|---|---|
| Creator mobile/web | Earnings list, bank form → your BFF → Platform KYC + payouts |
| Brand web | Finance table → brand `payouts` |

Never collect full account numbers in mobile logs; show `bankAccountLast4` only.

### Step 9 — Webhooks (optional)

1. `PUT /api/platform/v1/webhooks` — HTTPS URL on **your server**, events `["partnership_request.created"]`.
2. Enable: `PUT .../partnership-approval-mode` `{ "newCreatorApprovalMode": "PLATFORM" }`.
3. Disable deliveries: `"DASHBOARD"` (URL kept).
4. Verify `X-Vyral-Signature: sha256=<hex>` (HMAC-SHA256 of **raw** body).
5. Approve/reject: `PUT .../partnership-requests/status`.

Mobile does not receive Vyral webhooks directly.

### Step 10 — Hardening

- All Platform calls from your BFF with `Authorization: Bearer`.
- **`client_secret` and install `access_token` never leave the server** — leak = forged `store-orders` / fake revenue.
- Rotate/renew tokens; handle 401/403; revoke on offboarding.
- Webhook handler returns 2xx quickly; dedupe on `X-Vyral-Delivery-Id`.
- Mobile attestation / your session auth in front of every BFF route that proxies Vyral.

---

## 8. Surfaces to build

### Web (brand admin)

- Connect / disconnect Vyral  
- Ambassador program settings  
- Applications + approve (if webhooks)  
- Creator list, analytics, brand payouts, sample/debug order (optional)

### Web (creator)

- My short link + share  
- Stats, earnings, payouts  
- KYC bank form  

### Mobile (creator) — iOS & Android

- Home stats (clicks / orders / commission)  
- My link + system share sheet  
- Earnings / payout history  
- KYC form  
- Deep link handler that preserves UTMs when the app is the landing surface  

### Mobile (brand) — optional later

- Not required for v1; brand ops can stay web-only.

### Your backend

- OAuth token store  
- Proxy Platform APIs for session-authenticated users  
- Order paid/refunded → `store-orders`  
- Webhook endpoint + signature verify  

---

## 9. Mapping to this sample repo

| Your product | Sample Worker route |
|---|---|
| Connect Vyral | `/admin/integration` |
| Creators | `/admin/creators` |
| Program | `/admin/ambassador-program` |
| Analytics / payouts | `/admin/analytics`, `/admin/payouts` |
| Creator link / KYC | `/creator/link`, `/creator/kyc` |
| Webhook | `POST /api/vyral/webhooks` |
| Sample order | `/admin/orders` or `POST /process` |

Run the sample locally to learn the Platform contract, then reimplement against your web + mobile stack.

---

## 10. Acceptance criteria

- [ ] Brand completes OAuth from **web admin**; `GET /org` succeeds.  
- [ ] Mobile never embeds `client_secret` or Platform access token.  
- [ ] Creator (web + mobile) can display and share `shortLink`.  
- [ ] Web cookie + mobile deep link both persist UTMs (`utm_campaign`) until conversion.  
- [ ] Initial paid order appears in analytics and creator payouts.  
- [ ] Subscription renewal posts a new `orderId` and appears as a separate commission.  
- [ ] Refunded order updates reporting.  
- [ ] KYC write/read works from web and mobile via BFF.  
- [ ] Webhook signature verified; approve works (if enabled).  
- [ ] No Platform secrets in git, APK/IPA, frontend bundles, or shared chats; `client_secret` never shown to creators.

---

## 11. Milestones

| Milestone | Scope |
|---|---|
| **M1** | Server OAuth + token vault + web Connect UI |
| **M2** | Program + creators + short link on web + mobile share |
| **M3** | Web + mobile affiliate capture + `store-orders` (initial purchase and renewals) |
| **M4** | Analytics + payouts + KYC (web admin + creator mobile) |
| **M5** | Webhooks + in-app approve (optional) |

---

## 12. Running this sample Worker

```bash
npm install
npx wrangler d1 create saas-creator-ambassador-app-dev
# put database_id into wrangler.jsonc

npx wrangler d1 migrations apply saas-creator-ambassador-app-dev --local
npx wrangler d1 migrations apply saas-creator-ambassador-app-dev --remote

npx wrangler secret put SESSION_SECRET
npx wrangler secret put ADMIN_EMAIL
npx wrangler secret put ADMIN_PASSWORD

# set APP_ORIGIN in wrangler.jsonc to your worker URL
npm run dev
```

Secrets are **never** committed. See <a href="https://github.com/ncounterspecialist/saas-creator-ambassador/blob/main/DEBUG.md" target="_blank" rel="noopener noreferrer">DEBUG.md</a> and <a href="https://github.com/ncounterspecialist/saas-creator-ambassador/blob/main/CI.md" target="_blank" rel="noopener noreferrer">CI.md</a>.  
Platform credentials come from Vyral **Brand → Settings → Platform apps** (Step 0b); paste them into the sample admin UI (**Vyral connection**) — stored in D1, not git.

**OAuth `redirect_uri`:** Worker origin only (no `/callback`).  
**Webhook:** `{APP_ORIGIN}/api/vyral/webhooks`.

---

## 13. References

- <a href="https://vyral.co.in/platform/INTEGRATION.md" target="_blank" rel="noopener noreferrer">https://vyral.co.in/platform/INTEGRATION.md</a>  
- <a href="https://vyral.co.in/platform/docs" target="_blank" rel="noopener noreferrer">https://vyral.co.in/platform/docs</a>  
- <a href="https://vyral.co.in/platform/docs/reference" target="_blank" rel="noopener noreferrer">https://vyral.co.in/platform/docs/reference</a>  
- <a href="https://vyral.co.in/api/platform/openapi" target="_blank" rel="noopener noreferrer">https://vyral.co.in/api/platform/openapi</a>  
- <a href="https://github.com/ncounterspecialist/saas-creator-ambassador/blob/main/docs/CREATOR_JOURNEY.md" target="_blank" rel="noopener noreferrer">Creator journey</a>  

If this PRD and OpenAPI disagree on a field shape, **trust OpenAPI**.
