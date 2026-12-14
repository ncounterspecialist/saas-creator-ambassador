import { esc, htmlResponse, shell } from './invite-html.js';
import type { Store } from './invite-store.js';
import {
  createBrandCreatorOrg,
  getBrandCreatorOrg,
  listBrandCreatorOrgs,
} from './platform-brand-api.js';

export const DEMO_CREATOR_COOKIE = 'brand_demo_creator';

export type DemoCreator = {
  email: string;
  creatorOrgId: string;
};

type DemoEnv = {
  VYRAL_HOST: string;
  APP_ORIGIN?: string;
};

function appOrigin(env: DemoEnv, url: URL): string {
  return (env.APP_ORIGIN?.trim() || url.origin).replace(/\/$/, '');
}

export function parseDemoCreatorCookie(raw: string | null): DemoCreator | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { email?: unknown; creatorOrgId?: unknown };
    const email = typeof parsed.email === 'string' ? parsed.email.trim().toLowerCase() : '';
    const creatorOrgId = typeof parsed.creatorOrgId === 'string' ? parsed.creatorOrgId.trim() : '';
    if (!email.includes('@') || !creatorOrgId) return null;
    return { email, creatorOrgId };
  } catch {
    return null;
  }
}

export function encodeDemoCreatorCookie(demo: DemoCreator): string {
  return JSON.stringify({
    email: demo.email.trim().toLowerCase(),
    creatorOrgId: demo.creatorOrgId.trim(),
  });
}

function notice(html: string, isError = false): string {
  if (!html) return '';
  return `<p class="banner${isError ? ' error' : ''}">${html}</p>`;
}

async function isConnected(store: Store): Promise<boolean> {
  const install = await store.getInstall();
  return Boolean(install?.active && install.accessToken);
}

async function requireAccessToken(store: Store): Promise<string> {
  const install = await store.getInstall();
  if (!install?.active || !install.accessToken) {
    throw new Error('Connect Vyral under Integration before selecting a creator org.');
  }
  return install.accessToken;
}

export async function renderSelectCreator(
  env: DemoEnv,
  store: Store,
  fetchImpl: typeof fetch,
  url: URL,
  dark: boolean,
  values: { email: string },
  banner: string,
  isError: boolean,
  current: DemoCreator | null,
): Promise<Response> {
  const connected = await isConnected(store);
  let listHtml = '';
  let listError = '';
  if (connected) {
    try {
      const token = await requireAccessToken(store);
      const listed = await listBrandCreatorOrgs(env.VYRAL_HOST, token, fetchImpl);
      const rows = listed.creators.map((row) => {
        const selected = current?.creatorOrgId === row.creatorOrgId ? ' selected' : '';
        return `<tr class="${selected.trim()}">
          <td>${esc(row.email)}</td>
          <td><code>${esc(row.creatorOrgId)}</code></td>
          <td>
            <form method="post" action="/admin/select-creator" class="inline">
              <input type="hidden" name="action" value="pick">
              <input type="hidden" name="email" value="${esc(row.email)}">
              <input type="hidden" name="creatorOrgId" value="${esc(row.creatorOrgId)}">
              <button type="submit"${selected ? ' disabled' : ''}>${selected ? 'Selected' : 'Use this org'}</button>
            </form>
          </td>
        </tr>`;
      }).join('') || '<tr><td colspan="3" class="empty">No onboarded creators yet. Create one below.</td></tr>';
      listHtml = `<section class="panel">
        <div class="panel-head"><h2>Onboarded creator orgs</h2><span class="badge">${listed.creators.length}</span></div>
        <div class="table-wrap" style="border:0;border-radius:0;">
          <table><thead><tr><th>Email</th><th>Creator org</th><th></th></tr></thead><tbody>${rows}</tbody></table>
        </div>
      </section>`;
    } catch (error) {
      listError = error instanceof Error ? error.message : 'Failed to list creators.';
    }
  }

  const body = `<main>
    <div class="page-head">
      <h1>Choose a creator org</h1>
      <p>This sample brand demo is scoped to one creator organization. Pick an onboarded org or create one by email — we remember it for this browser.</p>
    </div>
    ${current ? `<p class="banner">Current demo creator: <strong>${esc(current.email)}</strong> · <code>${esc(current.creatorOrgId)}</code></p>` : ''}
    ${notice(banner, isError)}
    ${notice(listError, true)}
    ${!connected ? '<p class="banner error">Connect Vyral under <a href="/admin/integration">Vyral connection</a> first, then return here.</p>' : ''}
    ${listHtml}
    <div class="grid cols-2">
      <form method="post" action="/admin/select-creator" class="card">
        <h3>Create or look up by email</h3>
        <input type="hidden" name="action" value="ensure">
        <label for="demoEmail">Creator email</label>
        <input id="demoEmail" name="email" type="email" value="${esc(values.email || current?.email || '')}" required>
        <div class="actions">
          <button type="submit"${connected ? '' : ' disabled'}>Use this creator org</button>
        </div>
      </form>
      ${current ? `<form method="post" action="/admin/select-creator" class="card">
        <h3>Clear selection</h3>
        <p>Remove the remembered creator org and choose again later.</p>
        <input type="hidden" name="action" value="clear">
        <div class="actions"><button class="secondary" type="submit">Clear</button></div>
      </form>` : '<div class="card"><h3>Why this step?</h3><p>Links, KYC, payouts, and posts in the demo use one creator org — same as Platform brand APIs scoped by email.</p></div>'}
    </div>
  </main>`;

  return htmlResponse(shell({
    title: 'Choose creator org · Brand Invite Demo',
    description: 'Select the creator organization for this brand demo.',
    origin: appOrigin(env, url),
    path: '/admin/select-creator',
    dark,
    signedIn: true,
    admin: true,
    demoCreator: current,
    body,
  }));
}

