import {
  DEMO_CREATOR_COOKIE,
  encodeDemoCreatorCookie,
  parseDemoCreatorCookie,
  type DemoCreator,
} from './invite-demo-creator.js';
import { esc, htmlResponse, shell } from './invite-html.js';
import type { Store } from './invite-store.js';
import {
  createAffiliateLink,
  createBrandCreatorOrg,
  getAffiliateLink,
  getBrandCreatorOrg,
  getCreatorAnalytics,
  getCreatorKyc,
  getCreatorPayouts,
  listBrandCreatorOrgs,
  listBrandSocialMediaPosts,
  registerCreatorKyc,
  type AffiliateLinkResult,
} from './platform-brand-api.js';

type CreatorEnv = {
  VYRAL_HOST: string;
  APP_ORIGIN?: string;
};

function appOrigin(env: CreatorEnv, url: URL): string {
  return (env.APP_ORIGIN?.trim() || url.origin).replace(/\/$/, '');
}

function kolkataDate(daysAgo = 0): string {
  const now = new Date();
  const shifted = new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(shifted);
}

function money(amount: number, currency: string | null): string {
  if (!currency) return String(amount);
  return `${amount} ${currency}`;
}

function notice(html: string, isError = false): string {
  if (!html) return '';
  return `<p class="banner${isError ? ' error' : ''}">${html}</p>`;
}

function emptyStatsHtml(hint = 'No clicks or orders in the last 30 days yet. Create your link, then share it.'): string {
  return `<div class="grid cols-3">
    <article class="stat"><h2>0</h2><p>Clicks (30d)</p></article>
    <article class="stat"><h2>0</h2><p>Orders (30d)</p></article>
    <article class="stat"><h2>0</h2><p>Commission (30d)</p></article>
  </div>
  <p>${esc(hint)}</p>`;
}

function page(
  env: CreatorEnv,
  url: URL,
  dark: boolean,
  demoCreator: DemoCreator | null,
  input: { title: string; description: string; path: string; body: string },
  status = 200,
): Response {
  return htmlResponse(shell({
    ...input,
    origin: appOrigin(env, url),
    dark,
    signedIn: false,
    creatorPortal: true,
    admin: true,
    demoCreator,
  }), status);
}

async function requireAccessToken(store: Store): Promise<string> {
  const install = await store.getInstall();
  if (!install?.active || !install.accessToken) {
    throw new Error('The brand has not connected Vyral yet. Ask the brand team to connect under Team sign-in → Vyral connection.');
  }
  return install.accessToken;
}

function readDemoCreator(request: Request): DemoCreator | null {
  const header = request.headers.get('Cookie') ?? '';
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key !== DEMO_CREATOR_COOKIE) continue;
    const raw = rest.join('=');
    try {
      return parseDemoCreatorCookie(decodeURIComponent(raw));
    } catch {
      return parseDemoCreatorCookie(raw);
    }
  }
  return null;
}

