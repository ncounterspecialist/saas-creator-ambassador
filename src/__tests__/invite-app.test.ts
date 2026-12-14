import assert from 'node:assert/strict';
import test from 'node:test';

import { handleInviteApp } from '../invite-app.js';
import { hmacSha256Hex } from '../invite-crypto.js';
import { DEMO_CREATOR_COOKIE, encodeDemoCreatorCookie } from '../invite-demo-creator.js';
import { MemoryStore } from '../invite-store.js';

const env = {
  VYRAL_HOST: 'https://vyral.co.in',
  APP_ORIGIN: 'https://brand-invite-demo.example',
  SESSION_SECRET: 'session-secret',
  ADMIN_EMAIL: 'team@lushhair.example',
  ADMIN_PASSWORD: 'a-long-admin-password',
};

function form(fields: Record<string, string>): FormData {
  const body = new FormData();
  for (const [key, value] of Object.entries(fields)) body.set(key, value);
  return body;
}

async function signIn(store: MemoryStore): Promise<string> {
  await handleInviteApp(new Request('https://brand-invite-demo.example/'), env, fetch, store);
  const response = await handleInviteApp(new Request('https://brand-invite-demo.example/auth', {
    method: 'POST',
    body: form({ email: env.ADMIN_EMAIL, password: env.ADMIN_PASSWORD, next: '/admin' }),
  }), env, fetch, store);
  const cookie = response.headers.get('Set-Cookie') ?? '';
  assert.match(cookie, /brand_invite_session=/);
  const session = cookie.split(';')[0];
  const demo = `${DEMO_CREATOR_COOKIE}=${encodeURIComponent(encodeDemoCreatorCookie({
    email: 'ada@example.com',
    creatorOrgId: 'creator-org-demo',
  }))}`;
  return `${session}; ${demo}`;
}

test('a visitor can submit an application and an admin can see it', async () => {
  const store = new MemoryStore();
  const submitted = await handleInviteApp(new Request('https://brand-invite-demo.example/apply', {
    method: 'POST',
    body: form({
      fullName: 'Ada Creator',
      email: 'Ada@Example.com',
      phone: '08031234567',
      country: 'Nigeria',
      instagramHandle: '@AdaCreator',
      instagramFollowers: '1200',
      contentCategory: 'Beauty & Hair',
      consent: 'yes',
    }),
  }), env, fetch, store);
  assert.equal(submitted.status, 302);
  assert.equal(submitted.headers.get('Location'), '/apply/success');
  const cookie = await signIn(store);
  const admin = await handleInviteApp(new Request('https://brand-invite-demo.example/admin', {
    headers: { Cookie: cookie },
  }), env, fetch, store);
  const html = await admin.text();
  assert.match(html, /Ada Creator/);
  assert.match(html, /ada@example.com/);
  assert.equal(html.includes(env.ADMIN_PASSWORD), false);
});

test('creator portal without a remembered org is sent to select', async () => {
  const store = new MemoryStore();
  await handleInviteApp(new Request('https://brand-invite-demo.example/'), env, fetch, store);
  const response = await handleInviteApp(new Request('https://brand-invite-demo.example/creator/link'), env, fetch, store);
  assert.equal(response.status, 302);
  assert.match(response.headers.get('Location') ?? '', /\/creator\/select/);
});

test('legacy admin creator pages redirect to the creator portal', async () => {
  const store = new MemoryStore();
  const cookie = await signIn(store);
  for (const [from, to] of [
    ['/admin/links', '/creator/link'],
    ['/admin/kyc', '/creator/kyc'],
    ['/admin/social-media-posts', '/creator/posts'],
    ['/admin/select-creator', '/creator/select'],
  ] as const) {
    const response = await handleInviteApp(new Request(`https://brand-invite-demo.example${from}`, {
      headers: { Cookie: cookie },
    }), env, fetch, store);
    assert.equal(response.status, 302, from);
    assert.equal(response.headers.get('Location'), to, from);
  }
});

test('admin pages require a team session', async () => {
  const store = new MemoryStore();
  const response = await handleInviteApp(
    new Request('https://brand-invite-demo.example/admin'),
    env,
    fetch,
    store,
  );
  assert.equal(response.status, 302);
  assert.match(response.headers.get('Location') ?? '', /^\/auth\?next=/);
});

