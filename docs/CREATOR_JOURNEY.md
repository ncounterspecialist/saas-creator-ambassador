# Creator journey (web + mobile)

End-to-end journey for a **creator** in a SaaS ambassador program on Vyral Platform.  
Brand admin / BFF steps are noted only where the creator depends on them.

**Apps in scope**

| Surface | Who | Role in this journey |
|---|---|---|
| Your **mobile app** (iOS / Android) | Creator | Primary daily UX: link, share, stats, KYC, earnings |
| Your **web app** | Creator (optional) | Same flows in browser if you offer web |
| Your **web admin** | Brand team | Approve creator, Connect Vyral (not the creator) |
| Your **backend / BFF** | Server | Only caller of Vyral Platform (`client_secret` + access token) |
| This sample Worker | Demo | Reference UI for the same journey (`/apply`, `/creator/*`) |

Platform contract: https://vyral.co.in/platform/INTEGRATION.md

---

## Journey map (happy path)

```
Apply → Approved → Get short link → Share → Fan clicks → Fan pays
    → Creator sees earnings → Add bank (KYC) → Payout visibility
```

---

## Stage 1 — Apply to the program

**Creator goal:** Join the brand’s ambassador program.

| | Web | Mobile |
|---|---|---|
| UX | Apply form (email, Instagram, etc.) on brand site | In-app “Become an ambassador” / apply screen |
| Data | Your DB stores the application | Same — post to **your** API |
| Vyral | Not required yet | Not required yet |

**Sample repo:** `GET /apply` → Pending application.

**Exit:** Application status = Pending (or Waitlisted).

---

## Stage 2 — Get approved

**Creator goal:** Be accepted so they can earn.

| Actor | Action |
|---|---|
| Brand admin (web) | Approves in your admin UI |
| Your BFF | `POST /api/platform/v1/creators` `{ "email": "creator@…" }` (idempotent) |
| Optional | If webhooks are on: Vyral sends `partnership_request.created`; your server approve/reject via Platform |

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
2. Vyral short link → onelink tracker → brand site/app.
3. Destination carries **`vyral_affid={affiliateCode}`** (this is what pays them).
4. Also carries UTMs (`utm_source=vyral`, `utm_medium=ambassador`, `utm_campaign={code}`) for analytics only.

| Landing | Your product must |
|---|---|
| Brand **website** | Read `vyral_affid`, store cookie/session |
| Brand **mobile app** (if fan lands in-app) | Read deep link / universal link / install referrer; store until purchase |

**Creator UX:** optional “Clicks” on home (from `GET .../analytics/creator` → `clickCount`).

**Exit:** Fan’s session is tagged with the creator’s code.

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
  "affiliateCode": "<from session>",
  "commission": 200
}
```

4. Refunds/cancels → same API with `status: "refunded"` | `"cancelled"`.

**Creator UX:** “You earned ₹X” appears after the next analytics/payouts refresh (push optional).

**Exit:** Attributed order + commission row exist on Vyral for that creator.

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
   |                  |                  |                       |-- redirect + affid
   |                  |                  |<-- paid webhook ------| (your billing)   |
   |                  |                  |-- POST /store-orders ->|                  |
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
- [ ] Deep link handler if the **fan** can land in the same app with `vyral_affid`  

## What the creator never does

- Never enters Platform `client_secret`  
- Never calls Vyral Platform APIs with a brand install token from the device  
- Never builds tracking URLs manually  
- Never relies on UTMs to “prove” a sale  

---

## Related

- Integration PRD (web + mobile architecture): [README.md](../README.md)  
- Sample Worker debug routes: [DEBUG.md](../DEBUG.md)  
- Platform API: https://vyral.co.in/platform/INTEGRATION.md  
