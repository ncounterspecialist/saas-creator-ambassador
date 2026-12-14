import { hashPassword, hmacSha256Hex, randomId, randomToken, readSession, signSession, timingSafeEqual, verifyPassword } from './invite-crypto';
import { sendStatusEmail, statusEmail, type CloudflareEmail, type EmailMessage } from './invite-email';
import {
  CATEGORIES,
  COUNTRIES,
  DEMO_CLOSING,
  DEMO_NOTICE,
  esc,
  htmlResponse,
  landingBody,
  maskSecret,
  shell,
} from './invite-html';
import {
  APPLICATION_STATUSES,
  MemoryStore,
  normalizeHandle,
  type Application,
  type ApplicationStatus,
  type PartnershipRequest,
  type Store,
} from './invite-store';
import { handleBrandAdmin } from './invite-brand-admin';
import { handleCreatorPortal } from './invite-creator';
import {
  DEMO_CREATOR_COOKIE,
  parseDemoCreatorCookie,
} from './invite-demo-creator';
import { postStoreOrder } from './orders';
import { defaultCommission, type OrderStatus } from './reward';
import {
  authorizeUrl,
  exchangeAuthorizationCode,
  readVyralOrganization,
  readVyralWebhookStatus,
  registerVyralWebhook,
  revokeVyralToken,
  sendPartnershipDecision,
  setVyralPartnershipApprovalMode,
  type VyralWebhookStatus,
} from './invite-vyral';

/** Example delivery body brands must handle for partnership_request.created. */
const WEBHOOK_PAYLOAD_EXAMPLE = `{
  "id": "delivery-uuid",
  "event": "partnership_request.created",
  "createdAt": "2026-12-14T07:00:00.000Z",
  "data": {
    "requestId": "pr_…",
    "storeDomain": "brand.myshopify.com",
    "creatorEmail": "creator@example.com",
    "instagramUsername": "creator_handle",
    "status": "PENDING",
    "createdAt": "2026-12-14T07:00:00.000Z"
  }
}`;

const WEBHOOK_HEADERS_EXAMPLE = `Content-Type: application/json
User-Agent: Vyral-Webhooks/1.0
X-Vyral-Event: partnership_request.created
X-Vyral-Delivery-Id: delivery-uuid
X-Vyral-Signature: sha256=<hex>`;

export type InviteEnv = {
  VYRAL_HOST: string;
  APP_ORIGIN?: string;
  SESSION_SECRET?: string;
  ADMIN_EMAIL?: string;
  ADMIN_PASSWORD?: string;
  EMAIL?: CloudflareEmail;
  EMAIL_FROM?: string;
};

const SESSION_COOKIE = 'brand_invite_session';
const THEME_COOKIE = 'brand_invite_theme';

export async function handleInviteApp(
  request: Request,
  env: InviteEnv,
  fetchImpl: typeof fetch,
  store: Store | null,
): Promise<Response> {
  const url = new URL(request.url);
  const origin = appOrigin(env, url);
  const dark = readCookie(request, THEME_COOKIE) === 'dark';
  if (store) await ensureAdmin(store, env);
  const session = await currentSession(request, env);
  const signedIn = session != null;

  if (url.pathname === '/theme' && request.method === 'POST') {
    const form = await request.formData();
    const returnPath = safeReturn(String(form.get('return') ?? '/'));
    const next = dark ? 'light' : 'dark';
    return redirect(returnPath, [cookie(THEME_COOKIE, next, url, 60 * 60 * 24 * 365)]);
  }

  if (url.pathname === '/auth/sign-out' && request.method === 'POST') {
    return redirect('/', [
      cookie(SESSION_COOKIE, '', url, 0),
      cookie(DEMO_CREATOR_COOKIE, '', url, 0),
    ]);
  }

  if (url.pathname === '/auth' && request.method === 'GET') {
    return page(env, url, dark, signedIn, {
      title: 'Team sign-in · Brand Invite Demo',
      description: 'Sign in for the Lush Hair brand team.',
      path: '/auth',
      admin: true,
      body: authForm(String(url.searchParams.get('next') ?? '/admin'), ''),
    });
  }

  if (url.pathname === '/auth' && request.method === 'POST') {
    return signIn(request, env, store, url);
  }

  if (url.pathname === '/apply' && request.method === 'GET') {
    return page(env, url, dark, signedIn, {
      title: 'Apply · Brand Invite Demo',
      description: 'Apply to the sample Lush Hair Africa creator program.',
      path: '/apply',
      notice: DEMO_NOTICE,
      body: applyForm({}, {}),
    });
  }

  if (url.pathname === '/apply' && request.method === 'POST') {
    return submitApplication(request, env, store, url, dark, signedIn);
  }

  if (url.pathname === '/apply/success' && request.method === 'GET') {
    return page(env, url, dark, signedIn, {
      title: 'Application received · Brand Invite Demo',
      description: 'The sample creator application was saved.',
      path: '/apply/success',
      notice: DEMO_NOTICE,
      body: '<main><h1>Application received</h1><p>Your application is Pending. The brand team reviews it in this demo.</p></main>',
    });
  }

  if (url.pathname === '/api/vyral/webhooks' && request.method === 'POST') {
    return handleWebhook(request, env, store, fetchImpl);
  }

  if ((url.pathname === '/' || url.pathname === '/callback') && request.method === 'GET' && url.searchParams.get('code')) {
    return finishOAuth(request, env, store, fetchImpl, url, session);
  }

  if (url.pathname === '/' && request.method === 'GET') {
    return page(env, url, dark, signedIn, {
      title: 'Brand Invite Demo · Lush Hair Africa',
      description: 'A sample creator invite page for the Lush Hair Africa team.',
      path: '/',
      notice: DEMO_NOTICE,
      body: landingBody(),
    });
  }

  if (url.pathname === '/program' && request.method === 'GET') {
    return redirect('/');
  }

  const creatorResponse = await handleCreatorPortal(request, env, store, fetchImpl, url, dark);
  if (creatorResponse) return creatorResponse;

  if (url.pathname === '/admin/select-creator') {
    return redirect('/creator/select');
  }
  if (url.pathname === '/admin/links' || url.pathname.startsWith('/admin/links/')) {
    return redirect('/creator/link');
  }
  if (url.pathname === '/admin/kyc' || url.pathname.startsWith('/admin/kyc/')) {
    return redirect('/creator/kyc');
  }
  if (url.pathname === '/admin/social-media-posts') {
    return redirect('/creator/posts');
  }

  if (!session) {
    return redirect(`/auth?next=${encodeURIComponent(url.pathname + url.search)}`);
  }
  const demoCreator = parseDemoCreatorCookie(
    (() => {
      const raw = readCookie(request, DEMO_CREATOR_COOKIE);
      if (!raw) return null;
      try {
        return decodeURIComponent(raw);
      } catch {
        return raw;
      }
    })(),
  );

  if (!store) {
    return page(env, url, dark, true, {
      title: 'Database required · Brand Invite Demo',
      description: 'The demo database is not configured.',
      path: url.pathname,
      admin: true,
      body: '<main><h1>Database required</h1><p>Create the D1 database and apply migrations before using the admin portal.</p></main>',
      demoCreator,
    }, 503);
  }

  if (url.pathname === '/admin' && request.method === 'GET') {
    return renderAdmin(env, store, url, dark, demoCreator);
  }
  if (url.pathname === '/admin/export.csv' && request.method === 'GET') {
    return exportCsv(store, url);
  }
  const review = url.pathname.match(/^\/admin\/applications\/([^/]+)$/);
  if (review && request.method === 'GET') {
    return renderReview(env, store, review[1], url, dark, '', demoCreator);
  }
  const statusPost = url.pathname.match(/^\/admin\/applications\/([^/]+)\/status$/);
  if (statusPost && request.method === 'POST') {
    return changeStatus(request, env, store, fetchImpl, statusPost[1], url, dark, session.email);
  }
  const resendEmail = url.pathname.match(/^\/admin\/applications\/([^/]+)\/resend-email$/);
  if (resendEmail && request.method === 'POST') {
    return resendStatusEmail(env, store, resendEmail[1], url, dark);
  }
  const removeApp = url.pathname.match(/^\/admin\/applications\/([^/]+)\/remove$/);
  if (removeApp && request.method === 'POST') {
    return removeApplication(request, store, removeApp[1], env, url, dark);
  }
  const requestAction = url.pathname.match(/^\/admin\/requests\/([^/]+)\/(approve|reject|remove)$/);
  if (requestAction && request.method === 'POST') {
    return partnershipAction(request, env, store, fetchImpl, requestAction[1], requestAction[2], url, dark, session.email);
  }
  if (url.pathname === '/admin/integration' && request.method === 'GET') {
    return renderIntegration(env, store, url, dark, origin, '', demoCreator, fetchImpl);
  }
  if (url.pathname === '/admin/integration/credentials' && request.method === 'POST') {
    return saveCredentials(request, store, origin);
  }
  if (url.pathname === '/admin/integration/credentials/remove' && request.method === 'POST') {
    await store.clearCredentials();
    await store.clearInstall();
    return redirect('/admin/integration');
  }
  if (url.pathname === '/admin/integration/connect' && request.method === 'POST') {
    return startConnect(store, env, origin, session.email);
  }
  if (url.pathname === '/admin/integration/disconnect' && request.method === 'POST') {
    return disconnect(store, env, fetchImpl);
  }
  if (url.pathname === '/admin/integration/webhook' && request.method === 'POST') {
    return enableWebhooks(store, env, fetchImpl, origin);
  }
  if (url.pathname === '/admin/integration/webhook/enable' && request.method === 'POST') {
    return enableWebhooks(store, env, fetchImpl, origin);
  }
  if (url.pathname === '/admin/integration/webhook/disable' && request.method === 'POST') {
    return disableWebhooks(store, env, fetchImpl, origin);
  }
  if (url.pathname === '/admin/integration/test-token' && request.method === 'POST') {
    return testToken(store, env, fetchImpl, url, dark);
  }
  if (url.pathname === '/admin/integration/test-webhook' && request.method === 'POST') {
    return testWebhook(request, env, store, fetchImpl, origin, url, dark);
  }
  if (url.pathname === '/admin/integration/exchange' && request.method === 'POST') {
    return manualExchange(request, env, store, fetchImpl, origin, session.email);
  }
  if (url.pathname === '/admin/logs' && request.method === 'GET') {
    return renderLogs(env, store, url, dark, demoCreator);
  }
  if (url.pathname === '/admin/orders' && request.method === 'GET') {
    return renderOrders(env, url, dark, orderDefaults(), '', demoCreator);
  }
  if (url.pathname === '/admin/orders' && request.method === 'POST') {
    return submitSampleOrder(request, env, store, fetchImpl, url, dark, demoCreator);
  }
  const brandAdmin = await handleBrandAdmin(request, env, store, fetchImpl, url, dark, demoCreator);
  if (brandAdmin) return brandAdmin;
  return text('Not found', 404);
}

