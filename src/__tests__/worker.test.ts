import assert from 'node:assert/strict';
import test from 'node:test';

import type { D1Database } from '../invite-store.js';
import { handleSaasCreatorAmbassadorAppRequest } from '../worker.js';

const env = {
  VYRAL_HOST: 'https://vyral.co.in',
  ADMIN_EMAIL: 'team@acmesaas.example',
  ADMIN_PASSWORD: 'a-long-admin-password',
};

function memoryDb(install: Record<string, unknown> | null): D1Database {
  const admins = new Map<string, { email: string; password_hash: string; role: string }>();
  return {
    prepare(query: string) {
      const statement = {
        values: [] as unknown[],
        bind(...values: unknown[]) {
          statement.values = values;
          return statement;
        },
        async all() {
          return { results: [] };
        },
        async first<T>() {
          if (query.includes('FROM user_roles')) {
            return (admins.get(String(statement.values[0] ?? '')) ?? null) as T | null;
          }
          if (query.includes('vyral_installs')) return install as T | null;
          return null;
        },
        async run() {
          if (query.includes('INSERT INTO user_roles')) {
            const email = String(statement.values[0]);
            admins.set(email, {
              email,
              password_hash: String(statement.values[1]),
              role: String(statement.values[2]),
            });
          }
          return {};
        },
      };
      return statement;
    },
  };
}

const connectedInstall = {
  access_token: 'connected-app-token',
  org_id: 'org-brand',
  org_name: 'Brand',
  install_id: 'install-1',
  scope: 'write',
  token_expires_at: '',
  connected_at: '',
  active: 1,
  webhook_id: '',
  webhook_url: '',
  signing_secret: '',
  webhook_registered_at: '',
};

function processRequest(authorization?: string): Request {
  const headers = new Headers({ 'Content-Type': 'application/json' });
  if (authorization) headers.set('Authorization', authorization);
  return new Request('https://saas-creator-ambassador-app-dev.example/process', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      orderId: 'order-1',
      amount: 1000,
      currency: 'INR',
      status: 'paid',
      affiliateCode: 'aff-demo',
    }),
  });
}

function basic(email: string, password: string): string {
  return `Basic ${btoa(`${email}:${password}`)}`;
}

test('process writes the store order to Vyral with the admin password and the connected app token', async () => {
  let called: { url: string; authorization: string; body: unknown } | null = null;
  const response = await handleSaasCreatorAmbassadorAppRequest(
    processRequest(basic(env.ADMIN_EMAIL, env.ADMIN_PASSWORD)),
    { ...env, DB: memoryDb(connectedInstall) },
    async (url, init) => {
      called = {
        url,
        authorization: new Headers(init.headers).get('Authorization') ?? '',
        body: JSON.parse(String(init.body)),
      };
      return new Response(JSON.stringify({
        orderId: 'order-1',
        affiliateCode: 'aff-demo',
        amount: 1000,
        currency: 'INR',
        commission: 100,
        recorded: true,
      }), { status: 200 });
    },
  );
  assert.equal(response.status, 200);
  assert.equal(called?.url, 'https://vyral.co.in/api/platform/v1/store-orders');
  assert.equal(called?.authorization, 'Bearer connected-app-token');
  assert.equal((called?.body as { commission?: number }).commission, 100);
  assert.equal((called?.body as { affiliateCode?: string }).affiliateCode, 'aff-demo');
});

test('process rejects a caller who does not send the admin password', async () => {
  let called = false;
  const response = await handleSaasCreatorAmbassadorAppRequest(
    processRequest(),
    { ...env, DB: memoryDb(connectedInstall) },
    async () => {
      called = true;
      return new Response('vyral', { status: 200 });
    },
  );
  assert.equal(response.status, 401);
  assert.equal(called, false);
});

test('process does not call Vyral until the app is connected', async () => {
  let called = false;
  const response = await handleSaasCreatorAmbassadorAppRequest(
    processRequest(basic(env.ADMIN_EMAIL, env.ADMIN_PASSWORD)),
    { ...env, DB: memoryDb(null) },
    async () => {
      called = true;
      return new Response('vyral', { status: 200 });
    },
  );
  assert.equal(response.status, 409);
  assert.equal(called, false);
});

test('serves the program page from this app', async () => {
  let called = false;
  const response = await handleSaasCreatorAmbassadorAppRequest(
    new Request('https://saas-creator-ambassador-app-dev.example/'),
    env,
    async () => {
      called = true;
      return new Response('vyral', { status: 200 });
    },
  );
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Content-Type'), 'text/html; charset=utf-8');
  const html = await response.text();
  assert.match(html, /Demo invite page — for inspiration only/);
  assert.match(html, /This is just a sample version to show case integration of Brand Invite page with Vyral Brand App\./);
  assert.equal(html.includes('vyral.co.in'), false);
  assert.equal(called, false);
});