test('an approved creator is approved on Vyral and a duplicate delivery is ignored', async () => {
  const store = new MemoryStore();
  const createdAt = new Date().toISOString();
  await store.insertApplication({
    id: 'app-1',
    fullName: 'Ada Creator',
    email: 'ada@example.com',
    phone: '08031234567',
    country: 'Nigeria',
    instagramHandle: 'adacreator',
    instagramFollowers: 1200,
    tiktokHandle: '',
    youtubeChannel: '',
    website: '',
    contentCategory: 'Beauty & Hair',
    createdAt,
  });
  await store.updateApplication('app-1', {
    status: 'Approved',
    adminNotes: '',
    reviewedAt: createdAt,
    updatedAt: createdAt,
  });
  await store.saveInstall({
    accessToken: 'platform-token-value',
    orgId: 'org-1',
    orgName: 'Lush Hair',
    installId: 'install-1',
    scope: 'write',
    tokenExpiresAt: '',
    connectedAt: createdAt,
    active: true,
    webhookId: 'install-1',
    webhookUrl: 'https://brand-invite-demo.example/api/vyral/webhooks',
    signingSecret: 'whsec-test',
    webhookRegisteredAt: createdAt,
  });
  const raw = JSON.stringify({
    id: 'delivery-1',
    event: 'partnership_request.created',
    createdAt,
    data: {
      requestId: 'req-1',
      instagramUsername: '@AdaCreator',
      creatorEmail: 'Ada@Example.com',
      status: 'PENDING',
    },
  });
  const signature = `sha256=${await hmacSha256Hex('whsec-test', raw)}`;
  const calls: string[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    calls.push(`${init?.method} ${String(input)}`);
    return new Response(JSON.stringify({ requestId: 'req-1', status: 'APPROVED' }), { status: 200 });
  };
  const response = await handleInviteApp(new Request('https://brand-invite-demo.example/api/vyral/webhooks', {
    method: 'POST',
    headers: { 'X-Vyral-Signature': signature, 'Content-Type': 'application/json' },
    body: raw,
  }), env, fetchImpl, store);
  assert.equal(response.status, 200);
  assert.deepEqual(calls, ['PUT https://vyral.co.in/api/platform/v1/partnership-requests/status']);
  const duplicate = await handleInviteApp(new Request('https://brand-invite-demo.example/api/vyral/webhooks', {
    method: 'POST',
    headers: { 'X-Vyral-Signature': signature, 'Content-Type': 'application/json' },
    body: raw,
  }), env, fetchImpl, store);
  assert.equal(duplicate.status, 200);
  assert.equal(calls.length, 1);
  const saved = await store.getPartnershipRequestByVyralId('req-1');
  assert.equal(saved?.instagramUsername, '@AdaCreator');
  assert.equal(saved?.creatorEmail, 'Ada@Example.com');
  assert.equal(saved?.processingState, 'approved');
  const bad = await handleInviteApp(new Request('https://brand-invite-demo.example/api/vyral/webhooks', {
    method: 'POST',
    headers: { 'X-Vyral-Signature': 'sha256=deadbeef', 'Content-Type': 'application/json' },
    body: raw,
  }), env, fetchImpl, store);
  assert.equal(bad.status, 401);
});

test('integration diagnostics mask the client secret and access token', async () => {
  const store = new MemoryStore();
  const cookie = await signIn(store);
  await store.saveCredentials({ clientId: 'vyral_app_demo', clientSecret: 'vyral_sk_super_secret_value' });
  await store.saveInstall({
    accessToken: 'platform-token-value-123456',
    orgId: 'org-1',
    orgName: 'Lush Hair',
    installId: 'install-1',
    scope: 'write',
    tokenExpiresAt: '',
    connectedAt: new Date().toISOString(),
    active: true,
    webhookId: '',
    webhookUrl: '',
    signingSecret: 'whsec-signing-secret-value',
    webhookRegisteredAt: '',
  });
  const response = await handleInviteApp(new Request('https://brand-invite-demo.example/admin/integration', {
    headers: { Cookie: cookie },
  }), env, fetch, store);
  const html = await response.text();
  assert.equal(html.includes('vyral_sk_super_secret_value'), false);
  assert.equal(html.includes('platform-token-value-123456'), false);
  assert.equal(html.includes('whsec-signing-secret-value'), false);
  assert.match(html, /vyral_app_demo/);
  assert.match(html, /https:\/\/brand-invite-demo\.example/);
  assert.match(html, /\/api\/vyral\/webhooks/);
  assert.match(html, /Enable webhooks/);
  assert.match(html, /Disable webhooks/);
  assert.match(html, /partnership_request\.created/);
  assert.match(html, /X-Vyral-Signature/);
  assert.match(html, /requestId/);
});