export async function adminCredentialsMatch(
  store: Store,
  env: InviteEnv,
  email: string,
  password: string,
): Promise<boolean> {
  await ensureAdmin(store, env);
  const admin = await store.findAdmin(email.trim().toLowerCase());
  if (!admin || admin.role !== 'admin' || !password) return false;
  return verifyPassword(password, admin.passwordHash);
}

async function ensureAdmin(store: Store, env: InviteEnv): Promise<void> {
  const email = env.ADMIN_EMAIL?.trim().toLowerCase() ?? '';
  const password = env.ADMIN_PASSWORD ?? '';
  if (!email || !password) return;
  if (await store.findAdmin(email)) return;
  await store.insertAdmin(email, await hashPassword(password));
}

async function currentSession(request: Request, env: InviteEnv): Promise<{ email: string } | null> {
  const secret = env.SESSION_SECRET?.trim() ?? '';
  const token = readCookie(request, SESSION_COOKIE);
  if (!secret || !token) return null;
  const session = await readSession(secret, token);
  return session ? { email: session.email } : null;
}

async function signIn(request: Request, env: InviteEnv, store: Store | null, url: URL): Promise<Response> {
  const form = await request.formData();
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  const password = String(form.get('password') ?? '');
  const next = safeReturn(String(form.get('next') ?? '/admin'));
  const secret = env.SESSION_SECRET?.trim() ?? '';
  if (!store || !secret) {
    return page(env, url, false, false, {
      title: 'Team sign-in · Brand Invite Demo',
      description: 'Sign in for the Lush Hair brand team.',
      path: '/auth',
      admin: true,
      body: authForm(next, 'Set SESSION_SECRET, ADMIN_EMAIL, and ADMIN_PASSWORD, then create the database.'),
    }, 503);
  }
  const admin = await store.findAdmin(email);
  if (!admin || admin.role !== 'admin' || !(await verifyPassword(password, admin.passwordHash))) {
    return page(env, url, false, false, {
      title: 'Team sign-in · Brand Invite Demo',
      description: 'Sign in for the Lush Hair brand team.',
      path: '/auth',
      admin: true,
      body: authForm(next, 'That email or password is not an admin account.'),
    }, 401);
  }
  const token = await signSession(secret, email, Date.now() + 12 * 60 * 60 * 1000);
  return redirect(next, [cookie(SESSION_COOKIE, token, url, 12 * 60 * 60)]);
}

