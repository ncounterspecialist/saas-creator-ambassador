import { esc, htmlResponse, shell } from './invite-html.js';
import type { DemoCreator } from './invite-demo-creator.js';
import type { Store } from './invite-store.js';
import {
  createBrandCreatorOrg,
  getAmbassadorProgram,
  getAnalyticsCreators,
  getAnalyticsSummary,
  getBrandCreatorOrg,
  getBrandPayouts,
  getCreatorPayouts,
  listBrandCreatorOrgs,
  registerAmbassadorProgram,
} from './platform-brand-api.js';

type BrandAdminEnv = {
  VYRAL_HOST: string;
  APP_ORIGIN?: string;
};

function appOrigin(env: BrandAdminEnv, url: URL): string {
  return (env.APP_ORIGIN?.trim() || url.origin).replace(/\/$/, '');
}

function page(
  env: BrandAdminEnv,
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
    signedIn: true,
    admin: true,
    demoCreator,
  }), status);
}

function demoEmail(url: URL, demoCreator: DemoCreator | null): string {
  return url.searchParams.get('email')?.trim().toLowerCase() || demoCreator?.email || '';
}

/** Asia/Kolkata calendar day as YYYY-MM-DD (Platform analytics/payouts dates). */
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

async function requireAccessToken(store: Store): Promise<string> {
  const install = await store.getInstall();
  if (!install?.active || !install.accessToken) {
    throw new Error('Connect Vyral under Integration before using this page.');
  }
  return install.accessToken;
}

async function isConnected(store: Store): Promise<boolean> {
  const install = await store.getInstall();
  return Boolean(install?.active && install.accessToken);
}

function connectHint(connected: boolean): string {
  if (connected) return '';
  return '<p class="banner error">Connect the Vyral app under <a href="/admin/integration">Vyral connection</a> before using this page.</p>';
}

export async function handleBrandAdmin(
  request: Request,
  env: BrandAdminEnv,
  store: Store,
  fetchImpl: typeof fetch,
  url: URL,
  dark: boolean,
  demoCreator: DemoCreator | null = null,
): Promise<Response | null> {
  if (url.pathname === '/admin/creators' && request.method === 'GET') {
    return renderCreators(env, store, fetchImpl, url, dark, demoCreator, {
      email: demoEmail(url, demoCreator),
    }, '', false);
  }
  if (url.pathname === '/admin/creators' && request.method === 'POST') {
    return submitCreators(request, env, store, fetchImpl, url, dark, demoCreator);
  }
  if (url.pathname === '/admin/analytics' && request.method === 'GET') {
    return renderAnalytics(env, store, fetchImpl, url, dark, demoCreator);
  }
  if (url.pathname === '/admin/payouts' && request.method === 'GET') {
    return renderPayouts(env, store, fetchImpl, url, dark, demoCreator);
  }
  if (url.pathname === '/admin/ambassador-program' && request.method === 'GET') {
    return renderAmbassadorProgram(env, store, fetchImpl, url, dark, demoCreator, {
      name: '',
      status: 'ACTIVE',
      terms: '',
      driveOneTime: true,
      driveSubscription: false,
    }, '', false);
  }
  if (url.pathname === '/admin/ambassador-program' && request.method === 'POST') {
    return submitAmbassadorProgram(request, env, store, fetchImpl, url, dark, demoCreator);
  }
  return null;
}