test('admin dashboard shows app credentials and can reveal the secret', async () => {
  const store = new MemoryStore();
  const cookie = await signIn(store);
  await store.saveCredentials({ clientId: 'vyral_app_demo', clientSecret: 'vyral_sk_super_secret_value' });
  const masked = await handleInviteApp(new Request('https://brand-invite-demo.example/admin', {
    headers: { Cookie: cookie },
  }), env, fetch, store);
  const maskedHtml = await masked.text();
  assert.match(maskedHtml, /Vyral app credentials/);
  assert.match(maskedHtml, /vyral_app_demo/);
  assert.match(maskedHtml, /POST .*\/process/);
  assert.equal(maskedHtml.includes('vyral_sk_super_secret_value'), false);
  const revealed = await handleInviteApp(new Request('https://brand-invite-demo.example/admin?showSecret=1', {
    headers: { Cookie: cookie },
  }), env, fetch, store);
  assert.match(await revealed.text(), /vyral_sk_super_secret_value/);
});

test('a signed-in admin can post a sample order', async () => {
  const store = new MemoryStore();
  const cookie = await signIn(store);
  await store.saveInstall({
    accessToken: 'connected-app-token',
    orgId: 'org-1',
    orgName: 'Lush Hair',
    installId: 'install-1',
    scope: 'write',
    tokenExpiresAt: '',
    connectedAt: new Date().toISOString(),
    active: true,
    webhookId: '',
    webhookUrl: '',
    signingSecret: '',
    webhookRegisteredAt: '',
  });
  const page = await handleInviteApp(new Request('https://brand-invite-demo.example/admin/orders', {
    headers: { Cookie: cookie },
  }), env, fetch, store);
  assert.match(await page.text(), /Sample order/);
  let authorization = '';
  let calledUrl = '';
  let calledBody: Record<string, unknown> | null = null;
  const posted = await handleInviteApp(new Request('https://brand-invite-demo.example/admin/orders', {
    method: 'POST',
    headers: { Cookie: cookie },
    body: form({
      affiliateCode: 'aff-demo',
      orderId: 'order-1',
      amount: '1000',
      currency: 'INR',
      status: 'paid',
    }),
  }), env, async (input, init) => {
    calledUrl = String(input);
    authorization = new Headers(init?.headers).get('Authorization') ?? '';
    calledBody = JSON.parse(String(init?.body));
    return new Response(JSON.stringify({
      orderId: 'order-1',
      affiliateCode: 'aff-demo',
      amount: 1000,
      currency: 'INR',
      commission: 100,
      recorded: true,
    }), { status: 200 });
  }, store);
  const html = await posted.text();
  assert.equal(posted.status, 200);
  assert.match(calledUrl, /\/api\/platform\/v1\/store-orders$/);
  assert.equal(authorization, 'Bearer connected-app-token');
  assert.equal(calledBody?.affiliateCode, 'aff-demo');
  assert.equal(calledBody?.commission, 100);
  assert.match(html, /Vyral recorded order/);
  assert.match(html, /commission 100/);
});

async function saveConnectedInstall(store: MemoryStore, accessToken = 'connected-app-token'): Promise<void> {
  await store.saveInstall({
    accessToken,
    orgId: 'org-1',
    orgName: 'Lush Hair',
    installId: 'install-1',
    scope: 'write',
    tokenExpiresAt: '',
    connectedAt: new Date().toISOString(),
    active: true,
    webhookId: '',
    webhookUrl: '',
    signingSecret: '',
    webhookRegisteredAt: '',
  });
}