async function submitApplication(
  request: Request,
  env: InviteEnv,
  store: Store | null,
  url: URL,
  dark: boolean,
  signedIn: boolean,
): Promise<Response> {
  const form = await request.formData();
  const values = {
    fullName: String(form.get('fullName') ?? '').trim(),
    email: String(form.get('email') ?? '').trim().toLowerCase(),
    phone: String(form.get('phone') ?? '').trim(),
    country: String(form.get('country') ?? ''),
    instagramHandle: normalizeHandle(String(form.get('instagramHandle') ?? '')),
    instagramFollowers: String(form.get('instagramFollowers') ?? '').trim(),
    tiktokHandle: normalizeHandle(String(form.get('tiktokHandle') ?? '')),
    youtubeChannel: String(form.get('youtubeChannel') ?? '').trim(),
    website: String(form.get('website') ?? '').trim(),
    contentCategory: String(form.get('contentCategory') ?? ''),
    consent: form.get('consent') === 'yes',
  };
  const errors: Record<string, string> = {};
  if (!values.fullName) errors.fullName = 'Enter your full name.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) errors.email = 'Enter a valid email. Use the same email as your Vyral account.';
  if (values.phone.length < 5) errors.phone = 'Enter a phone number.';
  if (!COUNTRIES.includes(values.country as (typeof COUNTRIES)[number])) errors.country = 'Choose a country.';
  if (!values.instagramHandle) errors.instagramHandle = 'Enter an Instagram handle.';
  if (!/^\d+$/.test(values.instagramFollowers)) errors.instagramFollowers = 'Enter a follower count.';
  if (!CATEGORIES.includes(values.contentCategory as (typeof CATEGORIES)[number])) errors.contentCategory = 'Choose a category.';
  if (values.website && !/^https?:\/\//.test(values.website)) errors.website = 'A website must start with http:// or https://.';
  if (!values.consent) errors.consent = 'Consent is required.';
  if (!store) errors.form = 'The database is not ready, so the application was not saved.';
  if (Object.keys(errors).length > 0) {
    return page(env, url, dark, signedIn, {
      title: 'Apply · Brand Invite Demo',
      description: 'Apply to the sample Lush Hair Africa creator program.',
      path: '/apply',
      notice: DEMO_NOTICE,
      body: applyForm(values, errors),
    }, store ? 400 : 503);
  }
  try {
    await store!.insertApplication({
      id: randomId(),
      fullName: values.fullName,
      email: values.email,
      phone: values.phone,
      country: values.country,
      instagramHandle: values.instagramHandle,
      instagramFollowers: Number(values.instagramFollowers),
      tiktokHandle: values.tiktokHandle,
      youtubeChannel: values.youtubeChannel,
      website: values.website,
      contentCategory: values.contentCategory,
      createdAt: new Date().toISOString(),
    });
  } catch {
    return page(env, url, dark, signedIn, {
      title: 'Apply · Brand Invite Demo',
      description: 'Apply to the sample Lush Hair Africa creator program.',
      path: '/apply',
      notice: DEMO_NOTICE,
      body: applyForm(values, { email: 'An application for this email is already saved.' }),
    }, 409);
  }
  return redirect('/apply/success');
}

export async function handleWebhook(
  request: Request,
  env: InviteEnv,
  store: Store | null,
  fetchImpl: typeof fetch,
): Promise<Response> {
  if (!store) return json({ ok: false, error: 'Database is not ready.' }, 503);
  const rawBody = await request.text();
  const install = await store.getInstall();
  const provided = request.headers.get('X-Vyral-Signature') ?? '';
  const secret = install?.signingSecret ?? '';
  if (!secret || !provided.startsWith('sha256=')) {
    return json({ ok: false, error: 'Invalid signature.' }, 401);
  }
  const expected = `sha256=${await hmacSha256Hex(secret, rawBody)}`;
  if (!(await timingSafeEqual(provided, expected))) {
    return json({ ok: false, error: 'Invalid signature.' }, 401);
  }
  let payload: { event?: unknown; data?: Record<string, unknown> };
  try {
    payload = JSON.parse(rawBody) as { event?: unknown; data?: Record<string, unknown> };
  } catch {
    return json({ ok: false, error: 'Malformed JSON.' }, 400);
  }
  if (payload.event !== 'partnership_request.created' || !payload.data) {
    return json({ ok: false, error: 'Unsupported event.' }, 400);
  }
  const requestId = payload.data.requestId;
  if (typeof requestId !== 'string' || !requestId) {
    return json({ ok: false, error: 'Malformed JSON.' }, 400);
  }
  const instagramUsername = typeof payload.data.instagramUsername === 'string' ? payload.data.instagramUsername : null;
  const creatorEmail = typeof payload.data.creatorEmail === 'string' ? payload.data.creatorEmail : null;
  const vyralStatus = typeof payload.data.status === 'string' ? payload.data.status : null;
  const row: PartnershipRequest = {
    id: randomId(),
    vyralRequestId: requestId,
    eventType: 'partnership_request.created',
    instagramUsername,
    creatorEmail,
    vyralStatus,
    rawPayload: rawBody,
    receivedAt: new Date().toISOString(),
    processingState: 'recorded',
    applicationId: null,
    decisionMethod: '',
    decisionPath: '',
    decisionBody: '',
    decisionResponse: '',
    decisionHttpStatus: null,
    decisionSentAt: '',
  };
  const created = await store.insertPartnershipRequest(row);
  if (!created) {
    const existing = await store.getPartnershipRequestByVyralId(requestId);
    if (existing) return json({ ok: true, duplicate: true }, 200);
    return json({ ok: false, error: 'Could not store the event.' }, 500);
  }
  const matched = await matchApplication(store, creatorEmail, instagramUsername);
  row.applicationId = matched?.id ?? null;
  row.processingState = matched ? 'waiting' : 'unmatched';
  await store.updatePartnershipRequest(row);
  if (matched && (matched.status === 'Approved' || matched.status === 'Rejected') && install?.active && install.accessToken) {
    await decide(store, env, fetchImpl, row, install.accessToken, matched.status === 'Approved' ? 'approve' : 'reject');
  }
  return json({ ok: true }, 200);
}

async function matchApplication(store: Store, creatorEmail: string | null, instagramUsername: string | null) {
  const email = creatorEmail?.trim().toLowerCase() ?? '';
  if (email) {
    const byEmail = await store.findApplicationByEmail(email);
    if (byEmail) return byEmail;
  }
  const handle = instagramUsername ? normalizeHandle(instagramUsername) : '';
  if (!email && handle) return store.findApplicationByHandle(handle);
  return null;
}

async function decide(
  store: Store,
  env: InviteEnv,
  fetchImpl: typeof fetch,
  row: PartnershipRequest,
  accessToken: string,
  action: 'approve' | 'reject',
): Promise<void> {
  try {
    const result = await sendPartnershipDecision(env.VYRAL_HOST, accessToken, row.vyralRequestId, action, fetchImpl);
    row.processingState = action === 'approve' ? 'approved' : 'rejected';
    row.decisionMethod = result.method;
    row.decisionPath = result.path;
    row.decisionBody = result.requestBody;
    row.decisionResponse = result.body;
    row.decisionHttpStatus = result.status;
    row.decisionSentAt = new Date().toISOString();
  } catch (error) {
    row.processingState = 'error';
    row.decisionResponse = error instanceof Error ? error.message : 'Vyral decision failed.';
    row.decisionSentAt = new Date().toISOString();
  }
  await store.updatePartnershipRequest(row);
}

async function finishOAuth(
  request: Request,
  env: InviteEnv,
  store: Store | null,
  fetchImpl: typeof fetch,
  url: URL,
  session: { email: string } | null,
): Promise<Response> {
  if (!store || !session) return redirect('/auth?next=/admin/integration');
  const code = url.searchParams.get('code') ?? '';
  const state = url.searchParams.get('state') ?? '';
  const adminEmail = await store.consumeOAuthState(state, new Date().toISOString());
  if (!adminEmail || adminEmail !== session.email) {
    return redirect('/admin/integration?error=state');
  }
  const credentials = await store.getCredentials();
  if (!credentials) return redirect('/admin/integration?error=credentials');
  const origin = appOrigin(env, url);
  try {
    const token = await exchangeAuthorizationCode(env.VYRAL_HOST, {
      code,
      redirectUri: origin,
      clientId: credentials.clientId,
      clientSecret: credentials.clientSecret,
    }, fetchImpl);
    const org = await readVyralOrganization(env.VYRAL_HOST, token.accessToken, fetchImpl);
    const existing = await store.getInstall();
    const expiresAt = token.expiresIn > 0
      ? new Date(Date.now() + token.expiresIn * 1000).toISOString()
      : '';
    await store.saveInstall({
      accessToken: token.accessToken,
      orgId: org.orgId,
      orgName: org.name,
      installId: token.installId,
      scope: token.scope,
      tokenExpiresAt: expiresAt,
      connectedAt: new Date().toISOString(),
      active: true,
      webhookId: existing?.webhookId ?? '',
      webhookUrl: existing?.webhookUrl ?? '',
      signingSecret: existing?.signingSecret ?? '',
      webhookRegisteredAt: existing?.webhookRegisteredAt ?? '',
    });
  } catch {
    return redirect('/admin/integration?error=token');
  }
  return redirect('/admin/integration?connected=1');
}

async function renderAdmin(env: InviteEnv, store: Store, url: URL, dark: boolean, demoCreator: { email: string; creatorOrgId: string } | null): Promise<Response> {
  const filter = {
    search: url.searchParams.get('q') ?? '',
    status: url.searchParams.get('status') ?? '',
    country: url.searchParams.get('country') ?? '',
  };
  const showSecret = url.searchParams.get('showSecret') === '1';
  const origin = appOrigin(env, url);
  const [counts, applications, requests, credentials, install] = await Promise.all([
    store.countByStatus(),
    store.listApplications(filter),
    store.listPartnershipRequests(),
    store.getCredentials(),
    store.getInstall(),
  ]);
  const statusBadge = (status: string) => {
    const kind = status === 'Approved' ? ' ok' : status === 'Rejected' ? ' danger' : status === 'Waitlisted' ? ' warn' : '';
    return `<span class="badge${kind}">${esc(status)}</span>`;
  };
  const rows = applications.map((row) => `<tr>
    <td><a href="/admin/applications/${esc(row.id)}">${esc(row.fullName)}</a></td>
    <td>${esc(row.email)}</td>
    <td>@${esc(row.instagramHandle)}</td>
    <td>${esc(row.country)}</td>
    <td>${statusBadge(row.status)}</td>
    <td>${esc(row.createdAt)}</td>
  </tr>`).join('') || '<tr><td colspan="6" class="empty">No applications match this filter.</td></tr>';
  const requestRows = requests.map((row) => `<tr>
    <td>${esc(row.instagramUsername ?? '')}</td>
    <td>${esc(row.creatorEmail ?? '')}</td>
    <td>${esc(row.vyralRequestId)}</td>
    <td>${esc(row.receivedAt)}</td>
    <td>${esc(row.processingState)}</td>
    <td>
      ${row.processingState === 'approved' || row.processingState === 'rejected' ? '' : `<form class="inline" method="post" action="/admin/requests/${esc(row.id)}/approve"><button type="submit">Approve</button></form>
      <form class="inline" method="post" action="/admin/requests/${esc(row.id)}/reject"><button class="secondary" type="submit">Reject</button></form>`}
      <form class="inline" method="post" action="/admin/requests/${esc(row.id)}/remove"><button class="secondary" type="submit">Remove</button></form>
    </td>
  </tr>`).join('') || '<tr><td colspan="6">No partnership requests yet.</td></tr>';
  const secretDisplay = !credentials?.clientSecret
    ? '—'
    : showSecret
      ? credentials.clientSecret
      : maskSecret(credentials.clientSecret);
  const secretToggle = credentials?.clientSecret
    ? (showSecret
      ? '<a href="/admin">Hide secret</a>'
      : '<a href="/admin?showSecret=1">Show secret</a>')
    : '';
  const credentialsCard = `<section class="panel">
    <div class="panel-head"><h2>Vyral app credentials</h2></div>
    <div class="panel-body">
      <p>Use these if your store or backend calls Vyral Platform APIs or this app's <code>POST /process</code>. Manage Connect under <a href="/admin/integration">Vyral connection</a>.</p>
      <ul>
        <li>Client ID: <code>${esc(credentials?.clientId ?? '—')}</code></li>
        <li>Client secret: <code>${esc(secretDisplay)}</code> ${secretToggle}</li>
        <li>OAuth redirect URI: <code>${esc(origin)}</code></li>
        <li>Webhook URL: <code>${esc(`${origin}/api/vyral/webhooks`)}</code></li>
        <li>Order ingest: <code>POST ${esc(`${origin}/process`)}</code> (HTTP Basic = admin email/password; body uses <code>affiliateCode</code>)</li>
        <li>Vyral host: <code>${esc(env.VYRAL_HOST)}</code></li>
        <li>Connected org: ${esc(install?.orgName || install?.orgId || 'Not connected')}</li>
      </ul>
    </div>
  </section>`;
  const body = `<main>
    <div class="page-head">
      <h1>Applications</h1>
      <p>Review creator applications and partnership requests from Vyral.</p>
    </div>
    <div class="grid cols-5">
      <article class="stat"><h2>${counts.total}</h2><p>Total</p></article>
      <article class="stat"><h2>${counts.Pending}</h2><p>Pending</p></article>
      <article class="stat"><h2>${counts.Approved}</h2><p>Approved</p></article>
      <article class="stat"><h2>${counts.Waitlisted}</h2><p>Waitlisted</p></article>
      <article class="stat"><h2>${counts.Rejected}</h2><p>Rejected</p></article>
    </div>
    ${credentialsCard}
    <section class="panel">
      <div class="panel-head"><h2>Filter applications</h2></div>
      <div class="panel-body">
        <form method="get" action="/admin">
          <div class="field-row cols-3">
            <div><label for="q">Search</label><input id="q" name="q" value="${esc(filter.search)}"></div>
            <div><label for="status">Status</label><select id="status" name="status"><option value="">All</option>${APPLICATION_STATUSES.map((status) => `<option ${filter.status === status ? 'selected' : ''}>${status}</option>`).join('')}</select></div>
            <div><label for="country">Country</label><select id="country" name="country"><option value="">All</option>${COUNTRIES.map((country) => `<option ${filter.country === country ? 'selected' : ''}>${country}</option>`).join('')}</select></div>
          </div>
          <div class="actions">
            <button type="submit">Filter</button>
            <a class="button secondary" href="/admin/export.csv?q=${esc(encodeURIComponent(filter.search))}&status=${esc(filter.status)}&country=${esc(filter.country)}">Export CSV</a>
          </div>
        </form>
      </div>
    </section>
    <section class="panel">
      <div class="panel-head"><h2>Applications</h2></div>
      <div class="table-wrap" style="border:0;border-radius:0;box-shadow:none;"><table><thead><tr><th>Name</th><th>Email</th><th>Instagram</th><th>Country</th><th>Status</th><th>Applied</th></tr></thead><tbody>${rows}</tbody></table></div>
    </section>
    <section class="panel">
      <div class="panel-head"><h2>Partnership requests from Vyral</h2></div>
      <div class="table-wrap" style="border:0;border-radius:0;box-shadow:none;"><table><thead><tr><th>Instagram username</th><th>Creator email</th><th>Request ID</th><th>Received</th><th>State</th><th>Actions</th></tr></thead><tbody>${requestRows}</tbody></table></div>
    </section>
  </main>`;
  return page(env, url, dark, true, {
    title: 'Applications · Brand Invite Demo',
    description: 'Review sample creator applications.',
    path: '/admin',
    admin: true,
    body,
    demoCreator,
  });
}

async function renderReview(env: InviteEnv, store: Store, id: string, url: URL, dark: boolean, banner: string, demoCreator: { email: string; creatorOrgId: string } | null = null): Promise<Response> {
  const application = await store.getApplication(id);
  if (!application) return text('Not found', 404);
  const audit = await store.listAudit(id);
  const history = audit.map((entry) => `<li>${esc(entry.createdAt)} · ${esc(entry.adminEmail)} · ${esc(entry.previousStatus)} → ${esc(entry.newStatus)} · ${esc(entry.note)}</li>`).join('') || '<li>No review history yet.</li>';
  const body = `<main>
    <h1>${esc(application.fullName)}</h1>
    ${banner}
    <p>${esc(application.email)} · ${esc(application.phone)} · ${esc(application.country)}</p>
    <p>Instagram @${esc(application.instagramHandle)} · ${application.instagramFollowers} followers</p>
    <p>TikTok ${esc(application.tiktokHandle || '—')} · YouTube ${esc(application.youtubeChannel || '—')} · Website ${esc(application.website || '—')}</p>
    <p>${esc(application.contentCategory)} · ${esc(application.status)} · applied ${esc(application.createdAt)}</p>
    <form method="post" action="/admin/applications/${esc(application.id)}/status">
      <label for="status">Status</label>
      <select id="status" name="status">${APPLICATION_STATUSES.map((status) => `<option ${application.status === status ? 'selected' : ''}>${status}</option>`).join('')}</select>
      <label for="notes">Admin notes</label>
      <textarea id="notes" name="notes">${esc(application.adminNotes)}</textarea>
      <p><button type="submit">Review status</button></p>
    </form>
    ${application.status === 'Approved' || application.status === 'Waitlisted' || application.status === 'Rejected'
      ? `<form method="post" action="/admin/applications/${esc(application.id)}/resend-email">
      <p><button class="secondary" type="submit">Resend status email</button></p>
    </form>`
      : ''}
    ${application.status === 'Approved'
      ? `<p><a class="button" href="/admin/creators?email=${esc(encodeURIComponent(application.email))}">Create creator org for this email</a></p>`
      : ''}
    <form method="post" action="/admin/applications/${esc(application.id)}/remove">
      <p><button class="secondary" type="submit">Remove application</button></p>
    </form>
    <h2>Audit history</h2>
    <ul>${history}</ul>
  </main>`;
  return page(env, url, dark, true, {
    title: `${application.fullName} · Brand Invite Demo`,
    description: 'Review one creator application.',
    path: `/admin/applications/${application.id}`,
    admin: true,
    body,
    demoCreator,
  });
}

async function changeStatus(
  request: Request,
  env: InviteEnv,
  store: Store,
  fetchImpl: typeof fetch,
  id: string,
  url: URL,
  dark: boolean,
  adminEmail: string,
): Promise<Response> {
  const application = await store.getApplication(id);
  if (!application) return text('Not found', 404);
  const form = await request.formData();
  const status = String(form.get('status') ?? '');
  const notes = String(form.get('notes') ?? '');
  if (!APPLICATION_STATUSES.includes(status as ApplicationStatus)) return text('Invalid status', 400);
  if (form.get('confirm') !== 'yes') {
    const body = `<main><h1>Confirm status</h1><p>Change ${esc(application.fullName)} from ${esc(application.status)} to ${esc(status)}.</p>
      <form method="post" action="/admin/applications/${esc(id)}/status">
        <input type="hidden" name="status" value="${esc(status)}">
        <input type="hidden" name="notes" value="${esc(notes)}">
        <input type="hidden" name="confirm" value="yes">
        <button type="submit">Confirm</button>
        <a class="button secondary" href="/admin/applications/${esc(id)}">Cancel</a>
      </form></main>`;
    return page(env, url, dark, true, {
      title: 'Confirm status · Brand Invite Demo',
      description: 'Confirm an application status change.',
      path: `/admin/applications/${id}/status`,
      admin: true,
      body,
    demoCreator,
  });
  }
  const previous = application.status;
  const now = new Date().toISOString();
  await store.updateApplication(id, { status: status as ApplicationStatus, adminNotes: notes, reviewedAt: now, updatedAt: now });
  if (previous !== status || notes !== application.adminNotes) {
    await store.addAudit({
      id: randomId(),
      applicationId: id,
      adminEmail,
      previousStatus: previous,
      newStatus: status,
      note: notes,
      createdAt: now,
    });
  }
  let banner = '<p>Status saved.</p>';
  if (previous !== status && (status === 'Approved' || status === 'Waitlisted' || status === 'Rejected')) {
    const message = statusEmail(status as ApplicationStatus, application);
    if (message) {
      const delivery = await sendStatusEmail(message, env);
      banner += emailFallback(message, delivery.detail, delivery.sent);
    }
    if (status === 'Approved' || status === 'Rejected') {
      const install = await store.getInstall();
      const open = await store.listOpenRequestsForApplication(id);
      if (install?.active && install.accessToken) {
        for (const row of open) {
          await decide(store, env, fetchImpl, row, install.accessToken, status === 'Approved' ? 'approve' : 'reject');
        }
      }
    }
  }
  return renderReview(env, store, id, url, dark, banner);
}

async function resendStatusEmail(
  env: InviteEnv,
  store: Store,
  id: string,
  url: URL,
  dark: boolean,
): Promise<Response> {
  const application = await store.getApplication(id);
  if (!application) return text('Not found', 404);
  const message = statusEmail(application.status, application);
  if (!message) {
    return renderReview(
      env,
      store,
      id,
      url,
      dark,
      '<p class="error">Status email is only available after Approved, Waitlisted, or Rejected.</p>',
    );
  }
  const delivery = await sendStatusEmail(message, env);
  return renderReview(env, store, id, url, dark, emailFallback(message, delivery.detail, delivery.sent));
}

async function removeApplication(request: Request, store: Store, id: string, env: InviteEnv, url: URL, dark: boolean): Promise<Response> {
  const form = await request.formData();
  if (form.get('confirm') !== 'yes') {
    return page(env, url, dark, true, {
      title: 'Remove application · Brand Invite Demo',
      description: 'Confirm removal of a creator application.',
      path: `/admin/applications/${id}/remove`,
      admin: true,
      body: `<main><h1>Remove this application?</h1><form method="post"><button name="confirm" value="yes" type="submit">Remove</button></form></main>`,
    demoCreator,
  });
  }
  await store.deleteApplication(id);
  return redirect('/admin');
}

async function partnershipAction(
  request: Request,
  env: InviteEnv,
  store: Store,
  fetchImpl: typeof fetch,
  id: string,
  action: string,
  url: URL,
  dark: boolean,
  _adminEmail: string,
): Promise<Response> {
  const form = await request.formData();
  const rows = await store.listPartnershipRequests();
  const row = rows.find((item) => item.id === id);
  if (!row) return text('Not found', 404);
  if (action === 'remove') {
    if (form.get('confirm') !== 'yes') {
      return page(env, url, dark, true, {
        title: 'Remove partnership request · Brand Invite Demo',
        description: 'Confirm removal of a Vyral partnership request.',
        path: url.pathname,
        admin: true,
        body: `<main><h1>Remove request ${esc(row.vyralRequestId)}?</h1><form method="post"><button name="confirm" value="yes" type="submit">Remove</button></form></main>`,
    demoCreator,
  });
    }
    await store.deletePartnershipRequest(id);
    return redirect('/admin');
  }
  const install = await store.getInstall();
  if (!install?.active || !install.accessToken) return text('Connect Vyral before sending a decision.', 409);
  await decide(store, env, fetchImpl, row, install.accessToken, action === 'approve' ? 'approve' : 'reject');
  return redirect('/admin');
}

async function exportCsv(store: Store, url: URL): Promise<Response> {
  const rows = await store.listApplications({
    search: url.searchParams.get('q') ?? '',
    status: url.searchParams.get('status') ?? '',
    country: url.searchParams.get('country') ?? '',
  });
  const header = ['full_name', 'email', 'phone', 'country', 'instagram_handle', 'instagram_followers', 'content_category', 'status', 'created_at'];
  const lines = [header.join(',')].concat(rows.map((row) => [
    row.fullName, row.email, row.phone, row.country, row.instagramHandle, String(row.instagramFollowers), row.contentCategory, row.status, row.createdAt,
  ].map(csvCell).join(',')));
  return new Response(lines.join('\n'), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="applications.csv"',
      'Cache-Control': 'no-store',
    },
  });
}

