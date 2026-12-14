# Creator journey (web + mobile)

End-to-end journey for a **creator** in a SaaS ambassador program on Vyral Platform.  
Brand admin / BFF steps are noted only where the creator depends on them.

**Apps in scope**

| Surface | Who | Role in this journey |
|---|---|---|
| Your **mobile app** (iOS / Android) | Creator | Primary daily UX: link, share, stats, KYC, earnings |
| Your **web app** | Creator (optional) | Same flows in browser if you offer web |
| Your **web admin** / sample Worker | Brand team | Optional: approve creators, Connect Vyral, mirror controls in your product |
| **Vyral brand dashboard** | Brand team | Native Vyral controls for the same program (see below) |
| Your **backend / BFF** | Server | Only caller of Vyral Platform (`client_secret` + access token) |
| This sample Worker | Demo | Reference UI for the same journey (`/apply`, `/creator/*`) |

Platform contract: <a href="https://vyral.co.in/platform/INTEGRATION.md" target="_blank" rel="noopener noreferrer">https://vyral.co.in/platform/INTEGRATION.md</a>

### Vyral brand dashboard (controls)

Brands can run ambassador **controls in Vyral** without building every admin screen themselves. Sign in to Vyral as the brand org:

| Control | Where in Vyral | Notes |
|---|---|---|
| **Platform `client_id` / `client_secret`** | <a href="https://vyral.co.in/brand/settings" target="_blank" rel="noopener noreferrer">Brand Settings</a> → **Platform apps** → **Create app** | Copy Client ID + reveal Client secret; set redirect URIs (Worker = origin, no `/callback`). See README Step 0b. **Never share `client_secret`**. |
| Ambassador program (name, terms, ACTIVE/PAUSED, drives) | <a href="https://vyral.co.in/brand/settings" target="_blank" rel="noopener noreferrer">Brand Settings</a> → ambassador program · <a href="https://vyral.co.in/brand/ambassador" target="_blank" rel="noopener noreferrer">Ambassador</a> → **Program** tab | Same program Platform `POST /ambassador-programs` updates |
| Creators, performance, posts, payouts | <a href="https://vyral.co.in/brand/ambassador" target="_blank" rel="noopener noreferrer">https://vyral.co.in/brand/ambassador</a> | Tabs for overview, creators, performance, posts, payouts; filter by creator email |
| Partnership / application decisions | <a href="https://vyral.co.in/brand/dashboard" target="_blank" rel="noopener noreferrer">https://vyral.co.in/brand/dashboard</a> | Used when approval mode is **DASHBOARD** |
| Where new applications are decided | Platform `partnership-approval-mode` | **`DASHBOARD`** = handle in Vyral brand dashboard (webhook deliveries off). **`PLATFORM`** = send `partnership_request.created` to your app webhook so *your* admin (or sample Worker) decides |

Creators still use **your** web/mobile app for daily link/share/earnings. The Vyral brand dashboard is for **brand operators** to configure the program and, if they choose DASHBOARD mode, approve creators inside Vyral.

**Full brand-facing setup order (B1–B12):** see the <a href="https://github.com/ncounterspecialist/saas-creator-ambassador/blob/main/README.md#brand-facing-steps-what-you-do-on-vyral--in-your-product" target="_blank" rel="noopener noreferrer">Brand-facing steps</a> section in the README — store registration alone is not enough; brands still need Platform app credentials, Connect Vyral, and an ACTIVE ambassador program before creators can go live.

---

## Journey map (happy path)

**Gated (invite / apply):**
```
Apply → Approved → Get short link → Share → Fan clicks → Fan pays
    → Creator sees earnings → Add bank (KYC) → Payout visibility
```

**Open access (everyone eligible — no invite flow):**
```
Eligible user taps “Get my link” → Create creator on Vyral → Get short link
    → Share → Fan clicks → Fan pays → Earnings → KYC → Payout visibility
```

---

## Stage 1 — Join the program (apply **or** open access)

**Creator goal:** Be in the brand’s ambassador program so they can get a link.

Brands choose how strict joining is:

### A) Invite / apply flow (gated)

Use when only some creators should join (review, waitlist, VIP).

| | Web | Mobile |
|---|---|---|
| UX | Apply form (email, Instagram, etc.) on brand site | In-app “Become an ambassador” / apply screen |
| Data | Your DB stores the application (Pending / Waitlisted / …) | Same — post to **your** API |
| Vyral | Not required yet | Not required yet |

**Sample repo:** `GET /apply` → Pending application.

**Exit:** Application status = Pending (or Waitlisted) → continue to Stage 2.

### B) Everyone is eligible (no invite / apply flow)

Use when **any signed-in user** (or any user who meets a light rule, e.g. has an account) can become an ambassador immediately — no application form, no waitlist, no “invite-only” gate.