function cookie(name: string, value: string, url: URL, maxAge: number): string {
  const secure = url.protocol === 'https:' ? '; Secure' : '';
  return `${name}=${value}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

function redirect(location: string, cookies: string[] = []): Response {
  const headers = new Headers({ Location: location, 'Cache-Control': 'no-store' });
  for (const value of cookies) headers.append('Set-Cookie', value);
  return new Response(null, { status: 302, headers });
}

/**
 * Creator-facing demo routes (no creator login). Remembered creator org cookie scopes the demo.
 */
export async function handleCreatorPortal(
  request: Request,
  env: CreatorEnv,
  store: Store | null,
  fetchImpl: typeof fetch,
  url: URL,
  dark: boolean,
): Promise<Response | null> {
  if (!url.pathname.startsWith('/creator')) {
    return null;
  }

  if (!store) {
    return page(env, url, dark, null, {
      title: 'Creator portal',
      description: 'Database required.',
      path: url.pathname,
      body: '<main><h1>Database required</h1><p>The brand app database is not configured.</p></main>',
    }, 503);
  }

  const demoCreator = readDemoCreator(request);

  if (url.pathname === '/creator/select' && request.method === 'GET') {
    return renderSelect(env, store, fetchImpl, url, dark, demoCreator, {
      email: url.searchParams.get('email')?.trim().toLowerCase() || demoCreator?.email || '',
    }, '', false);
  }
  if (url.pathname === '/creator/select' && request.method === 'POST') {
    return submitSelect(request, env, store, fetchImpl, url, dark, demoCreator);
  }

  if (!demoCreator) {
    return redirect(`/creator/select?next=${encodeURIComponent(url.pathname + url.search)}`);
  }

  if (url.pathname === '/creator' && request.method === 'GET') {
    return renderHome(env, store, fetchImpl, url, dark, demoCreator);
  }
  if (url.pathname === '/creator/link' && request.method === 'GET') {
    return renderLink(env, store, fetchImpl, url, dark, demoCreator);
  }
  if (url.pathname === '/creator/link' && request.method === 'POST') {
    return submitLink(request, env, store, fetchImpl, url, dark, demoCreator);
  }
  if (url.pathname === '/creator/kyc' && request.method === 'GET') {
    return renderKyc(env, store, fetchImpl, url, dark, demoCreator, '', false);
  }
  if (url.pathname === '/creator/kyc' && request.method === 'POST') {
    return submitKyc(request, env, store, fetchImpl, url, dark, demoCreator);
  }
  if (url.pathname === '/creator/earnings' && request.method === 'GET') {
    return renderEarnings(env, store, fetchImpl, url, dark, demoCreator);
  }
  if (url.pathname === '/creator/payouts' && request.method === 'GET') {
    return renderPayouts(env, store, fetchImpl, url, dark, demoCreator);
  }
  if (url.pathname === '/creator/posts' && request.method === 'GET') {
    return renderPosts(env, store, fetchImpl, url, dark, demoCreator);
  }

  return page(env, url, dark, demoCreator, {
    title: 'Not found',
    description: 'Creator page not found.',
    path: url.pathname,
    body: '<main><h1>Not found</h1><p><a href="/creator">Back to creator home</a></p></main>',
  }, 404);
}

async function renderSelect(
  env: CreatorEnv,
  store: Store,
  fetchImpl: typeof fetch,
  url: URL,
  dark: boolean,
  current: DemoCreator | null,
  values: { email: string },
  banner: string,
  isError: boolean,
): Promise<Response> {
  let listHtml = '';
  try {
    const token = await requireAccessToken(store);
    const listed = await listBrandCreatorOrgs(env.VYRAL_HOST, token, fetchImpl);
    const rows = listed.creators.map((row) => `<tr>
      <td>${esc(row.email)}</td>
      <td><code>${esc(row.creatorOrgId)}</code></td>
      <td>
        <form method="post" action="/creator/select" class="inline">
          <input type="hidden" name="action" value="pick">
          <input type="hidden" name="email" value="${esc(row.email)}">
          <input type="hidden" name="creatorOrgId" value="${esc(row.creatorOrgId)}">
          <button type="submit">Continue as this creator</button>
        </form>
      </td>
    </tr>`).join('') || '<tr><td colspan="3" class="empty">No onboarded creators yet — enter your email below.</td></tr>';
    listHtml = `<section class="panel">
      <div class="panel-head"><h2>Onboarded creators</h2></div>
      <div class="table-wrap" style="border:0;border-radius:0;"><table><thead><tr><th>Email</th><th>Creator org</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
    </section>`;
  } catch (error) {
    listHtml = notice(esc(error instanceof Error ? error.message : 'Could not list creators.'), true);
  }

  const body = `<main>
    <div class="page-head">
      <h1>Creator portal</h1>
      <p>Choose your creator organization to open the demo — link, KYC, earnings, and payouts. We remember it in this browser.</p>
    </div>
    ${notice(banner, isError)}
    ${current ? `<p class="banner">Current: <strong>${esc(current.email)}</strong> · <code>${esc(current.creatorOrgId)}</code></p>` : ''}
    ${listHtml}
    <form method="post" action="/creator/select" class="card" style="max-width:480px;">
      <h3>Continue with email</h3>
      <input type="hidden" name="action" value="ensure">
      <label for="email">Creator email</label>
      <input id="email" name="email" type="email" value="${esc(values.email)}" required>
      <div class="actions"><button type="submit">Open creator demo</button></div>
    </form>
  </main>`;
  return page(env, url, dark, current, {
    title: 'Choose creator org · Creator portal',
    description: 'Select your creator organization for the brand demo.',
    path: '/creator/select',
    body,
  });
}

async function submitSelect(
  request: Request,
  env: CreatorEnv,
  store: Store,
  fetchImpl: typeof fetch,
  url: URL,
  dark: boolean,
  current: DemoCreator | null,
): Promise<Response> {
  const form = await request.formData();
  const action = String(form.get('action') ?? '');
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  const next = String(form.get('next') ?? url.searchParams.get('next') ?? '/creator').trim() || '/creator';

  if (action === 'pick') {
    const creatorOrgId = String(form.get('creatorOrgId') ?? '').trim();
    if (!email.includes('@') || !creatorOrgId) {
      return renderSelect(env, store, fetchImpl, url, dark, current, { email }, 'Pick a valid creator org.', true);
    }
    const demo = { email, creatorOrgId };
    return redirect(next.startsWith('/creator') ? next : '/creator', [
      cookie(DEMO_CREATOR_COOKIE, encodeURIComponent(encodeDemoCreatorCookie(demo)), url, 60 * 60 * 24 * 365),
    ]);
  }

  if (!email.includes('@')) {
    return renderSelect(env, store, fetchImpl, url, dark, current, { email }, 'Enter your email.', true);
  }
  try {
    const token = await requireAccessToken(store);
    let result: { email: string; creatorOrgId: string };
    try {
      result = await getBrandCreatorOrg(env.VYRAL_HOST, token, email, fetchImpl);
    } catch {
      result = await createBrandCreatorOrg(env.VYRAL_HOST, token, email, fetchImpl);
    }
    const demo = { email: result.email, creatorOrgId: result.creatorOrgId };
    return redirect(next.startsWith('/creator') ? next : '/creator', [
      cookie(DEMO_CREATOR_COOKIE, encodeURIComponent(encodeDemoCreatorCookie(demo)), url, 60 * 60 * 24 * 365),
    ]);
  } catch (error) {
    return renderSelect(
      env,
      store,
      fetchImpl,
      url,
      dark,
      current,
      { email },
      esc(error instanceof Error ? error.message : 'Could not open creator org.'),
      true,
    );
  }
}

async function renderHome(
  env: CreatorEnv,
  store: Store,
  fetchImpl: typeof fetch,
  url: URL,
  dark: boolean,
  demo: DemoCreator,
): Promise<Response> {
  const from = kolkataDate(30);
  const to = kolkataDate(0);
  let statsHtml = emptyStatsHtml();
  let banner = '';
  try {
    const token = await requireAccessToken(store);
    const stats = await getCreatorAnalytics(env.VYRAL_HOST, token, demo.email, from, to, fetchImpl);
    statsHtml = `<div class="grid cols-3">
      <article class="stat"><h2>${esc(String(stats.clickCount))}</h2><p>Clicks (30d)</p></article>
      <article class="stat"><h2>${esc(String(stats.orderCount))}</h2><p>Orders (30d)</p></article>
      <article class="stat"><h2>${esc(money(stats.commissionAmount, stats.currency))}</h2><p>Commission (30d)</p></article>
    </div>
    <p>Sales ${esc(money(stats.salesAmount, stats.currency))}. Affiliate code ${stats.affiliateCode ? `<code>${esc(stats.affiliateCode)}</code>` : 'not created yet — open My link'}.</p>`;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not load stats.';
    // Soft-fail when Platform analytics is missing or the creator has no activity yet.
    if (/HTTP 404|not found/i.test(message)) {
      statsHtml = emptyStatsHtml('No activity in the last 30 days yet — create your link and share it.');
    } else {
      banner = esc(message);
    }
  }
  const body = `<main>
    <div class="page-head">
      <h1>Creator home</h1>
      <p>Demo creator <strong>${esc(demo.email)}</strong>.</p>
    </div>
    ${notice(banner, true)}
    ${statsHtml}
    <div class="chip-row" style="margin-top:1rem;">
      <a class="chip" href="/creator/link">My affiliate link</a>
      <a class="chip" href="/creator/kyc">KYC / bank</a>
      <a class="chip" href="/creator/earnings">Earnings</a>
      <a class="chip" href="/creator/payouts">Payouts</a>
    </div>
  </main>`;
  return page(env, url, dark, demo, {
    title: 'Creator home · Brand Invite Demo',
    description: 'Creator dashboard for link, KYC, and earnings.',
    path: '/creator',
    body,
  });
}

async function renderLink(
  env: CreatorEnv,
  store: Store,
  fetchImpl: typeof fetch,
  url: URL,
  dark: boolean,
  demo: DemoCreator,
): Promise<Response> {
  let banner = '';
  let content = '';
  try {
    const token = await requireAccessToken(store);
    const link = await getAffiliateLink(env.VYRAL_HOST, token, demo.email, fetchImpl);
    const shareUrl = (link.shortLink || link.affiliateLink || '').trim();
    if (!shareUrl) {
      throw new Error('Affiliate short link was not returned by Vyral.');
    }
    content = `<div class="card">
      <p>Your affiliate link</p>
      <h2 style="word-break:break-all;font-size:1.05rem;"><a href="${esc(shareUrl)}" rel="noopener noreferrer" target="_blank">${esc(shareUrl)}</a></h2>
      <p>Share this short link. Code <code>${esc(link.affiliateCode)}</code>${link.affiliateLink ? ` · OneLink <a href="${esc(link.affiliateLink)}" rel="noopener noreferrer" target="_blank">open tracker</a>` : ''}.</p>
    </div>`;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Link not available yet.';
    if (!/HTTP 404|not found/i.test(message)) {
      banner = esc(message);
    }
    content = `<form method="post" action="/creator/link" class="card">
      <p>No affiliate link yet. Create one for <strong>${esc(demo.email)}</strong>.</p>
      <div class="actions"><button type="submit">Create my affiliate link</button></div>
    </form>`;
  }
  const body = `<main>
    <div class="page-head">
      <h1>My affiliate link</h1>
      <p>Creator-facing link for this brand program.</p>
    </div>
    ${notice(banner, true)}
    ${content}
  </main>`;
  return page(env, url, dark, demo, {
    title: 'My link · Creator portal',
    description: 'Your brand affiliate link.',
    path: '/creator/link',
    body,
  });
}

async function submitLink(
  _request: Request,
  env: CreatorEnv,
  store: Store,
  fetchImpl: typeof fetch,
  url: URL,
  dark: boolean,
  demo: DemoCreator,
): Promise<Response> {
  try {
    const token = await requireAccessToken(store);
    await createAffiliateLink(env.VYRAL_HOST, token, demo.email, fetchImpl);
    return renderLink(env, store, fetchImpl, url, dark, demo);
  } catch (error) {
    return page(env, url, dark, demo, {
      title: 'My link · Creator portal',
      description: 'Your brand affiliate link.',
      path: '/creator/link',
      body: `<main><h1>My affiliate link</h1>${notice(esc(error instanceof Error ? error.message : 'Could not create link.'), true)}<p><a href="/creator/link">Back</a></p></main>`,
    });
  }
}

async function renderKyc(
  env: CreatorEnv,
  store: Store,
  fetchImpl: typeof fetch,
  url: URL,
  dark: boolean,
  demo: DemoCreator,
  banner: string,
  isError: boolean,
): Promise<Response> {
  let statusHtml = '';
  try {
    const token = await requireAccessToken(store);
    const status = await getCreatorKyc(env.VYRAL_HOST, token, demo.email, fetchImpl);
    statusHtml = `<p class="banner">Bank ${status.hasBankDetails ? `••••${esc(status.bankAccountLast4 ?? '')}` : 'not saved'} · Beneficiary ${esc(status.beneficiaryStatus ?? 'none')}</p>`;
  } catch (error) {
    if (!banner) {
      banner = esc(error instanceof Error ? error.message : 'Could not load KYC status.');
      isError = true;
    }
  }
  const body = `<main>
    <div class="page-head">
      <h1>KYC / payout bank</h1>
      <p>Register your bank details for commission payouts. This is a creator-facing step.</p>
    </div>
    ${notice(banner, isError)}
    ${statusHtml}
    <form method="post" action="/creator/kyc" class="card" style="max-width:520px;">
      <label for="bankName">Bank name</label>
      <input id="bankName" name="bankName" required>
      <label for="accountHolderName">Account holder</label>
      <input id="accountHolderName" name="accountHolderName" required>
      <label for="accountNumber">Account number</label>
      <input id="accountNumber" name="accountNumber" required>
      <label for="ifscCode">IFSC</label>
      <input id="ifscCode" name="ifscCode" required>
      <label for="accountType">Account type</label>
      <select id="accountType" name="accountType">
        <option value="SAVINGS">Savings</option>
        <option value="CURRENT">Current</option>
      </select>
      <div class="actions"><button type="submit">Save bank details</button></div>
    </form>
  </main>`;
  return page(env, url, dark, demo, {
    title: 'KYC · Creator portal',
    description: 'Register bank details for payouts.',
    path: '/creator/kyc',
    body,
  });
}

async function submitKyc(
  request: Request,
  env: CreatorEnv,
  store: Store,
  fetchImpl: typeof fetch,
  url: URL,
  dark: boolean,
  demo: DemoCreator,
): Promise<Response> {
  const form = await request.formData();
  const accountTypeRaw = String(form.get('accountType') ?? 'SAVINGS').trim();
  if (accountTypeRaw !== 'CURRENT' && accountTypeRaw !== 'SAVINGS') {
    return renderKyc(env, store, fetchImpl, url, dark, demo, 'Account type must be Savings or Current.', true);
  }
  try {
    const token = await requireAccessToken(store);
    const status = await registerCreatorKyc(env.VYRAL_HOST, token, {
      email: demo.email,
      bankName: String(form.get('bankName') ?? '').trim(),
      accountNumber: String(form.get('accountNumber') ?? '').trim(),
      ifscCode: String(form.get('ifscCode') ?? '').trim(),
      accountHolderName: String(form.get('accountHolderName') ?? '').trim(),
      accountType: accountTypeRaw,
    }, fetchImpl);
    return renderKyc(
      env,
      store,
      fetchImpl,
      url,
      dark,
      demo,
      `Saved · ${esc(status.bankAccountLast4 ?? '')} · beneficiary ${esc(status.beneficiaryStatus ?? 'none')}`,
      false,
    );
  } catch (error) {
    return renderKyc(env, store, fetchImpl, url, dark, demo, esc(error instanceof Error ? error.message : 'KYC failed.'), true);
  }
}

async function renderEarnings(
  env: CreatorEnv,
  store: Store,
  fetchImpl: typeof fetch,
  url: URL,
  dark: boolean,
  demo: DemoCreator,
): Promise<Response> {
  const from = url.searchParams.get('from')?.trim() || kolkataDate(30);
  const to = url.searchParams.get('to')?.trim() || kolkataDate(0);
  let banner = '';
  let statsHtml = '';
  try {
    const token = await requireAccessToken(store);
    const stats = await getCreatorAnalytics(env.VYRAL_HOST, token, demo.email, from, to, fetchImpl);
    statsHtml = `<div class="grid cols-2">
      <article class="stat"><h2>${esc(String(stats.clickCount))}</h2><p>Clicks</p></article>
      <article class="stat"><h2>${esc(String(stats.orderCount))}</h2><p>Orders</p></article>
      <article class="stat"><h2>${esc(money(stats.salesAmount, stats.currency))}</h2><p>Sales</p></article>
      <article class="stat"><h2>${esc(money(stats.commissionAmount, stats.currency))}</h2><p>Commission</p></article>
    </div>`;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not load earnings.';
    if (/HTTP 404|not found/i.test(message)) {
      statsHtml = `<div class="grid cols-2">
        <article class="stat"><h2>0</h2><p>Clicks</p></article>
        <article class="stat"><h2>0</h2><p>Orders</p></article>
        <article class="stat"><h2>0</h2><p>Sales</p></article>
        <article class="stat"><h2>0</h2><p>Commission</p></article>
      </div>
      <p>No earnings in this range yet.</p>`;
    } else {
      banner = esc(message);
    }
  }
  const body = `<main>
    <div class="page-head"><h1>Earnings</h1><p>Your clicks, sales, and commission for this brand.</p></div>
    ${notice(banner, true)}
    <form method="get" action="/creator/earnings" class="card">
      <div class="field-row cols-2">
        <div><label for="from">From</label><input id="from" name="from" type="date" value="${esc(from)}" required></div>
        <div><label for="to">To</label><input id="to" name="to" type="date" value="${esc(to)}" required></div>
      </div>
      <div class="actions"><button type="submit">Load</button></div>
    </form>
    ${statsHtml}
  </main>`;
  return page(env, url, dark, demo, {
    title: 'Earnings · Creator portal',
    description: 'Creator earnings for the brand program.',
    path: '/creator/earnings',
    body,
  });
}

async function renderPayouts(
  env: CreatorEnv,
  store: Store,
  fetchImpl: typeof fetch,
  url: URL,
  dark: boolean,
  demo: DemoCreator,
): Promise<Response> {
  const from = url.searchParams.get('from')?.trim() || kolkataDate(30);
  const to = url.searchParams.get('to')?.trim() || kolkataDate(0);
  let banner = '';
  let tableHtml = '';
  try {
    const token = await requireAccessToken(store);
    const result = await getCreatorPayouts(env.VYRAL_HOST, token, demo.email, from, to, fetchImpl);
    const rows = result.payouts.map((row) => `<tr>
      <td>${esc(row.orderId)}</td>
      <td>${esc(row.affiliateCode)}</td>
      <td>${esc(money(row.saleAmount, row.currency))}</td>
      <td>${esc(money(row.commissionAmount, row.currency))}</td>
      <td>${esc(new Date(row.processingTimestamp * 1000).toISOString())}</td>
    </tr>`).join('') || '<tr><td colspan="5" class="empty">No payouts in this range.</td></tr>';
    tableHtml = `<div class="table-wrap"><table><thead><tr><th>Order</th><th>Code</th><th>Sales</th><th>Commission</th><th>When</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not load payouts.';
    if (/HTTP 404|not found/i.test(message)) {
      tableHtml = '<p>No payouts in this range yet.</p>';
    } else {
      banner = esc(message);
    }
  }
  const body = `<main>
    <div class="page-head"><h1>My payouts</h1><p>Commission rows for your creator org.</p></div>
    ${notice(banner, true)}
    <form method="get" action="/creator/payouts" class="card">
      <div class="field-row cols-2">
        <div><label for="from">From</label><input id="from" name="from" type="date" value="${esc(from)}" required></div>
        <div><label for="to">To</label><input id="to" name="to" type="date" value="${esc(to)}" required></div>
      </div>
      <div class="actions"><button type="submit">Load</button></div>
    </form>
    ${tableHtml}
  </main>`;
  return page(env, url, dark, demo, {
    title: 'Payouts · Creator portal',
    description: 'Creator payout rows.',
    path: '/creator/payouts',
    body,
  });
}