async function renderCreators(
  env: BrandAdminEnv,
  store: Store,
  fetchImpl: typeof fetch,
  url: URL,
  dark: boolean,
  demoCreator: DemoCreator | null,
  values: { email: string },
  banner: string,
  isError: boolean,
): Promise<Response> {
  const connected = await isConnected(store);
  let listHtml = '';
  let listBanner = '';
  if (connected) {
    try {
      const token = await requireAccessToken(store);
      const listed = await listBrandCreatorOrgs(env.VYRAL_HOST, token, fetchImpl);
      const rows = listed.creators.map((row) => {
        return `<tr>
        <td>${esc(row.email)}</td>
        <td><code>${esc(row.creatorOrgId)}</code></td>
        <td>
          <form method="post" action="/creator/select" class="inline">
            <input type="hidden" name="action" value="pick">
            <input type="hidden" name="email" value="${esc(row.email)}">
            <input type="hidden" name="creatorOrgId" value="${esc(row.creatorOrgId)}">
            <button type="submit">Open creator portal</button>
          </form>
        </td>
      </tr>`;
      }).join('') || '<tr><td colspan="3" class="empty">No brand-scoped creators yet.</td></tr>';
      listHtml = `<section class="panel">
        <div class="panel-head">
          <h2>Onboarded creators</h2>
          <span class="badge">${listed.creators.length}</span>
        </div>
        <div class="table-wrap" style="border:0;border-radius:0;box-shadow:none;">
          <table><thead><tr><th>Email</th><th>Creator org</th><th>Portal</th></tr></thead><tbody>${rows}</tbody></table>
        </div>
      </section>`;
    } catch (error) {
      listBanner = error instanceof Error ? error.message : 'Failed to list creators.';
    }
  }
  const body = `<main>
    <div class="page-head">
      <h1>Creators</h1>
      <p>Brand-scoped creator organizations. Creators manage link, KYC, earnings, and posts in the <a href="/creator">creator portal</a>.</p>
    </div>
    ${notice(banner, isError)}
    ${notice(listBanner, true)}
    ${connectHint(connected)}
    ${listHtml || '<p class="banner error">Connect Vyral to load onboarded creators.</p>'}
    <div class="section">
      <h2>Create or look up</h2>
      <p>Create a brand-scoped creator organization by email. The creator then uses the portal for link and KYC.</p>
    </div>
    <div class="grid cols-2">
      <form method="post" action="/admin/creators" class="card">
        <h3>Create org</h3>
        <input type="hidden" name="action" value="create">
        <label for="createEmail">Creator email</label>
        <input id="createEmail" name="email" type="email" value="${esc(values.email)}" required>
        <div class="actions"><button type="submit"${connected ? '' : ' disabled'}>Create creator org</button></div>
      </form>
      <form method="post" action="/admin/creators" class="card">
        <h3>Look up org</h3>
        <input type="hidden" name="action" value="get">
        <label for="getEmail">Creator email</label>
        <input id="getEmail" name="email" type="email" value="${esc(values.email)}" required>
        <div class="actions"><button class="secondary" type="submit"${connected ? '' : ' disabled'}>Get creator org</button></div>
      </form>
    </div>
  </main>`;
  return page(env, url, dark, demoCreator, {
    title: 'Creator orgs · Brand Invite Demo',
    description: 'Create or look up brand-scoped creator organizations.',
    path: '/admin/creators',
    body,
  });
}

async function submitCreators(
  request: Request,
  env: BrandAdminEnv,
  store: Store,
  fetchImpl: typeof fetch,
  url: URL,
  dark: boolean,
  demoCreator: DemoCreator | null,
): Promise<Response> {
  const form = await request.formData();
  const action = String(form.get('action') ?? '');
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  const values = { email };
  if (!email.includes('@')) {
    return renderCreators(env, store, fetchImpl, url, dark, demoCreator, values, 'Enter a creator email.', true);
  }
  try {
    const token = await requireAccessToken(store);
    if (action === 'create') {
      const result = await createBrandCreatorOrg(env.VYRAL_HOST, token, email, fetchImpl);
      return renderCreators(
        env,
        store,
        fetchImpl,
        url,
        dark,
        demoCreator,
        values,
        `Org for ${esc(result.email)}: <code>${esc(result.creatorOrgId)}</code>${result.created ? ' (created)' : ' (existing)'}`,
        false,
      );
    }
    const result = await getBrandCreatorOrg(env.VYRAL_HOST, token, email, fetchImpl);
    return renderCreators(
      env,
      store,
      fetchImpl,
      url,
      dark,
      demoCreator,
      values,
      `Org for ${esc(result.email)}: <code>${esc(result.creatorOrgId)}</code>`,
      false,
    );
  } catch (error) {
    return renderCreators(env, store, fetchImpl, url, dark, demoCreator, values, error instanceof Error ? error.message : 'Request failed.', true);
  }
}