test('signed-in admin can create a brand-scoped creator org', async () => {
  const store = new MemoryStore();
  const cookie = await signIn(store);
  await saveConnectedInstall(store);
  const created = await handleInviteApp(new Request('https://brand-invite-demo.example/admin/creators', {
    method: 'POST',
    headers: { Cookie: cookie },
    body: form({ action: 'create', email: 'Ada@Example.com' }),
  }), env, async (input, init) => {
    assert.equal(init?.method ?? 'GET', 'POST');
    assert.match(String(input), /\/api\/platform\/v1\/creators$/);
    return new Response(JSON.stringify({
      email: 'ada@example.com',
      creatorOrgId: 'org-brand-creator-1',
      created: true,
    }), { status: 200 });
  }, store);
  const html = await created.text();
  assert.match(html, /org-brand-creator-1/);
  assert.match(html, /\(created\)/);
});

test('creator portal can create an affiliate link for the remembered org', async () => {
  const store = new MemoryStore();
  const cookie = await signIn(store);
  await saveConnectedInstall(store);
  const page = await handleInviteApp(new Request('https://brand-invite-demo.example/creator/link', {
    headers: { Cookie: cookie },
  }), env, async (input) => {
    assert.match(String(input), /\/api\/platform\/v1\/affiliate-links\?email=ada%40example\.com$/);
    return new Response(JSON.stringify({
      email: 'ada@example.com',
      affiliateCode: 'AFF-ADA',
      storeDomain: 'lushhair.myshopify.com',
      affiliateLink: 'https://onelink.vyral.co.in/vyral/oneclick.html?vyral_affid=AFF-ADA&pu=https%3A%2F%2Flushhair.myshopify.com',
      shortLink: 'https://vyral.co.in/p/abcd1234',
    }), { status: 200 });
  }, store);
  const pageHtml = await page.text();
  assert.match(pageHtml, /My affiliate link/);
  assert.match(pageHtml, /AFF-ADA/);
  assert.match(pageHtml, /https:\/\/vyral\.co\.in\/p\/abcd1234/);
  assert.match(pageHtml, /href="\/creator\/kyc"/);
  const created = await handleInviteApp(new Request('https://brand-invite-demo.example/creator/link', {
    method: 'POST',
    headers: { Cookie: cookie },
  }), env, async (input, init) => {
    const method = init?.method ?? 'GET';
    assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer connected-app-token');
    if (method === 'POST') {
      assert.match(String(input), /\/api\/platform\/v1\/affiliate-links$/);
      return new Response(JSON.stringify({ affiliateCode: 'AFF-ADA', created: true }), { status: 200 });
    }
    assert.match(String(input), /\/api\/platform\/v1\/affiliate-links\?email=ada%40example\.com$/);
    return new Response(JSON.stringify({
      email: 'ada@example.com',
      affiliateCode: 'AFF-ADA',
      storeDomain: 'lushhair.myshopify.com',
      affiliateLink: 'https://onelink.vyral.co.in/vyral/oneclick.html?vyral_affid=AFF-ADA&pu=https%3A%2F%2Flushhair.myshopify.com',
      shortLink: 'https://vyral.co.in/p/abcd1234',
    }), { status: 200 });
  }, store);
  assert.equal(created.status, 200);
  assert.match(await created.text(), /https:\/\/vyral\.co\.in\/p\/abcd1234/);
});

test('creator portal can check KYC status for the remembered org', async () => {
  const store = new MemoryStore();
  const cookie = await signIn(store);
  await saveConnectedInstall(store);
  const response = await handleInviteApp(new Request('https://brand-invite-demo.example/creator/kyc', {
    headers: { Cookie: cookie },
  }), env, async (input, init) => {
    assert.equal(init?.method ?? 'GET', 'GET');
    assert.match(String(input), /\/api\/platform\/v1\/creators\/kyc\?email=ada%40example\.com$/);
    return new Response(JSON.stringify({
      email: 'ada@example.com',
      hasBankDetails: true,
      bankAccountLast4: '1234',
      beneficiaryStatus: 'VERIFIED',
      beneficiaryId: 'bene-1',
    }), { status: 200 });
  }, store);
  const html = await response.text();
  assert.equal(response.status, 200);
  assert.match(html, /••••1234/);
  assert.match(html, /beneficiary VERIFIED/);
});