| | What to do |
|---|---|
| Product | Skip apply UI. Show **“Start earning” / “Get my link”** on web + mobile for eligible users. |
| Your BFF | On that tap: `POST /api/platform/v1/creators` `{ email }` (idempotent), then go straight to **Stage 3** (affiliate link). |
| Approval | Treat as auto-approved in *your* product. You do **not** need a Pending → Approved pipeline. |
| Vyral brand dashboard | Still use `/brand/ambassador` for program settings, performance, payouts. Partnership **apply** UIs are unused for this cohort. |
| Webhooks | Optional. If nobody “applies”, you typically leave approval mode on **`DASHBOARD`** or unused; no `partnership_request.created` volume from an apply form. |
| Sample repo | You can deep-link creators to `/creator/select` → `/creator/link` and skip `/apply`. |

**Eligibility rules (your app, not Vyral):** examples — all logged-in users; users with verified email; users in a country; users who completed onboarding. Encode that in your BFF before calling `POST /creators`.

**Exit:** Creator org exists on Vyral for that email → **skip Stage 2** → Stage 3.

---

## Stage 2 — Get approved *(gated programs only)*

**Skip this stage** when everyone is eligible (Stage 1B). Go to Stage 3 after `POST /creators`.

**Creator goal:** Be accepted so they can earn (invite / apply programs only).

Approval can happen in **your product** or in the **Vyral brand dashboard**, depending on partnership approval mode:

| Mode | Who decides | Creator-facing effect |
|---|---|---|
| `DASHBOARD` (default when webhooks are not driving approvals) | Brand ops in **Vyral** (`/brand/dashboard`, ambassador UIs) | Same: creator gets Approved; your app should reflect status |
| `PLATFORM` | Your admin / sample Worker after webhook | Your BFF calls `PUT /api/platform/v1/partnership-requests/status` |

| Actor | Action |
|---|---|
| Brand admin | Approves in **Vyral brand dashboard** *or* your admin UI |
| Your BFF | `POST /api/platform/v1/creators` `{ "email": "creator@…" }` when you need a brand-scoped creator org for links/KYC/analytics (idempotent) |
| Optional webhook path | Vyral sends `partnership_request.created` only when mode is `PLATFORM` and a webhook is registered |

**Creator UX (web + mobile):** push / email / in-app “You’re approved — set up your link”.

**Exit:** Brand-scoped creator exists on Vyral for that email (`creatorOrgId` returned).

---

## Stage 3 — Get my affiliate link

**Creator goal:** Receive a link they can share.

| | Web | Mobile |
|---|---|---|
| Screen | “My link” | “My link” tab |
| Your BFF | `POST /api/platform/v1/affiliate-links` `{ email }` (or GET if already created) | Same |
| Show | `shortLink` (primary), optional tracker | `shortLink` + native **Share** sheet |
| Do not show | Raw store URL you built by hand | Same |

**Response fields the creator cares about**

- `shortLink` — `https://vyral.co.in/p/…` (share this)  
- `affiliateCode` — keep on server; used when recording orders  
- `affiliateLink` — onelink tracker (advanced / debug)

**Sample repo:** `/creator/link` → Create my affiliate link.

**Exit:** Creator has a `shortLink` on screen and can copy/share it.

---

## Stage 4 — Share the link

**Creator goal:** Put the link in front of fans.

| Channel | What they do |
|---|---|
| Instagram story / bio / reel | Paste or sticker `shortLink` |
| WhatsApp / Telegram | Share from mobile share sheet |
| YouTube / blog | Paste `shortLink` |
| Mobile app | System share sheet with `shortLink` text |

**Attribution reminder (creator-facing copy you can use):**  
“Share your Vyral short link. When someone buys through it, you earn commission.”

Creators should **not** strip query params or replace the short link with a bare homepage URL.

**Exit:** Link is live in at least one channel.

---

## Stage 5 — Fan clicks (attribution start)

**Fan journey (not the creator UI, but creators need to understand it):**

1. Fan opens `shortLink`.
2. Vyral short link → brand site/app.
3. Landing carries **UTM params** (this is what your product should read):

| Param | Value |
|---|---|
| `utm_source` | `vyral` |
| `utm_medium` | `ambassador` |
| `utm_campaign` | creator’s affiliate code |

| Landing | Your product must |
|---|---|
| Brand **website** | Read and store UTMs (especially `utm_campaign`) in cookie/session |
| Brand **mobile app** (if fan lands in-app) | Preserve UTM query params from deep link / universal link / install referrer until purchase |

Partners care about **UTMs only** on the landing. Use `utm_campaign` later as `affiliateCode` when posting the paid order.

**Creator UX:** optional “Clicks” on home (from `GET .../analytics/creator` → `clickCount`).

**Exit:** Fan’s session holds the UTM set (creator keyed by `utm_campaign`).

---

## Stage 6 — Fan pays (conversion)

**What happens behind the scenes (creator does nothing):**

1. Fan completes purchase / subscription on **your** checkout (web or in-app purchase).
2. Your billing webhook (Stripe, Razorpay, Play, App Store, etc.) fires **paid**.
3. Your BFF:

```http
POST /api/platform/v1/store-orders
Authorization: Bearer {platform_access_token}

{
  "orderId": "idempotent-id",
  "amount": 1999,
  "currency": "INR",
  "status": "paid",
  "affiliateCode": "<utm_campaign from session>",
  "commission": 200
}
```

4. Refunds/cancels → same API with `status: "refunded"` | `"cancelled"`.

### Subscription renewals

For subscription products, repeat step 3 on **each successful renewal**:

- Assign a **unique `orderId`** for that billing period.
- Reuse the **same `affiliateCode`** stored for the customer.
- Send that period’s `amount` and `commission` with `status: "paid"`.

Renewal commissions appear in creator earnings only after your product posts them. At month end, reconcile Vyral analytics with your paid invoice export before final payouts.

**Creator UX:** Earnings update after the next analytics or payouts refresh (optional push notification).

**Exit:** Attributed order and commission rows exist on Vyral for the creator, including each renewal period you reported.

---

## Stage 7 — See earnings & stats

**Creator goal:** Trust that sharing is working.

| Screen | Data (via your BFF) |
|---|---|
| Home / stats | `GET /api/platform/v1/analytics/creator?email=&from=&to=` → clicks, orders, sales, commission |
| Earnings / payouts | `GET /api/platform/v1/creators/payouts?email=&from=&to=` |
| Posts (optional) | Brand lists story/reel registrations; creator may see “posts that used your code” if you expose it |

**Web + mobile:** same BFF endpoints; mobile uses your session auth, never Platform tokens.

**Sample repo:** `/creator`, `/creator/earnings`, `/creator/payouts`, `/creator/posts`.

**Exit:** Creator can explain their clicks, orders, and commission for a date range.

---

## Stage 8 — Add bank details (KYC)

**Creator goal:** Be ready to get paid.

| | Web | Mobile |
|---|---|---|
| Form | Bank name, account number, IFSC, holder name, SAVINGS/CURRENT | Same fields; no logging of full account number |
| Your BFF | `POST /api/platform/v1/creators/kyc` | Same |
| Status | `GET .../kyc` → `hasBankDetails`, `bankAccountLast4`, beneficiary status | Show masked status only |

**Sample repo:** `/creator/kyc`.

**Exit:** KYC shows bank on file (last4 visible).

---

## Stage 9 — Payout visibility

**Creator goal:** See what they’re owed / what was paid.

- List rows from `creators/payouts` (date range Asia/Kolkata `YYYY-MM-DD`).
- Actual bank transfer is operated under the brand’s ambassador program + your finance process; Platform stores the attributed commission rows and KYC readiness.

**Exit:** Creator can reconcile “orders I drove” vs “commission”.

---

## End-to-end swimlane

```
Creator          Brand admin         Your BFF              Vyral Platform         Fan
   |                  |                  |                       |                  |
   |-- apply -------->|                  |                       |                  |
   |                  |-- approve ------>|                       |                  |
   |                  |                  |-- POST /creators ---->|                  |
   |                  |                  |-- POST /affiliate-links -->|             |
   |<-- shortLink ----|<-----------------|                       |                  |
   |-- share shortLink ----------------------------------------------------------->|
   |                  |                  |                       |<-- open shortLink|
   |                  |                  |                       |-- redirect + UTMs
   |                  |                  |<-- paid webhook ------| (your billing)   |
   |                  |                  |-- POST /store-orders  |                  |
   |                  |                  |   (affiliateCode=utm_campaign) ->|     |
   |-- open earnings ->                  |-- GET payouts/analytics -->|             |
   |-- submit KYC ---->                  |-- POST /creators/kyc ->|                  |
```

---

## Creator-facing screens checklist (mobile)

- [ ] Apply / status (Pending, Approved, Rejected)  
- [ ] Home: clicks, orders, commission (date range)  
- [ ] My link: show `shortLink`, copy, system share  
- [ ] Earnings / payout history  
- [ ] KYC / bank status (masked)  
- [ ] Deep link handler if the **fan** can land in the same app — preserve UTMs (`utm_campaign`)  

## What the creator never does

- Never sees or enters Platform `client_secret` (brand server only — secret leak can post false sales)  
- Never calls Vyral Platform APIs with a brand install token from the device  
- Never builds tracking URLs manually  
- Never relies on UTMs to “prove” a sale  

---

## Related

- Integration PRD (web + mobile architecture): <a href="https://github.com/ncounterspecialist/saas-creator-ambassador/blob/main/README.md" target="_blank" rel="noopener noreferrer">README.md</a>  
- Sample Worker debug routes: <a href="https://github.com/ncounterspecialist/saas-creator-ambassador/blob/main/DEBUG.md" target="_blank" rel="noopener noreferrer">DEBUG.md</a>  
- Platform API: <a href="https://vyral.co.in/platform/INTEGRATION.md" target="_blank" rel="noopener noreferrer">https://vyral.co.in/platform/INTEGRATION.md</a>  