async function renderAnalytics(
  env: BrandAdminEnv,
  store: Store,
  fetchImpl: typeof fetch,
  url: URL,
  dark: boolean,
  demoCreator: DemoCreator | null,
): Promise<Response> {
  const from = url.searchParams.get('from')?.trim() || kolkataDate(30);
  const to = url.searchParams.get('to')?.trim() || kolkataDate(0);
  const connected = await isConnected(store);
  let banner = '';
  let summaryHtml = '<p>Pick a date range (Asia/Kolkata calendar days) and load analytics.</p>';
  let creatorsHtml = '';
  if (url.searchParams.get('load') === '1') {
    try {
      const token = await requireAccessToken(store);
      const [summary, creators] = await Promise.all([
        getAnalyticsSummary(env.VYRAL_HOST, token, from, to, fetchImpl),
        getAnalyticsCreators(env.VYRAL_HOST, token, from, to, fetchImpl),
      ]);
      summaryHtml = `<div class="grid cols-3">
        <article class="stat"><h2>${summary.orderCount}</h2><p>Orders</p></article>
        <article class="stat"><h2>${esc(money(summary.salesAmount, summary.currency))}</h2><p>Sales</p></article>
        <article class="stat"><h2>${esc(money(summary.commissionAmount, summary.currency))}</h2><p>Commission</p></article>
      </div>`;
      const rows = creators.creators.map((row) => `<tr>
        <td>${esc(row.email ?? row.creatorOrgId)}</td>
        <td>${row.orderCount}</td>
        <td>${esc(money(row.salesAmount, row.currency))}</td>
        <td>${esc(money(row.commissionAmount, row.currency))}</td>
      </tr>`).join('') || '<tr><td colspan="4" class="empty">No creator orders in this range.</td></tr>';
      creatorsHtml = `<section class="panel"><div class="panel-head"><h2>Creators</h2></div><div class="table-wrap" style="border:0;border-radius:0;"><table><thead><tr><th>Creator</th><th>Orders</th><th>Sales</th><th>Commission</th></tr></thead><tbody>${rows}</tbody></table></div></section>`;
    } catch (error) {
      banner = error instanceof Error ? error.message : 'Request failed.';
      summaryHtml = '';
    }
  }
  const body = `<main>
    <div class="page-head">
      <h1>Analytics</h1>
      <p>Brand and creator commission analytics from Vyral (Asia/Kolkata calendar days).</p>
    </div>
    ${notice(banner, true)}
    ${connectHint(connected)}
    <form method="get" action="/admin/analytics" class="card">
      <input type="hidden" name="load" value="1">
      <div class="field-row cols-2">
        <div><label for="from">From</label><input id="from" name="from" type="date" value="${esc(from)}" required></div>
        <div><label for="to">To</label><input id="to" name="to" type="date" value="${esc(to)}" required></div>
      </div>
      <div class="actions"><button type="submit"${connected ? '' : ' disabled'}>Load analytics</button></div>
    </form>
    ${summaryHtml}
    ${creatorsHtml}
  </main>`;
  return page(env, url, dark, demoCreator, {
    title: 'Analytics · Brand Invite Demo',
    description: 'Brand and creator commission analytics from Vyral.',
    path: '/admin/analytics',
    body,
  });
}