type SampleOrderForm = {
  affiliateCode: string;
  orderId: string;
  amount: string;
  currency: string;
  status: string;
  commission: string;
};

function orderDefaults(): SampleOrderForm {
  return {
    affiliateCode: '',
    orderId: 'sample-order-1',
    amount: '1000',
    currency: 'INR',
    status: 'paid',
    commission: '',
  };
}

function renderOrders(env: InviteEnv, url: URL, dark: boolean, values: SampleOrderForm, notice: string, demoCreator: { email: string; creatorOrgId: string } | null = null): Response {
  const statusOption = (value: OrderStatus, label: string) =>
    `<option value="${value}"${values.status === value ? ' selected' : ''}>${label}</option>`;
  const body = `<main>
    <h1>Sample order</h1>
    ${notice}
    <p>Posts one paid (or refunded/cancelled) order to <code>POST /api/platform/v1/store-orders</code>. Commission defaults to 10% of amount when left blank.</p>
    <p><code>POST /process</code> accepts the same fields (or an <code>orders</code> array) with this admin email and password as HTTP Basic authentication.</p>
    <form method="post" action="/admin/orders">
      <label for="affiliateCode">Affiliate code</label>
      <input id="affiliateCode" name="affiliateCode" value="${esc(values.affiliateCode)}" required>
      <label for="orderId">Order</label>
      <input id="orderId" name="orderId" value="${esc(values.orderId)}" required>
      <label for="amount">Amount</label>
      <input id="amount" name="amount" inputmode="decimal" value="${esc(values.amount)}" required>
      <label for="currency">Currency</label>
      <input id="currency" name="currency" value="${esc(values.currency)}" required>
      <label for="commission">Commission (optional)</label>
      <input id="commission" name="commission" inputmode="decimal" value="${esc(values.commission)}" placeholder="default 10%">
      <label for="status">Status</label>
      <select id="status" name="status">
        ${statusOption('paid', 'Paid')}
        ${statusOption('refunded', 'Refunded')}
        ${statusOption('cancelled', 'Cancelled')}
      </select>
      <p><button type="submit">Post order</button></p>
    </form>
  </main>`;
  return page(env, url, dark, true, {
    title: 'Sample order · Brand Invite Demo',
    description: 'Post a sample store order to Vyral.',
    path: '/admin/orders',
    admin: true,
    body,
    demoCreator,
  });
}