test('signed-in admin can load analytics and brand payouts', async () => {
  const store = new MemoryStore();
  const cookie = await signIn(store);
  await saveConnectedInstall(store);
  const analyticsCalls: string[] = [];
  const analytics = await handleInviteApp(new Request(
    'https://brand-invite-demo.example/admin/analytics?load=1&from=2026-11-01&to=2026-11-30',
    { headers: { Cookie: cookie } },
  ), env, async (input) => {
    const url = String(input);
    analyticsCalls.push(url);
    if (url.includes('/analytics/summary')) {
      return new Response(JSON.stringify({
        from: '2026-11-01',
        to: '2026-11-30',
        orderCount: 2,
        salesAmount: 5000,
        commissionAmount: 500,
        currency: 'INR',
      }), { status: 200 });
    }
    return new Response(JSON.stringify({
      from: '2026-11-01',
      to: '2026-11-30',
      creators: [{
        creatorOrgId: 'creator-1',
        email: 'ada@example.com',
        orderCount: 2,
        salesAmount: 5000,
        commissionAmount: 500,
        currency: 'INR',
      }],
    }), { status: 200 });
  }, store);
  const analyticsHtml = await analytics.text();
  assert.match(analyticsHtml, /500 INR/);
  assert.match(analyticsHtml, /ada@example.com/);
  assert.equal(analyticsCalls.length, 2);
  const payouts = await handleInviteApp(new Request(
    'https://brand-invite-demo.example/admin/payouts?load=1&from=2026-11-01&to=2026-11-30',
    { headers: { Cookie: cookie } },
  ), env, async (input) => {
    assert.match(String(input), /\/api\/platform\/v1\/payouts\?/);
    return new Response(JSON.stringify({
      from: '2026-11-01',
      to: '2026-11-30',
      payouts: [{
        orderId: 'order-9',
        saleAmount: 1000,
        commissionAmount: 100,
        currency: 'INR',
        processingTimestamp: 1_700_000_000,
      }],
    }), { status: 200 });
  }, store);
  const payoutsHtml = await payouts.text();
  assert.match(payoutsHtml, /Brand payouts/);
  assert.match(payoutsHtml, /order-9/);
  assert.match(payoutsHtml, /100 INR/);
});

test('creator portal surfaces a connect hint when Vyral is not connected', async () => {
  const store = new MemoryStore();
  const cookie = await signIn(store);
  const response = await handleInviteApp(new Request('https://brand-invite-demo.example/creator/link', {
    method: 'POST',
    headers: { Cookie: cookie },
  }), env, async () => {
    throw new Error('should not call Vyral without an install');
  }, store);
  assert.match(await response.text(), /has not connected Vyral/);
});

test('admin can resend the status email for an approved application', async () => {
  const store = new MemoryStore();
  const createdAt = new Date().toISOString();
  await store.insertApplication({
    id: 'app-resend',
    fullName: 'Ada Creator',
    email: 'ada@example.com',
    phone: '08031234567',
    country: 'Nigeria',
    instagramHandle: 'adacreator',
    instagramFollowers: 1200,
    tiktokHandle: '',
    youtubeChannel: '',
    website: '',
    contentCategory: 'Beauty & Hair',
    createdAt,
  });
  await store.updateApplication('app-resend', {
    status: 'Approved',
    adminNotes: '',
    reviewedAt: createdAt,
    updatedAt: createdAt,
  });
  const cookie = await signIn(store);
  let sent: { to?: string; subject?: string; html?: string } | null = null;
  const envWithEmail = {
    ...env,
    EMAIL_FROM: 'no-reply@vyral.co.in',
    EMAIL: {
      async send(input: { to: string; subject: string; html?: string }) {
        sent = input;
        return { messageId: 'msg-resend' };
      },
    },
  };
  const review = await handleInviteApp(new Request('https://brand-invite-demo.example/admin/applications/app-resend', {
    headers: { Cookie: cookie },
  }), envWithEmail, fetch, store);
  assert.match(await review.text(), /Resend status email/);
  const resent = await handleInviteApp(new Request('https://brand-invite-demo.example/admin/applications/app-resend/resend-email', {
    method: 'POST',
    headers: { Cookie: cookie },
  }), envWithEmail, fetch, store);
  const html = await resent.text();
  assert.equal(resent.status, 200);
  assert.equal(sent?.to, 'ada@example.com');
  assert.match(sent?.subject ?? '', /You're in/);
  assert.match(sent?.html ?? '', /You're approved/);
  assert.match(html, /Email sent/);
});