async function renderPayouts(
  env: BrandAdminEnv,
  store: Store,
  fetchImpl: typeof fetch,
  url: URL,
  dark: boolean,
  demoCreator: DemoCreator | null,
): Promise<Response> {
  const from = url.searchParams.get('from')?.trim() || kolkataDate(30);
  const to = url.searchParams.get('to')?.trim() || kolkataDate(0);
  const email = url.searchParams.get('email')?.trim().toLowerCase() || '';
  const emailField = email || demoCreator?.email || '';
  const connected = await isConnected(store);
  let banner = '';
  let tableHtml = '<p>Pick a date range (Asia/Kolkata). Leave email blank for brand-wide payouts.</p>';
  if (url.searchParams.get('load') === '1') {
    try {
      const token = await requireAccessToken(store);
      if (email) {
        const result = await getCreatorPayouts(env.VYRAL_HOST, token, email, from, to, fetchImpl);
        const rows = result.payouts.map((row) => `<tr>
          <td>${esc(row.orderId)}</td>
          <td>${esc(row.affiliateCode)}</td>
          <td>${esc(money(row.saleAmount, row.currency))}</td>
          <td>${esc(money(row.commissionAmount, row.currency))}</td>
          <td>${esc(new Date(row.processingTimestamp * 1000).toISOString())}</td>
        </tr>`).join('') || '<tr><td colspan="5">No payouts for this creator in range.</td></tr>';
        tableHtml = `<h2>Creator ${esc(result.email)}</h2><div class="table-wrap"><table><thead><tr><th>Order</th><th>Code</th><th>Sales</th><th>Commission</th><th>When</th></tr></thead><tbody>${rows}</tbody></table></div>`;
      } else {
        const result = await getBrandPayouts(env.VYRAL_HOST, token, from, to, fetchImpl);
        const rows = result.payouts.map((row) => `<tr>
          <td>${esc(row.orderId)}</td>
          <td>${esc(money(row.saleAmount, row.currency))}</td>
          <td>${esc(money(row.commissionAmount, row.currency))}</td>
          <td>${esc(new Date(row.processingTimestamp * 1000).toISOString())}</td>
        </tr>`).join('') || '<tr><td colspan="4">No brand payouts in this range.</td></tr>';
        tableHtml = `<h2>Brand payouts</h2><div class="table-wrap"><table><thead><tr><th>Order</th><th>Sales</th><th>Commission</th><th>When</th></tr></thead><tbody>${rows}</tbody></table></div>`;
      }
    } catch (error) {
      banner = error instanceof Error ? error.message : 'Request failed.';
      tableHtml = '';
    }
  }
  const body = `<main>
    <div class="page-head">
      <h1>Payouts</h1>
      <p>Brand-wide or per-creator payout rows from Vyral (Asia/Kolkata dates).</p>
    </div>
    ${notice(banner, true)}
    ${connectHint(connected)}
    <form method="get" action="/admin/payouts" class="card">
      <input type="hidden" name="load" value="1">
      <div class="field-row cols-2">
        <div><label for="from">From</label><input id="from" name="from" type="date" value="${esc(from)}" required></div>
        <div><label for="to">To</label><input id="to" name="to" type="date" value="${esc(to)}" required></div>
      </div>
      <label for="email">Creator email (optional)</label>
      <input id="email" name="email" type="email" value="${esc(emailField)}" placeholder="Leave blank for brand-wide payouts">
      <div class="actions"><button type="submit"${connected ? '' : ' disabled'}>Load payouts</button></div>
    </form>
    ${tableHtml}
  </main>`;
  return page(env, url, dark, demoCreator, {
    title: 'Payouts · Brand Invite Demo',
    description: 'Brand and creator payout rows from Vyral.',
    path: '/admin/payouts',
    body,
  });
}

type AmbassadorProgramForm = {
  name: string;
  status: 'ACTIVE' | 'PAUSED';
  terms: string;
  driveOneTime: boolean;
  driveSubscription: boolean;
};