async function submitSampleOrder(
  request: Request,
  env: InviteEnv,
  store: Store,
  fetchImpl: typeof fetch,
  url: URL,
  dark: boolean,
  demoCreator: { email: string; creatorOrgId: string } | null = null,
): Promise<Response> {
  const form = await request.formData();
  const values: SampleOrderForm = {
    affiliateCode: String(form.get('affiliateCode') ?? '').trim(),
    orderId: String(form.get('orderId') ?? '').trim(),
    amount: String(form.get('amount') ?? '').trim(),
    currency: String(form.get('currency') ?? '').trim(),
    status: String(form.get('status') ?? '').trim(),
    commission: String(form.get('commission') ?? '').trim(),
  };
  const amount = Number(values.amount);
  const commissionRaw = values.commission === '' ? undefined : Number(values.commission);
  if (
    !values.affiliateCode
    || !values.orderId
    || !Number.isFinite(amount)
    || (commissionRaw !== undefined && !Number.isFinite(commissionRaw))
    || (values.status !== 'paid' && values.status !== 'refunded' && values.status !== 'cancelled')
  ) {
    return renderOrders(env, url, dark, values, '<p class="error">Enter an affiliate code, order id, amount, and status.</p>', demoCreator);
  }
  const result = await postStoreOrder(env.VYRAL_HOST, store, {
    affiliateCode: values.affiliateCode,
    orderId: values.orderId,
    amount,
    currency: values.currency,
    status: values.status,
    commission: commissionRaw,
  }, fetchImpl);
  if (result.error || !result.order) {
    return renderOrders(env, url, dark, values, `<p class="error">${esc(result.error ?? 'The order was not posted.')}</p>`, demoCreator);
  }
  const order = result.order;
  const commissionNote = commissionRaw === undefined
    ? ` (default ${defaultCommission(amount)})`
    : '';
  return renderOrders(
    env,
    url,
    dark,
    values,
    `<p>Vyral recorded order ${esc(order.orderId)}. Sale ${esc(String(order.amount))} ${esc(order.currency)}, commission ${esc(String(order.commission))}${esc(commissionNote)}, affiliate ${esc(order.affiliateCode)}, recorded=${esc(String(order.recorded))}.</p>`,
    demoCreator,
  );
}

