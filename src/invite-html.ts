export const COUNTRIES = [
  'Nigeria', 'Ghana', 'Kenya', 'Tanzania', 'Uganda', 'Cameroon', 'Ivory Coast', 'Senegal', 'South Africa', 'Zambia', 'Other',
] as const;

export const CATEGORIES = [
  'Beauty & Hair', 'Fashion & Style', 'Lifestyle', 'Comedy & Entertainment', 'Dance & Music', 'Student / Campus', 'Other',
] as const;

export const DEMO_NOTICE = 'Demo invite page — for inspiration only';
export const DEMO_CLOSING = 'This is just a sample version to show case integration of Brand Invite page with Vyral Brand App.';

export function esc(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function maskSecret(value: string): string {
  if (!value) return '—';
  if (value.length <= 8) return '••••';
  return `${value.slice(0, 4)}••••${value.slice(-2)}`;
}

type ShellInput = {
  title: string;
  description: string;
  origin: string;
  path: string;
  body: string;
  admin?: boolean;
  signedIn?: boolean;
  creatorPortal?: boolean;
  dark?: boolean;
  notice?: string;
  demoCreator?: { email: string; creatorOrgId: string } | null;
};

function navItem(href: string, label: string, path: string): string {
  const active = path === href || (href !== '/admin' && href !== '/creator' && path.startsWith(href));
  const exactAdmin = href === '/admin' && (path === '/admin' || path.startsWith('/admin/applications') || path.startsWith('/admin/export'));
  const exactCreator = href === '/creator' && path === '/creator';
  const isActive = href === '/admin' ? exactAdmin : href === '/creator' ? exactCreator : active;
  return `<a class="nav-link${isActive ? ' is-active' : ''}" href="${esc(href)}">${esc(label)}</a>`;
}

function adminNav(path: string): string {
  return `
    <div class="nav-group">
      <p class="nav-label">Creators</p>
      ${navItem('/admin', 'Applications', path)}
      ${navItem('/admin/creators', 'Onboarded', path)}
    </div>
    <div class="nav-group">
      <p class="nav-label">Performance</p>
      ${navItem('/admin/ambassador-program', 'Ambassador program', path)}
      ${navItem('/admin/analytics', 'Analytics', path)}
      ${navItem('/admin/payouts', 'Brand payouts', path)}
    </div>
    <div class="nav-group">
      <p class="nav-label">Settings</p>
      ${navItem('/admin/orders', 'Sample order', path)}
      ${navItem('/admin/integration', 'Vyral connection', path)}
      ${navItem('/admin/logs', 'Webhook logs', path)}
    </div>
    <div class="nav-group">
      <p class="nav-label">Creator demo</p>
      ${navItem('/creator', 'Open creator portal', path)}
    </div>`;
}

function creatorNav(path: string): string {
  return `
    <div class="nav-group">
      <p class="nav-label">Portal</p>
      ${navItem('/creator', 'Home', path)}
      ${navItem('/creator/link', 'My link', path)}
      ${navItem('/creator/kyc', 'KYC', path)}
      ${navItem('/creator/earnings', 'Earnings', path)}
      ${navItem('/creator/payouts', 'Payouts', path)}
      ${navItem('/creator/posts', 'Posts', path)}
    </div>`;
}

function publicNav(path: string): string {
  return `
    ${navItem('/', 'Overview', path)}
    ${navItem('/apply', 'Apply', path)}
    ${navItem('/creator', 'Creator portal', path)}
    ${navItem('/auth', 'Team sign-in', path)}`;
}

export function shell(input: ShellInput): string {
  const robots = input.admin ? '<meta name="robots" content="noindex">' : '';
  const dark = input.dark ? ' class="dark"' : '';
  const isCreator = Boolean(input.creatorPortal);
  const isAppShell = Boolean(input.signedIn) || isCreator;
  const brandHref = isCreator ? '/creator' : input.signedIn ? '/admin' : '/';

  const sideNav = isCreator ? creatorNav(input.path) : input.signedIn ? adminNav(input.path) : '';
  const topPublicNav = !isAppShell ? `<nav class="top-nav">${publicNav(input.path)}</nav>` : '';

  const themeForm = `<form method="post" action="/theme" class="theme-form">
    <input type="hidden" name="return" value="${esc(input.path)}">
    <button class="button ghost" type="submit">${input.dark ? 'Light' : 'Dark'}</button>
  </form>`;

  const signOut = input.signedIn
    ? `<form method="post" action="/auth/sign-out"><button class="button ghost" type="submit">Sign out</button></form>`
    : isCreator
      ? `<a class="button ghost" href="/creator/select">Switch creator</a>`
      : '';

  const layoutClass = isAppShell ? 'layout app' : 'layout public';

  return `<!DOCTYPE html>
<html lang="en"${dark}>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(input.title)}</title>
  <meta name="description" content="${esc(input.description)}">
  ${robots}
  <meta property="og:title" content="${esc(input.title)}">
  <meta property="og:description" content="${esc(input.description)}">
  <meta property="og:type" content="website">
  <meta property="og:url" content="${esc(input.origin + input.path)}">
  <meta name="twitter:card" content="summary">
  <meta name="twitter:title" content="${esc(input.title)}">
  <meta name="twitter:description" content="${esc(input.description)}">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,400;0,9..40,500;0,9..40,600;0,9..40,700;1,9..40,400&family=Fraunces:opsz,wght@9..144,600;9..144,700&display=swap" rel="stylesheet">
  <style>
    :root {
      color-scheme: light;
      --bg: #f9fafb;
      --bg-elevated: #ffffff;
      --ink: #111827;
      --muted: #4b5563;
      --line: #e5e7eb;
      --line-strong: #d1d5db;
      --brand: #111827;
      --brand-soft: #f3f4f6;
      --brand-ink: #ffffff;
      --accent: #111827;
      --ok: #047857;
      --ok-soft: #ecfdf5;
      --danger: #be123c;
      --danger-soft: #fff1f2;
      --warn: #a16207;
      --warn-soft: #fefce8;
      --shadow: 0 1px 2px rgba(17, 24, 39, 0.04);
      --radius: 12px;
      --radius-sm: 8px;
      --sidebar: 256px;
      --font: "DM Sans", ui-sans-serif, system-ui, sans-serif;
      --display: "DM Sans", ui-sans-serif, system-ui, sans-serif;
    }
    html.dark {
      color-scheme: dark;
      --bg: #0b0f14;
      --bg-elevated: #111827;
      --ink: #f9fafb;
      --muted: #9ca3af;
      --line: #1f2937;
      --line-strong: #374151;
      --brand: #f9fafb;
      --brand-soft: #1f2937;
      --brand-ink: #111827;
      --accent: #f9fafb;
      --ok: #34d399;
      --ok-soft: #064e3b;
      --danger: #fb7185;
      --danger-soft: #4c0519;
      --warn: #fbbf24;
      --warn-soft: #422006;
      --shadow: none;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      font-family: var(--font);
      background: var(--bg);
      color: var(--ink);
      line-height: 1.5;
      font-size: 14px;
    }
    a { color: #1d4ed8; text-decoration: none; }
    a:hover { text-decoration: underline; }
    h1, h2, h3 { font-family: var(--display); line-height: 1.25; letter-spacing: -0.01em; margin: 0 0 0.5rem; font-weight: 650; }
    h1 { font-size: 1.5rem; }
    h2 { font-size: 1.05rem; }
    h3 { font-size: 0.95rem; }
    p { margin: 0 0 0.75rem; color: var(--muted); }
    strong { color: var(--ink); }
    code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 0.84em;
      background: var(--brand-soft);
      color: var(--ink);
      padding: 0.1rem 0.35rem;
      border-radius: 6px;
    }
    .layout { min-height: 100vh; }
    .layout.public { display: flex; flex-direction: column; }
    .layout.app { display: grid; grid-template-columns: var(--sidebar) 1fr; background: var(--bg); }
    .sidebar {
      position: sticky;
      top: 0;
      align-self: start;
      height: 100vh;
      border-right: 1px solid var(--line);
      background: var(--bg-elevated);
      display: flex;
      flex-direction: column;
      overflow-y: auto;
    }
    .sidebar-top {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      height: 3.5rem;
      padding: 0 1rem;
      border-bottom: 1px solid var(--line);
      flex-shrink: 0;
    }
    .vyral-mark {
      width: 2rem;
      height: 2rem;
      border-radius: 999px;
      background: #111827;
      color: #fff;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-weight: 700;
      font-size: 0.85rem;
      flex-shrink: 0;
    }
    html.dark .vyral-mark { background: #f9fafb; color: #111827; }
    .vyral-wordmark {
      font-size: 1.15rem;
      font-weight: 600;
      letter-spacing: -0.02em;
      color: var(--ink);
      text-decoration: none;
    }
    .vyral-wordmark:hover { text-decoration: none; }
    .org-switcher {
      margin: 0.75rem 0.65rem 0.35rem;
      padding: 0.65rem 0.75rem;
      border: 1px solid var(--line);
      border-radius: 10px;
      background: var(--bg);
    }
    .org-switcher-label {
      margin: 0;
      font-size: 0.65rem;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--muted);
    }
    .org-switcher-name {
      margin: 0.15rem 0 0;
      font-size: 0.9rem;
      font-weight: 650;
      color: var(--ink);
    }
    .sidebar-nav { flex: 1; padding: 0.75rem 0.65rem 1rem; }
    .nav-group { margin-bottom: 1rem; }
    .nav-label {
      margin: 0 0 0.35rem;
      padding: 0 0.65rem;
      font-size: 0.65rem;
      font-weight: 700;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: var(--muted);
    }
    .nav-link {
      display: block;
      padding: 0.5rem 0.65rem;
      border-radius: 8px;
      color: #1f2937;
      text-decoration: none;
      font-weight: 500;
      font-size: 0.8125rem;
    }
    html.dark .nav-link { color: #e5e7eb; }
    .nav-link:hover { background: #f3f4f6; text-decoration: none; color: #030712; }
    html.dark .nav-link:hover { background: #1f2937; color: #fff; }
    .nav-link.is-active {
      background: #111827;
      color: #fff;
      font-weight: 600;
    }
    html.dark .nav-link.is-active { background: #f9fafb; color: #111827; }
    .sidebar-foot {
      margin-top: auto;
      display: grid;
      gap: 0.4rem;
      padding: 0.85rem 0.65rem 1rem;
      border-top: 1px solid var(--line);
    }
    .content-wrap { min-width: 0; display: flex; flex-direction: column; min-height: 100vh; }
    .app-header {
      position: sticky;
      top: 0;
      z-index: 20;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      min-height: 3.5rem;
      padding: 0.75rem 1.5rem;
      background: var(--bg-elevated);
      border-bottom: 1px solid var(--line);
    }
    .app-header h1 {
      margin: 0;
      font-size: 1rem;
      font-weight: 650;
    }
    .app-header-meta { font-size: 0.8rem; color: var(--muted); }
    main {
      width: min(1120px, 100%);
      margin: 0 auto;
      padding: 1.25rem 1.5rem 2.5rem;
    }
    .demo-banner {
      margin: 0;
      padding: 0.55rem 1.25rem;
      background: var(--warn-soft);
      color: var(--warn);
      border-bottom: 1px solid var(--line);
      font-size: 0.8rem;
      font-weight: 600;
      text-align: center;
    }
    .page-head { margin-bottom: 1.15rem; }
    .page-head p { max-width: 62ch; }
    .layout.public {
      --bg: #fff7fb;
      --bg-elevated: #ffffff;
      --ink: #1c1218;
      --muted: #6e5a64;
      --line: #e8dce3;
      --line-strong: #d4c4cb;
      --brand: #b0125a;
      --brand-soft: #fce8f1;
      --brand-ink: #ffffff;
      --display: "Fraunces", Georgia, serif;
      background:
        radial-gradient(1200px 480px at 10% -10%, rgba(176, 18, 90, 0.08), transparent 55%),
        var(--bg);
    }
    .layout.public h1, .layout.public h2 { font-family: var(--display); }
    .layout.public a { color: var(--brand); }
    .layout.public .button, .layout.public button:not(.ghost):not(.secondary) {
      background: var(--brand);
      color: var(--brand-ink);
      border-radius: 999px;
    }
    .layout.public .nav-link.is-active { background: var(--brand); color: var(--brand-ink); }
    .topbar {
      display: flex;
      flex-wrap: wrap;
      gap: 0.85rem 1.25rem;
      align-items: center;
      justify-content: space-between;
      padding: 1rem 1.5rem;
      border-bottom: 1px solid var(--line);
      background: var(--bg-elevated);
      position: sticky;
      top: 0;
      z-index: 5;
    }
    .brand-block { display: grid; gap: 0.15rem; }
    .brand {
      font-family: var(--display);
      font-size: 1.15rem;
      color: var(--ink);
      text-decoration: none;
      letter-spacing: -0.02em;
    }
    .brand:hover { text-decoration: none; }
    .brand-sub { font-size: 0.75rem; color: var(--muted); }
    .top-nav { display: flex; flex-wrap: wrap; gap: 0.35rem; align-items: center; }
    .top-nav .nav-link { padding: 0.45rem 0.75rem; border-radius: 8px; color: var(--ink); font-size: 0.875rem; }
    .topbar-actions { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; }
    .layout.public main { width: min(920px, 100%); padding: 1.5rem 1.25rem 3rem; }
    .hero {
      position: relative;
      overflow: hidden;
      padding: clamp(2.5rem, 6vw, 4.5rem) 1.5rem;
      background:
        linear-gradient(135deg, rgba(28, 18, 24, 0.55), rgba(176, 18, 90, 0.72)),
        linear-gradient(160deg, #8e0f4a, #3d0a24 75%);
      color: #fff;
    }
    .hero-inner { width: min(920px, 100%); margin: 0 auto; }
    .hero h1 { color: #fff; font-size: clamp(2.2rem, 5vw, 3.4rem); max-width: 14ch; margin-bottom: 0.85rem; }
    .hero p { color: rgba(255,255,255,0.88); max-width: 46ch; font-size: 1.05rem; }
    .hero .button { margin-top: 0.35rem; }
    .hero a:not(.button) { color: #ffd9a8; }
    .grid { display: grid; gap: 0.85rem; }
    @media (min-width: 820px) {
      .grid.cols-2 { grid-template-columns: 1fr 1fr; }
      .grid.cols-3 { grid-template-columns: repeat(3, 1fr); }
      .grid.cols-5 { grid-template-columns: repeat(5, 1fr); }
    }
    .card, .stat, form.card {
      background: var(--bg-elevated);
      border: 1px solid var(--line);
      border-radius: var(--radius);
      padding: 1rem 1.05rem;
      box-shadow: var(--shadow);
    }
    .stat h2, .stat .stat-value {
      font-size: 1.45rem;
      margin: 0 0 0.2rem;
      color: var(--ink);
      font-weight: 700;
      letter-spacing: -0.02em;
    }
    .stat p { margin: 0; font-size: 0.8rem; }
    .panel {
      background: var(--bg-elevated);
      border: 1px solid var(--line);
      border-radius: var(--radius);
      box-shadow: var(--shadow);
      overflow: hidden;
      margin-bottom: 1rem;
    }
    .panel-head {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem 1rem;
      align-items: baseline;
      justify-content: space-between;
      padding: 0.85rem 1rem;
      border-bottom: 1px solid var(--line);
      background: #fff;
    }
    html.dark .panel-head { background: var(--bg-elevated); }
    .panel-head h2 { margin: 0; font-size: 0.95rem; font-weight: 650; }
    .panel-body { padding: 1rem; }
    .panel-body > :last-child { margin-bottom: 0; }
    button, .button {
      appearance: none;
      background: #111827;
      color: #fff;
      border: 1px solid transparent;
      border-radius: 8px;
      padding: 0.55rem 0.9rem;
      font: inherit;
      font-weight: 600;
      font-size: 0.8125rem;
      cursor: pointer;
      text-decoration: none;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 0.35rem;
      line-height: 1.2;
    }
    html.dark button, html.dark .button { background: #f9fafb; color: #111827; }
    button:hover, .button:hover { filter: brightness(1.08); text-decoration: none; }
    button:disabled, .button:disabled { opacity: 0.5; cursor: not-allowed; filter: none; }
    button.secondary, .button.secondary {
      background: transparent;
      color: var(--ink);
      border-color: var(--line-strong);
    }
    button.ghost, .button.ghost {
      background: transparent;
      color: var(--muted);
      border-color: var(--line);
      font-weight: 560;
    }
    button.ghost:hover, .button.ghost:hover { color: var(--ink); border-color: var(--line-strong); }
    .chip-row { display: flex; flex-wrap: wrap; gap: 0.35rem; }
    .chip {
      display: inline-flex;
      align-items: center;
      padding: 0.22rem 0.55rem;
      border-radius: 6px;
      border: 1px solid var(--line);
      background: var(--bg-elevated);
      color: var(--ink);
      font-size: 0.75rem;
      font-weight: 600;
      text-decoration: none;
    }
    .chip:hover { background: var(--brand-soft); text-decoration: none; }
    input, select, textarea {
      width: 100%;
      padding: 0.55rem 0.7rem;
      border: 1px solid var(--line-strong);
      border-radius: var(--radius-sm);
      font: inherit;
      background: var(--bg-elevated);
      color: var(--ink);
    }
    input:focus-visible, select:focus-visible, textarea:focus-visible, button:focus-visible, .button:focus-visible, a:focus-visible {
      outline: 2px solid #111827;
      outline-offset: 2px;
    }
    label {
      display: block;
      font-weight: 600;
      font-size: 0.8rem;
      margin: 0.75rem 0 0.3rem;
      color: var(--ink);
    }
    .field-row { display: grid; gap: 0.75rem; }
    @media (min-width: 720px) {
      .field-row.cols-2 { grid-template-columns: 1fr 1fr; }
      .field-row.cols-3 { grid-template-columns: 1fr 1fr 1fr; }
    }
    .actions { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; margin-top: 0.85rem; }
    .banner, .notice, .error {
      padding: 0.7rem 0.85rem;
      border-radius: var(--radius-sm);
      border: 1px solid var(--line);
      margin: 0 0 0.85rem;
      font-weight: 560;
      font-size: 0.85rem;
    }
    .banner, .notice { background: var(--ok-soft); color: var(--ok); border-color: color-mix(in srgb, var(--ok) 20%, var(--line)); }
    .error, .banner.error, .notice.error {
      background: var(--danger-soft);
      color: var(--danger);
      border-color: color-mix(in srgb, var(--danger) 20%, var(--line));
    }
    .table-wrap { overflow-x: auto; border: 1px solid var(--line); border-radius: var(--radius); background: var(--bg-elevated); }
    table { width: 100%; border-collapse: collapse; min-width: 520px; }
    th, td { text-align: left; padding: 0.7rem 0.85rem; border-bottom: 1px solid var(--line); vertical-align: top; font-size: 0.8125rem; }
    th {
      font-size: 0.68rem;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--muted);
      font-weight: 700;
      background: #f9fafb;
    }
    html.dark th { background: #0b0f14; }
    tr:last-child td { border-bottom: 0; }
    tbody tr:hover td { background: #f9fafb; }
    html.dark tbody tr:hover td { background: #1f2937; }
    .badge {
      display: inline-flex;
      align-items: center;
      padding: 0.15rem 0.45rem;
      border-radius: 6px;
      font-size: 0.7rem;
      font-weight: 700;
      background: var(--brand-soft);
      color: var(--ink);
    }
    .badge.ok { background: var(--ok-soft); color: var(--ok); }
    .badge.warn { background: var(--warn-soft); color: var(--warn); }
    .badge.danger { background: var(--danger-soft); color: var(--danger); }
    .muted { color: var(--muted); }
    .gold { color: var(--ink); }
    form.inline { display: inline; }
    .section { margin: 1.5rem 0 0.75rem; }
    .footer-bar {
      margin-top: auto;
      padding: 1rem 1.5rem 1.35rem;
      border-top: 1px solid var(--line);
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem 1rem;
      justify-content: space-between;
      color: var(--muted);
      font-size: 0.8rem;
    }
    .footer-bar strong { color: var(--ink); }
    .empty {
      padding: 1.35rem 1rem;
      text-align: center;
      color: var(--muted);
    }
    @media (max-width: 900px) {
      .layout.app { grid-template-columns: 1fr; }
      .sidebar {
        position: static;
        height: auto;
        border-right: 0;
        border-bottom: 1px solid var(--line);
      }
      .sidebar-nav {
        display: flex;
        flex-wrap: wrap;
        gap: 0.25rem;
      }
      .nav-group { margin: 0; }
      .nav-label { display: none; }
      .sidebar-foot { border-top: 0; padding-top: 0; grid-auto-flow: column; justify-content: start; }
      .app-header { padding: 0.75rem 1rem; }
      main { padding: 1rem; }
    }
  </style>
</head>
<body>
  <div class="${layoutClass}">
    ${isAppShell ? `
    <aside class="sidebar">
      <div class="sidebar-top">
        <span class="vyral-mark" aria-hidden="true">V</span>
        <a class="vyral-wordmark" href="${esc(brandHref)}">Vyral</a>
      </div>
      <div class="org-switcher">
        <p class="org-switcher-label">${isCreator ? 'Creator program' : 'Brand organization'}</p>
        <p class="org-switcher-name">Lush Hair Africa</p>
      </div>
      ${isCreator || input.signedIn ? `<div class="org-switcher">
        <p class="org-switcher-label">${isCreator ? 'Your creator org' : 'Demo creator org'}</p>
        ${input.demoCreator
          ? `<p class="org-switcher-name">${esc(input.demoCreator.email)}</p>
             <p class="brand-sub" style="margin:0.2rem 0 0;word-break:break-all;"><code>${esc(input.demoCreator.creatorOrgId)}</code></p>
             <p style="margin:0.45rem 0 0;"><a href="/creator/select">Change</a></p>`
          : `<p class="org-switcher-name">Not selected</p>
             <p style="margin:0.45rem 0 0;"><a href="/creator/select">Choose creator org</a></p>`}
      </div>` : ''}
      <nav class="sidebar-nav">${sideNav}</nav>
      <div class="sidebar-foot">
        ${themeForm}
        ${signOut}
      </div>
    </aside>
    <div class="content-wrap">
      ${input.notice ? `<p class="demo-banner">${esc(input.notice)}</p>` : ''}
      <header class="app-header">
        <div>
          <h1>Lush Hair Africa</h1>
          <p class="app-header-meta" style="margin:0;">${isCreator ? 'Creator portal' : 'Brand workspace'}</p>
        </div>
        <span class="app-header-meta">${isCreator ? 'Sample · creator-facing' : 'Sample · matches Vyral /brand'}</span>
      </header>
      ${input.body}
      <footer class="footer-bar">
        <strong>${isCreator ? 'Creator portal sample' : 'Vyral brand sample'}</strong>
        <span>${isCreator ? 'Link, KYC, earnings, and payouts for ambassadors' : 'Looks like /brand inside a connected organization'}</span>
      </footer>
    </div>
    ` : `
    <header class="topbar">
      <div class="brand-block">
        <a class="brand" href="/">Lush Hair Africa</a>
        <span class="brand-sub">Creator invite · sample</span>
      </div>
      ${topPublicNav}
      <div class="topbar-actions">${themeForm}</div>
    </header>
    ${input.notice ? `<p class="demo-banner">${esc(input.notice)}</p>` : ''}
    ${input.body}
    <footer class="footer-bar">
      <strong>Brand Invite Demo</strong>
      <span>Sample creator invite for the Lush Hair Africa team</span>
    </footer>
    `}
  </div>
</body>
</html>`;
}

export function htmlResponse(html: string, status = 200, headers: HeadersInit = {}): Response {
  return new Response(html, {
    status,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', ...headers },
  });
}

export function landingBody(): string {
  return `<section class="hero">
    <div class="hero-inner">
      <p class="brand-sub" style="color:rgba(255,255,255,0.75);margin-bottom:0.75rem;">Lush Hair Africa · Ambassador program</p>
      <h1>Turn your influence into income</h1>
      <p>Partner with the brand, share styles you love, and earn a flat commission on every tracked sale.</p>
      <p><a class="button" href="/apply">Apply now</a></p>
    </div>
  </section>
  <main>
    <div class="grid cols-3">
      <article class="stat"><h2 class="gold">10%</h2><p>Flat commission on every qualifying order</p></article>
      <article class="stat"><h2>Monthly</h2><p>Payouts after KYC is complete</p></article>
      <article class="stat"><h2>Free</h2><p>No fee to join the sample program</p></article>
    </div>
    <div class="section">
      <h2>How it works</h2>
      <ol>
        <li>Apply and get a decision from the brand team.</li>
        <li>Open the <a href="/creator">creator portal</a> for your affiliate link, KYC, earnings, and payouts.</li>
        <li>Share your affiliate link and earn 10% on every tracked sale, paid monthly.</li>
      </ol>
    </div>
    <div class="section">
      <h2>Who can apply</h2>
      <ul>
        <li>Creators in Nigeria and across Africa</li>
        <li>People who post beauty, hair, fashion, or lifestyle</li>
        <li>Comfortable making short-form video</li>
      </ul>
    </div>
    <div class="section">
      <h2>Questions</h2>
      <div class="grid cols-2">
        <div class="card"><h3>Is this a live campaign?</h3><p>No. This page is a sample for the Lush Hair team.</p></div>
        <div class="card"><h3>What is the commission?</h3><p>10% for every creator. There are no tiers.</p></div>
      </div>
    </div>
    <p class="actions"><a class="button" href="/apply">Apply now</a></p>
    <p>${esc(DEMO_CLOSING)}</p>
  </main>`;
}