async function renderAmbassadorProgram(
  env: BrandAdminEnv,
  store: Store,
  fetchImpl: typeof fetch,
  url: URL,
  dark: boolean,
  demoCreator: DemoCreator | null,
  values: AmbassadorProgramForm,
  banner: string,
  isError: boolean,
): Promise<Response> {
  const connected = await isConnected(store);
  let currentHtml = '';
  if (connected) {
    try {
      const token = await requireAccessToken(store);
      const program = await getAmbassadorProgram(env.VYRAL_HOST, token, fetchImpl);
      currentHtml = `<div class="card">
        <h2>Current program</h2>
        <p><strong>${esc(program.name)}</strong> · ${esc(program.status)}</p>
        <p>Id <code>${esc(program.programId)}</code></p>
        <p>Drives: ${esc(program.drives.join(', '))}</p>
        <p>${esc(program.terms)}</p>
      </div>`;
      if (!values.name) {
        values = {
          name: program.name,
          status: program.status,
          terms: program.terms,
          driveOneTime: program.drives.includes('ONE_TIME_ORDER'),
          driveSubscription: program.drives.includes('SUBSCRIPTION'),
        };
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not load program.';
      if (!banner) {
        banner = message.includes('404') || /not found/i.test(message)
          ? 'No ambassador program registered yet.'
          : message;
        isError = !(message.includes('404') || /not found/i.test(message));
      }
    }
  }
  const body = `<main>
    <div class="page-head">
      <h1>Ambassador program</h1>
      <p>Required for closed-day / inflight payout settlement. Register once per brand org.</p>
    </div>
    ${notice(banner, isError)}
    ${connectHint(connected)}
    ${currentHtml}
    <form method="post" action="/admin/ambassador-program" class="card">
      <h3>Register / update</h3>
      <label for="name">Name</label>
      <input id="name" name="name" value="${esc(values.name)}" required>
      <label for="status">Status</label>
      <select id="status" name="status">
        <option value="ACTIVE"${values.status === 'ACTIVE' ? ' selected' : ''}>ACTIVE</option>
        <option value="PAUSED"${values.status === 'PAUSED' ? ' selected' : ''}>PAUSED</option>
      </select>
      <label for="terms">Terms</label>
      <textarea id="terms" name="terms" rows="4" required>${esc(values.terms)}</textarea>
      <p>
        <label><input type="checkbox" name="driveOneTime" value="1"${values.driveOneTime ? ' checked' : ''}> ONE_TIME_ORDER</label>
        <label><input type="checkbox" name="driveSubscription" value="1"${values.driveSubscription ? ' checked' : ''}> SUBSCRIPTION</label>
      </p>
      <p><button type="submit"${connected ? '' : ' disabled'}>Save program</button></p>
    </form>
  </main>`;
  return page(env, url, dark, demoCreator, {
    title: 'Ambassador program · Brand Invite Demo',
    description: 'Register the brand ambassador program on Vyral.',
    path: '/admin/ambassador-program',
    body,
  });
}

async function submitAmbassadorProgram(
  request: Request,
  env: BrandAdminEnv,
  store: Store,
  fetchImpl: typeof fetch,
  url: URL,
  dark: boolean,
  demoCreator: DemoCreator | null,
): Promise<Response> {
  const form = await request.formData();
  const values: AmbassadorProgramForm = {
    name: String(form.get('name') ?? '').trim(),
    status: String(form.get('status') ?? '').trim() === 'PAUSED' ? 'PAUSED' : 'ACTIVE',
    terms: String(form.get('terms') ?? '').trim(),
    driveOneTime: form.get('driveOneTime') === '1',
    driveSubscription: form.get('driveSubscription') === '1',
  };
  const drives: Array<'SUBSCRIPTION' | 'ONE_TIME_ORDER'> = [];
  if (values.driveOneTime) drives.push('ONE_TIME_ORDER');
  if (values.driveSubscription) drives.push('SUBSCRIPTION');
  if (!values.name || !values.terms || drives.length === 0) {
    return renderAmbassadorProgram(
      env,
      store,
      fetchImpl,
      url,
      dark,
      demoCreator,
      values,
      'Name, terms, and at least one drive are required.',
      true,
    );
  }
  try {
    const token = await requireAccessToken(store);
    const program = await registerAmbassadorProgram(env.VYRAL_HOST, token, {
      name: values.name,
      status: values.status,
      terms: values.terms,
      drives,
    }, fetchImpl);
    return renderAmbassadorProgram(
      env,
      store,
      fetchImpl,
      url,
      dark,
      demoCreator,
      {
        name: program.name,
        status: program.status,
        terms: program.terms,
        driveOneTime: program.drives.includes('ONE_TIME_ORDER'),
        driveSubscription: program.drives.includes('SUBSCRIPTION'),
      },
      `Saved program ${program.programId}.`,
      false,
    );
  } catch (error) {
    return renderAmbassadorProgram(
      env,
      store,
      fetchImpl,
      url,
      dark,
      demoCreator,
      values,
      error instanceof Error ? error.message : 'Request failed.',
      true,
    );
  }
}