async function renderIntegration(
  env: InviteEnv,
  store: Store,
  url: URL,
  dark: boolean,
  origin: string,
  extra: string,
  demoCreator: { email: string; creatorOrgId: string } | null = null,
  fetchImpl: typeof fetch = fetch,
): Promise<Response> {
  const [credentials, install, requests] = await Promise.all([
    store.getCredentials(),
    store.getInstall(),
    store.listPartnershipRequests(),
  ]);
  let remoteWebhook: VyralWebhookStatus | null = null;
  if (install?.active && install.accessToken) {
    try {
      remoteWebhook = await readVyralWebhookStatus(env.VYRAL_HOST, install.accessToken, fetchImpl);
    } catch {
      remoteWebhook = null;
    }
  }
  const error = url.searchParams.get('error');
  const errorText = error === 'state' ? 'The Vyral return could not be verified.'
    : error === 'credentials' ? 'Save the client id and secret first.'
      : error === 'token' ? 'Vyral rejected the connection.'
        : '';
  const webhookUrl = `${origin}/api/vyral/webhooks`;
  const bodyJson = JSON.stringify({ url: webhookUrl, events: ['partnership_request.created'] }, null, 2);
  const last = requests[0]?.receivedAt ?? '—';
  const revealSecret = url.searchParams.get('revealSecret') === '1';
  const savedSecret = credentials?.clientSecret
    ? (revealSecret ? credentials.clientSecret : maskSecret(credentials.clientSecret))
    : '—';
  const revealLink = credentials?.clientSecret
    ? (revealSecret
      ? '<a href="/admin/integration">Hide secret</a>'
      : '<a href="/admin/integration?revealSecret=1">Reveal saved secret</a>')
    : '';
  const webhookRegistered = Boolean(
    remoteWebhook?.registered || (install?.webhookUrl && install?.signingSecret),
  );
  const deliveriesEnabled = remoteWebhook
    ? remoteWebhook.deliveriesEnabled
    : Boolean(webhookRegistered && install?.webhookUrl);
  const webhookStatusLabel = !install?.active
    ? 'Connect Vyral first'
    : !webhookRegistered
      ? 'Not registered'
      : deliveriesEnabled
        ? 'Enabled — Vyral sends partnership_request.created here'
        : 'Disabled — URL registered; new creators stay in the Vyral dashboard';
  const body = `<main>
    <h1>Vyral connection</h1>
    ${errorText ? `<p class="error">${esc(errorText)}</p>` : ''}
    ${url.searchParams.get('connected') ? '<p>Vyral is connected. The access token is stored on the server.</p>' : ''}
    ${extra}
    <h2>1. App credentials</h2>
    <p>Paste the Platform OAuth app Client ID and secret from Vyral. They also appear on the <a href="/admin">dashboard</a> when you want to copy them for your own store integration.</p>
    <form method="post" action="/admin/integration/credentials">
      <label for="clientId">Client ID</label>
      <input id="clientId" name="clientId" value="${esc(credentials?.clientId ?? '')}" autocomplete="off">
      <label for="clientSecret">Client secret</label>
      <input id="clientSecret" name="clientSecret" type="password" value="" autocomplete="new-password">
      <p>Saved secret: <code>${esc(savedSecret)}</code> ${revealLink}. Leave the field blank to keep the current secret.</p>
      <button type="submit">Save credentials</button>
    </form>
    <form method="post" action="/admin/integration/credentials/remove"><button class="secondary" type="submit">Remove credentials</button></form>
    <h2>2. Connect Vyral</h2>
    <p>OAuth redirect: <code>${esc(origin)}</code></p>
    <p>Webhook URL: <code>${esc(webhookUrl)}</code></p>
    <form method="post" action="/admin/integration/connect"><button type="submit">Connect Vyral</button></form>
    <form method="post" action="/admin/integration/disconnect"><button class="secondary" type="submit">Disconnect</button></form>
    <h2>3. Webhooks</h2>
    <p><strong>Status:</strong> ${esc(webhookStatusLabel)}</p>
    <p>This install receives only events for <em>this</em> brand org (token <code>org_id</code>). Other brands never share this endpoint.</p>
    <p>Register URL (Platform API):</p>
    <pre>PUT ${esc(env.VYRAL_HOST.replace(/\/$/, ''))}/api/platform/v1/webhooks
Authorization: Bearer ••••
Content-Type: application/json

${esc(bodyJson)}</pre>
    <p><strong>Delivery headers</strong></p>
    <pre>${esc(WEBHOOK_HEADERS_EXAMPLE)}</pre>
    <p><strong>Delivery body</strong> (<code>partnership_request.created</code>)</p>
    <pre>${esc(WEBHOOK_PAYLOAD_EXAMPLE)}</pre>
    <p>Verify <code>X-Vyral-Signature</code> as HMAC-SHA256 of the raw body with your signing secret. Respond <code>2xx</code> quickly. Match creators by <code>creatorEmail</code>, then <code>instagramUsername</code>.</p>
    <p>
      <strong>Enable</strong> registers this URL + event and sets approval mode to <code>PLATFORM</code> (Vyral POSTs here).<br>
      <strong>Disable</strong> sets approval mode to <code>DASHBOARD</code> (stops delivery; URL/secret stay registered).
    </p>
    <form method="post" action="/admin/integration/webhook/enable" style="display:inline-block;margin-right:0.5rem">
      <button type="submit"${install?.active ? '' : ' disabled'}>Enable webhooks</button>
    </form>
    <form method="post" action="/admin/integration/webhook/disable" style="display:inline-block">
      <button class="secondary" type="submit"${install?.active && webhookRegistered ? '' : ' disabled'}>Disable webhooks</button>
    </form>
    <h2>4. Diagnostics</h2>
    <ul>
      <li>Host: ${esc(env.VYRAL_HOST)}</li>
      <li>Client ID: ${esc(credentials?.clientId ?? '—')}</li>
      <li>Client secret: ${esc(maskSecret(credentials?.clientSecret ?? ''))}</li>
      <li>Access token: ${esc(maskSecret(install?.accessToken ?? ''))}</li>
      <li>Signing secret: ${esc(maskSecret(install?.signingSecret ?? ''))}</li>
      <li>Organization: ${esc(install?.orgName || install?.orgId || '—')}</li>
      <li>Install ID: ${esc(install?.installId || '—')}</li>
      <li>Scope: ${esc(install?.scope || '—')}</li>
      <li>Token expiry: ${esc(install?.tokenExpiresAt || '—')}</li>
      <li>Connected: ${esc(install?.connectedAt || '—')}</li>
      <li>Webhook URL: ${esc(install?.webhookUrl || '—')}</li>
      <li>Webhook ID: ${esc(install?.webhookId || '—')}</li>
      <li>Webhook registered: ${esc(install?.webhookRegisteredAt || '—')}</li>
      <li>Events received: ${requests.length}</li>
      <li>Last event: ${esc(last)}</li>
      <li>Token endpoint: ${esc(`${env.VYRAL_HOST.replace(/\/$/, '')}/api/platform/oauth/token`)}</li>
      <li>Organization endpoint: ${esc(`${env.VYRAL_HOST.replace(/\/$/, '')}/api/platform/v1/org`)}</li>
      <li>Webhook endpoint: ${esc(`${env.VYRAL_HOST.replace(/\/$/, '')}/api/platform/v1/webhooks`)}</li>
      <li>Decision endpoint: ${esc(`${env.VYRAL_HOST.replace(/\/$/, '')}/api/platform/v1/partnership-requests/status`)}</li>
    </ul>
    <h2>5. Tests</h2>
    <form method="post" action="/admin/integration/test-token"><button type="submit">Check access token</button></form>
    <form method="post" action="/admin/integration/test-webhook">
      <label for="testHandle">Instagram username</label>
      <input id="testHandle" name="instagramUsername" value="vyral-test-handle">
      <label for="testEmail">Creator email</label>
      <input id="testEmail" name="creatorEmail" value="">
      <button type="submit">Send signed sample webhook</button>
    </form>
    <form method="post" action="/admin/integration/exchange">
      <label for="code">Authorization code</label>
      <input id="code" name="code" autocomplete="off">
      <button type="submit">Exchange code</button>
    </form>
  </main>`;
  return page(env, url, dark, true, {
    title: 'Vyral integration · Brand Invite Demo',
    description: 'Connect this demo to the Vyral platform.',
    path: '/admin/integration',
    admin: true,
    body,
    demoCreator,
  });
}