export async function submitSelectCreator(
  request: Request,
  env: DemoEnv,
  store: Store,
  fetchImpl: typeof fetch,
  url: URL,
  dark: boolean,
  current: DemoCreator | null,
  setCookie: (name: string, value: string, maxAge: number) => string,
  redirectTo: (location: string, cookies?: string[]) => Response,
): Promise<Response> {
  const form = await request.formData();
  const action = String(form.get('action') ?? '');
  const email = String(form.get('email') ?? '').trim().toLowerCase();

  if (action === 'clear') {
    return redirectTo('/admin/select-creator', [setCookie(DEMO_CREATOR_COOKIE, '', 0)]);
  }

  if (action === 'pick') {
    const creatorOrgId = String(form.get('creatorOrgId') ?? '').trim();
    if (!email.includes('@') || !creatorOrgId) {
      return renderSelectCreator(env, store, fetchImpl, url, dark, { email }, 'Pick a valid creator org.', true, current);
    }
    const demo: DemoCreator = { email, creatorOrgId };
    return redirectTo('/admin', [
      setCookie(DEMO_CREATOR_COOKIE, encodeDemoCreatorCookie(demo), 60 * 60 * 24 * 365),
    ]);
  }

  if (action !== 'ensure') {
    return renderSelectCreator(env, store, fetchImpl, url, dark, { email }, 'Unknown action.', true, current);
  }
  if (!email.includes('@')) {
    return renderSelectCreator(env, store, fetchImpl, url, dark, { email }, 'Enter a creator email.', true, current);
  }

  try {
    const token = await requireAccessToken(store);
    let result: { email: string; creatorOrgId: string };
    try {
      result = await getBrandCreatorOrg(env.VYRAL_HOST, token, email, fetchImpl);
    } catch {
      result = await createBrandCreatorOrg(env.VYRAL_HOST, token, email, fetchImpl);
    }
    const demo: DemoCreator = { email: result.email, creatorOrgId: result.creatorOrgId };
    return redirectTo('/admin', [
      setCookie(DEMO_CREATOR_COOKIE, encodeDemoCreatorCookie(demo), 60 * 60 * 24 * 365),
    ]);
  } catch (error) {
    return renderSelectCreator(
      env,
      store,
      fetchImpl,
      url,
      dark,
      { email },
      error instanceof Error ? error.message : 'Could not resolve creator org.',
      true,
      current,
    );
  }
}

/** Admin paths that do not require a remembered demo creator. */
export function adminPathNeedsDemoCreator(pathname: string): boolean {
  if (pathname === '/admin/select-creator') return false;
  if (pathname.startsWith('/admin/integration')) return false;
  if (pathname === '/admin/logs') return false;
  return pathname === '/admin' || pathname.startsWith('/admin/');
}
