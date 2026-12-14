import type { CloudflareEmail } from './invite-email';
import { adminCredentialsMatch, handleInviteApp } from './invite-app';
import { D1Store, type D1Database } from './invite-store';
import { postStoreOrder, postStoreOrders } from './orders';
import type { OrderStatus, StoreOrderInput } from './reward';

export type SaasCreatorAmbassadorAppEnv = {
  VYRAL_HOST: string;
  DB?: D1Database;
  APP_ORIGIN?: string;
  SESSION_SECRET?: string;
  ADMIN_EMAIL?: string;
  ADMIN_PASSWORD?: string;
  EMAIL?: CloudflareEmail;
  EMAIL_FROM?: string;
};

type ProcessBody = {
  orderId?: unknown;
  amount?: unknown;
  currency?: unknown;
  status?: unknown;
  affiliateCode?: unknown;
  commission?: unknown;
  orders?: unknown;
};

function json(body: unknown, status: number, extra: HeadersInit = {}): Response {
  const headers = new Headers(extra);
  headers.set('Content-Type', 'application/json');
  headers.set('Cache-Control', 'no-store');
  return new Response(JSON.stringify(body), { status, headers });
}

function readOrder(record: Record<string, unknown>): StoreOrderInput {
  if (typeof record.orderId !== 'string' || typeof record.currency !== 'string') {
    throw new Error('An order is invalid.');
  }
  if (typeof record.amount !== 'number') {
    throw new Error('An order is invalid.');
  }
  if (typeof record.affiliateCode !== 'string') {
    throw new Error('An affiliate code is required.');
  }
  if (record.status !== 'paid' && record.status !== 'refunded' && record.status !== 'cancelled') {
    throw new Error('An order is invalid.');
  }
  const input: StoreOrderInput = {
    orderId: record.orderId,
    amount: record.amount,
    currency: record.currency,
    status: record.status as OrderStatus,
    affiliateCode: record.affiliateCode,
  };
  if (record.commission !== undefined) {
    if (typeof record.commission !== 'number') {
      throw new Error('An order is invalid.');
    }
    input.commission = record.commission;
  }
  return input;
}

function readOrders(value: unknown): StoreOrderInput[] {
  if (!Array.isArray(value)) {
    throw new Error('Orders are required.');
  }
  return value.map((order) => {
    if (typeof order !== 'object' || order === null) {
      throw new Error('An order is invalid.');
    }
    return readOrder(order as Record<string, unknown>);
  });
}

export async function handleSaasCreatorAmbassadorAppRequest(
  request: Request,
  env: SaasCreatorAmbassadorAppEnv,
  fetchImpl: typeof fetch = fetch,
): Promise<Response> {
  const { pathname } = new URL(request.url);
  if (pathname === '/health' && request.method === 'GET') {
    return new Response('ok');
  }
  if (pathname === '/process' && request.method === 'POST') {
    return processOrders(request, env, fetchImpl);
  }
  const store = env.DB ? new D1Store(env.DB) : null;
  return handleInviteApp(request, env, fetchImpl, store);
}

async function processOrders(
  request: Request,
  env: SaasCreatorAmbassadorAppEnv,
  fetchImpl: typeof fetch,
): Promise<Response> {
  const store = env.DB ? new D1Store(env.DB) : null;
  if (!store) {
    return json({ success: false, error: 'Database required' }, 503);
  }
  const credentials = readBasicAuth(request);
  if (!credentials || !(await adminCredentialsMatch(store, env, credentials.email, credentials.password))) {
    return json({ success: false, error: 'Sign in with the admin email and password.' }, 401, {
      'WWW-Authenticate': 'Basic realm="Brand admin"',
    });
  }
  let body: ProcessBody;
  try {
    body = await request.json() as ProcessBody;
  } catch {
    return json({ success: false, error: 'Invalid JSON body' }, 400);
  }

  let orders: StoreOrderInput[];
  try {
    if (Array.isArray(body.orders)) {
      orders = readOrders(body.orders);
    } else {
      orders = [readOrder(body as Record<string, unknown>)];
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The order could not be prepared.';
    return json({ success: false, error: message }, 400);
  }

  if (orders.length === 1) {
    const result = await postStoreOrder(env.VYRAL_HOST, store, orders[0], fetchImpl);
    if (result.error || !result.order) {
      return json({ success: false, error: result.error }, result.status);
    }
    return json({ success: true, order: result.order }, 200);
  }

  const result = await postStoreOrders(env.VYRAL_HOST, store, orders, fetchImpl);
  if (result.error || !result.orders) {
    return json({ success: false, error: result.error, orders: result.orders }, result.status);
  }
  return json({ success: true, orders: result.orders }, 200);
}

function readBasicAuth(request: Request): { email: string; password: string } | null {
  const header = request.headers.get('Authorization') ?? '';
  if (!header.startsWith('Basic ')) return null;
  let decoded = '';
  try {
    decoded = atob(header.slice(6).trim());
  } catch {
    return null;
  }
  const split = decoded.indexOf(':');
  if (split <= 0) return null;
  return { email: decoded.slice(0, split), password: decoded.slice(split + 1) };
}

export default {
  async fetch(request: Request, env: SaasCreatorAmbassadorAppEnv): Promise<Response> {
    return handleSaasCreatorAmbassadorAppRequest(request, env);
  },
};