async function saveCredentials(request: Request, store: Store, origin: string): Promise<Response> {
  const form = await request.formData();
  const clientId = String(form.get('clientId') ?? '').trim();
  const clientSecret = String(form.get('clientSecret') ?? '');
  const existing = await store.getCredentials();
  const secret = clientSecret || existing?.clientSecret || '';
  if (!clientId || !secret) return text('Client ID and client secret are required.', 400);
  await store.saveCredentials({ clientId, clientSecret: secret });
  return redirect(`${origin}/admin/integration`);
}

async function startConnect(store: Store, env: InviteEnv, origin: string, adminEmail: string): Promise<Response> {
  const credentials = await store.getCredentials();
  if (!credentials) return redirect('/admin/integration?error=credentials');
  const state = randomToken();
  const expires = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  await store.putOAuthState(state, adminEmail, expires);
  return redirect(authorizeUrl(env.VYRAL_HOST, { clientId: credentials.clientId, redirectUri: origin, state }));
}

async function disconnect(store: Store, env: InviteEnv, fetchImpl: typeof fetch): Promise<Response> {
  const [install, credentials] = await Promise.all([store.getInstall(), store.getCredentials()]);
  if (install?.accessToken && credentials) {
    try {
      await revokeVyralToken(env.VYRAL_HOST, {
        token: install.accessToken,
        clientId: credentials.clientId,
        clientSecret: credentials.clientSecret,
      }, fetchImpl);
    } catch {
      // The local install is still cleared.
    }
  }
  await store.clearInstall();
  return redirect('/admin/integration');
}

async function enableWebhooks(store: Store, env: InviteEnv, fetchImpl: typeof fetch, origin: string): Promise<Response> {
  const install = await store.getInstall();
  if (!install?.active || !install.accessToken) return text('Connect Vyral before enabling webhooks.', 409);
  const webhookUrl = `${origin}/api/vyral/webhooks`;
  try {
    const registered = await registerVyralWebhook(env.VYRAL_HOST, install.accessToken, webhookUrl, fetchImpl);
    await setVyralPartnershipApprovalMode(env.VYRAL_HOST, install.accessToken, 'PLATFORM', fetchImpl);
    await store.saveInstall({
      ...install,
      webhookId: registered.webhookId,
      webhookUrl,
      signingSecret: registered.signingSecret,
      webhookRegisteredAt: new Date().toISOString(),
    });
  } catch (error) {
    return text(error instanceof Error ? error.message : 'Enable webhooks failed.', 502);
  }
  return redirect('/admin/integration');
}

async function disableWebhooks(store: Store, env: InviteEnv, fetchImpl: typeof fetch, origin: string): Promise<Response> {
  const install = await store.getInstall();
  if (!install?.active || !install.accessToken) return text('Connect Vyral before disabling webhooks.', 409);
  try {
    await setVyralPartnershipApprovalMode(env.VYRAL_HOST, install.accessToken, 'DASHBOARD', fetchImpl);
  } catch (error) {
    return text(error instanceof Error ? error.message : 'Disable webhooks failed.', 502);
  }
  return redirect(`${origin}/admin/integration`);
}

async function testToken(store: Store, env: InviteEnv, fetchImpl: typeof fetch, url: URL, dark: boolean): Promise<Response> {
  const install = await store.getInstall();
  if (!install?.accessToken) return text('Connect Vyral before checking the token.', 409);
  try {
    const org = await readVyralOrganization(env.VYRAL_HOST, install.accessToken, fetchImpl);
    return renderIntegration(env, store, url, dark, appOrigin(env, url), `<p>Token check succeeded for ${esc(org.name || org.orgId)}.</p>`, null, fetchImpl);
  } catch (error) {
    return renderIntegration(env, store, url, dark, appOrigin(env, url), `<p class="error">${esc(error instanceof Error ? error.message : 'Token check failed.')}</p>`, null, fetchImpl);
  }
}