async function renderPosts(
  env: CreatorEnv,
  store: Store,
  fetchImpl: typeof fetch,
  url: URL,
  dark: boolean,
  demo: DemoCreator,
): Promise<Response> {
  let banner = '';
  let tableHtml = '';
  try {
    const token = await requireAccessToken(store);
    const listed = await listBrandSocialMediaPosts(env.VYRAL_HOST, token, fetchImpl);
    const mine = listed.posts.filter((row) => row.email.toLowerCase() === demo.email || row.creatorOrgId === demo.creatorOrgId);
    const rows = mine.map((row) => `<tr>
      <td><a href="${esc(row.postUrl)}" rel="noopener noreferrer" target="_blank">${esc(row.mediaId)}</a></td>
      <td><code>${esc(row.affiliateCode)}</code></td>
      <td>${esc(new Date(row.storyPostedAt * 1000).toISOString())}</td>
    </tr>`).join('') || '<tr><td colspan="3" class="empty">No posts registered yet.</td></tr>';
    tableHtml = `<div class="table-wrap"><table><thead><tr><th>Media</th><th>Code</th><th>Posted</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not load posts.';
    if (/HTTP 404|not found/i.test(message)) {
      tableHtml = '<p>No posts registered yet.</p>';
    } else {
      banner = esc(message);
    }
  }
  const body = `<main>
    <div class="page-head"><h1>My posts</h1><p>Story/reel registrations tied to your affiliate link.</p></div>
    ${notice(banner, true)}
    ${tableHtml}
  </main>`;
  return page(env, url, dark, demo, {
    title: 'Posts · Creator portal',
    description: 'Creator social media posts for this brand.',
    path: '/creator/posts',
    body,
  });
}