async function testWebhook(
  request: Request,
  env: InviteEnv,
  store: Store,
  fetchImpl: typeof fetch,
  origin: string,
  url: URL,
  dark: boolean,
): Promise<Response> {
  const install = await store.getInstall();
  if (!install?.signingSecret) return text('Register the webhook before sending a sample.', 409);
  const form = await request.formData();
  const instagramUsername = String(form.get('instagramUsername') ?? '');
  const creatorEmail = String(form.get('creatorEmail') ?? '').trim();
  const data: Record<string, string | null> = {
    requestId: `test_${randomId()}`,
    instagramUsername,
    status: 'PENDING',
    creatorEmail: creatorEmail || null,
  };
  const raw = JSON.stringify({
    id: randomId(),
    event: 'partnership_request.created',
    createdAt: new Date().toISOString(),
    data,
  });
  const signature = `sha256=${await hmacSha256Hex(install.signingSecret, raw)}`;
  const response = await handleWebhook(new Request(`${origin}/api/vyral/webhooks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Vyral-Signature': signature },
    body: raw,
  }), env, store, fetchImpl);
  const textBody = await response.text();
  return renderIntegration(env, store, url, dark, origin, `<p>Sample webhook HTTP ${response.status}</p><pre>${esc(textBody)}</pre>`, null, fetchImpl);
}

async function manualExchange(
  request: Request,
  env: InviteEnv,
  store: Store,
  fetchImpl: typeof fetch,
  origin: string,
  adminEmail: string,
): Promise<Response> {
  const form = await request.formData();
  const code = String(form.get('code') ?? '').trim();
  const credentials = await store.getCredentials();
  if (!credentials || !code) return text('A saved client and an authorization code are required.', 400);
  const state = randomToken();
  await store.putOAuthState(state, adminEmail, new Date(Date.now() + 10 * 60 * 1000).toISOString());
  const finish = new URL(origin);
  finish.searchParams.set('code', code);
  finish.searchParams.set('state', state);
  return finishOAuth(new Request(finish), env, store, fetchImpl, finish, { email: adminEmail });
}

async function renderLogs(env: InviteEnv, store: Store, url: URL, dark: boolean, demoCreator: { email: string; creatorOrgId: string } | null = null): Promise<Response> {
  const requests = await store.listPartnershipRequests();
  const blocks = requests.map((row) => `<article class="card">
    <h2>${esc(row.receivedAt)} · ${esc(row.eventType)} · ${esc(row.processingState)}</h2>
    <pre>${esc(row.rawPayload)}</pre>
    <p>Decision ${esc(row.decisionMethod)} ${esc(row.decisionPath)} HTTP ${row.decisionHttpStatus ?? '—'}</p>
    <pre>${esc(row.decisionBody)}</pre>
    <pre>${esc(row.decisionResponse)}</pre>
    <p>Sent ${esc(row.decisionSentAt || '—')}</p>
  </article>`).join('') || '<p>No webhook deliveries yet.</p>';
  return page(env, url, dark, true, {
    title: 'Webhook logs · Brand Invite Demo',
    description: 'Webhook payloads and Vyral decision audits.',
    path: '/admin/logs',
    admin: true,
    body: `<main>
      <div class="page-head">
        <h1>Webhook logs</h1>
        <p>Partnership request payloads and Vyral decision audits.</p>
      </div>
      ${blocks}
    </main>`,
    demoCreator,
  });
}

function applyForm(values: Partial<Record<string, string | boolean>>, errors: Record<string, string>): string {
  const field = (name: string, label: string, type = 'text') => `<label for="${name}">${label}</label>
    <input id="${name}" name="${name}" type="${type}" value="${esc(String(values[name] ?? ''))}">
    ${errors[name] ? `<p class="error">${esc(errors[name])}</p>` : ''}`;
  const select = (name: string, label: string, options: readonly string[]) => `<label for="${name}">${label}</label>
    <select id="${name}" name="${name}"><option value="">Choose</option>${options.map((option) => `<option ${values[name] === option ? 'selected' : ''}>${esc(option)}</option>`).join('')}</select>
    ${errors[name] ? `<p class="error">${esc(errors[name])}</p>` : ''}`;
  return `<main>
    <div class="page-head">
      <h1>Apply</h1>
      <p>Use the same email address as your Vyral account.</p>
    </div>
    ${errors.form ? `<p class="banner error">${esc(errors.form)}</p>` : ''}
    <form method="post" action="/apply" class="card">
      <div class="field-row cols-2">
        <div>${field('fullName', 'Full name')}</div>
        <div>${field('email', 'Email', 'email')}</div>
      </div>
      <p>Creators should use the same email address as their Vyral account.</p>
      <div class="field-row cols-2">
        <div>${field('phone', 'Phone', 'tel')}</div>
        <div>${select('country', 'Country', COUNTRIES)}</div>
      </div>
      <div class="field-row cols-2">
        <div>${field('instagramHandle', 'Instagram handle')}</div>
        <div>${field('instagramFollowers', 'Instagram follower count', 'number')}</div>
      </div>
      ${select('contentCategory', 'Content category', CATEGORIES)}
      <div class="field-row cols-2">
        <div>${field('tiktokHandle', 'TikTok handle (optional)')}</div>
        <div>${field('youtubeChannel', 'YouTube channel (optional)')}</div>
      </div>
      ${field('website', 'Website (optional)', 'url')}
      <label><input type="checkbox" name="consent" value="yes" ${values.consent ? 'checked' : ''}> I agree to be contacted about this sample program.</label>
      ${errors.consent ? `<p class="banner error">${esc(errors.consent)}</p>` : ''}
      <div class="actions"><button type="submit">Submit application</button></div>
    </form>
    <p>${esc(DEMO_CLOSING)}</p>
    <script>document.querySelector('form')?.addEventListener('submit', (event) => { const button = event.currentTarget.querySelector('button'); if (button) button.disabled = true; });</script>
  </main>`;
}

function authForm(next: string, error: string): string {
  return `<main>
    <div class="page-head">
      <h1>Team sign-in</h1>
      <p>Public sign-up is closed. An admin is provisioned from server secrets.</p>
    </div>
    ${error ? `<p class="banner error">${esc(error)}</p>` : ''}
    <form method="post" action="/auth" class="card" style="max-width:420px;">
      <input type="hidden" name="next" value="${esc(next)}">
      <label for="email">Email</label><input id="email" name="email" type="email" autocomplete="username">
      <label for="password">Password</label><input id="password" name="password" type="password" autocomplete="current-password">
      <div class="actions"><button type="submit">Sign in</button></div>
    </form>
  </main>`;
}

function emailFallback(message: EmailMessage, detail: string, sent: boolean): string {
  if (sent) return `<p>${esc(detail)}</p>`;
  const mailto = `mailto:${encodeURIComponent(message.to)}?subject=${encodeURIComponent(message.subject)}&body=${encodeURIComponent(message.text)}`;
  return `<p class="error">${esc(detail)}</p>
    <h2>Email preview</h2>
    <p>To ${esc(message.to)}</p>
    <p>Subject ${esc(message.subject)}</p>
    <div style="border:1px solid var(--line);border-radius:12px;overflow:hidden;background:#fff;">${message.html}</div>
    <details><summary>Plain text</summary><pre>${esc(message.text)}</pre></details>
    <p><a class="button" href="${esc(mailto)}">Send Email to User</a></p>`;
}

function page(
  env: InviteEnv,
  url: URL,
  dark: boolean,
  signedIn: boolean,
  input: {
    title: string;
    description: string;
    path: string;
    body: string;
    admin?: boolean;
    notice?: string;
    demoCreator?: { email: string; creatorOrgId: string } | null;
  },
  status = 200,
): Response {
  return htmlResponse(shell({
    ...input,
    origin: appOrigin(env, url),
    dark,
    signedIn,
  }), status);
}

function appOrigin(env: InviteEnv, url: URL): string {
  return (env.APP_ORIGIN?.trim() || url.origin).replace(/\/$/, '');
}

function redirect(location: string, cookies: string[] = []): Response {
  const headers = new Headers({ Location: location, 'Cache-Control': 'no-store' });
  for (const value of cookies) headers.append('Set-Cookie', value);
  return new Response(null, { status: 302, headers });
}

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

function text(message: string, status: number): Response {
  return new Response(message, { status, headers: { 'Cache-Control': 'no-store' } });
}

function cookie(name: string, value: string, url: URL, maxAge: number): string {
  const secure = url.protocol === 'https:' ? '; Secure' : '';
  return `${name}=${value}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get('Cookie') ?? '';
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return rest.join('=');
  }
  return null;
}

function safeReturn(value: string): string {
  if (value.startsWith('/') && !value.startsWith('//')) return value;
  return '/admin';
}

function csvCell(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

export function createMemoryStore(): Store {
  return new MemoryStore();
}
