export type VyralTokenResult = {
  accessToken: string;
  scope: string;
  orgId: string;
  installId: string;
  expiresIn: number;
};

export function vyralOrigin(host: string): string {
  return host.replace(/\/$/, '');
}

export function authorizeUrl(host: string, input: { clientId: string; redirectUri: string; state: string }): string {
  const url = new URL('/oauth/authorize', vyralOrigin(host));
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('client_id', input.clientId);
  url.searchParams.set('redirect_uri', input.redirectUri);
  url.searchParams.set('scope', 'write');
  url.searchParams.set('state', input.state);
  return url.toString();
}

export async function exchangeAuthorizationCode(
  host: string,
  input: { code: string; redirectUri: string; clientId: string; clientSecret: string },
  fetchImpl: typeof fetch,
): Promise<VyralTokenResult> {
  const response = await fetchImpl(`${vyralOrigin(host)}/api/platform/oauth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      grant_type: 'authorization_code',
      code: input.code,
      redirect_uri: input.redirectUri,
      client_id: input.clientId,
      client_secret: input.clientSecret,
    }),
  });
  const body = await response.json() as {
    access_token?: unknown;
    scope?: unknown;
    org_id?: unknown;
    install_id?: unknown;
    expires_in?: unknown;
  };
  if (!response.ok || typeof body.access_token !== 'string' || typeof body.org_id !== 'string' || typeof body.install_id !== 'string') {
    throw new Error(`Vyral rejected the token exchange (HTTP ${response.status}).`);
  }
  return {
    accessToken: body.access_token,
    scope: typeof body.scope === 'string' ? body.scope : '',
    orgId: body.org_id,
    installId: body.install_id,
    expiresIn: typeof body.expires_in === 'number' ? body.expires_in : 0,
  };
}

export async function readVyralOrganization(
  host: string,
  accessToken: string,
  fetchImpl: typeof fetch,
): Promise<{ orgId: string; name: string }> {
  const response = await fetchImpl(`${vyralOrigin(host)}/api/platform/v1/org`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const body = await response.json() as { orgId?: unknown; name?: unknown };
  if (!response.ok || typeof body.orgId !== 'string') {
    throw new Error(`Vyral rejected the organization read (HTTP ${response.status}).`);
  }
  return { orgId: body.orgId, name: typeof body.name === 'string' ? body.name : '' };
}

export type VyralWebhookStatus = {
  registered: boolean;
  url: string | null;
  events: string[];
  signingSecret: string | null;
  installId: string | null;
  newCreatorApprovalMode: 'PLATFORM' | 'DASHBOARD';
  deliveriesEnabled: boolean;
};

export async function registerVyralWebhook(
  host: string,
  accessToken: string,
  webhookUrl: string,
  fetchImpl: typeof fetch,
): Promise<{ signingSecret: string; webhookId: string; status: number; body: string }> {
  const response = await fetchImpl(`${vyralOrigin(host)}/api/platform/v1/webhooks`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ url: webhookUrl, events: ['partnership_request.created'] }),
  });
  const text = await response.text();
  let parsed: { signingSecret?: unknown; installId?: unknown } = {};
  try {
    parsed = JSON.parse(text) as typeof parsed;
  } catch {
    parsed = {};
  }
  if (!response.ok || typeof parsed.signingSecret !== 'string') {
    throw new Error(`Vyral rejected the webhook registration (HTTP ${response.status}).`);
  }
  const webhookId = typeof parsed.installId === 'string' ? parsed.installId : '';
  return { signingSecret: parsed.signingSecret, webhookId, status: response.status, body: text };
}

export async function readVyralWebhookStatus(
  host: string,
  accessToken: string,
  fetchImpl: typeof fetch,
): Promise<VyralWebhookStatus> {
  const [webhookResponse, modeResponse] = await Promise.all([
    fetchImpl(`${vyralOrigin(host)}/api/platform/v1/webhooks`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${accessToken}` },
    }),
    fetchImpl(`${vyralOrigin(host)}/api/platform/v1/partnership-approval-mode`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${accessToken}` },
    }),
  ]);

  let webhook: {
    url?: unknown;
    events?: unknown;
    signingSecret?: unknown;
    installId?: unknown;
    newCreatorApprovalMode?: unknown;
  } = {};
  if (webhookResponse.ok) {
    try {
      webhook = (await webhookResponse.json()) as typeof webhook;
    } catch {
      webhook = {};
    }
  }

  let mode: { newCreatorApprovalMode?: unknown; webhookRegistered?: unknown } = {};
  if (modeResponse.ok) {
    try {
      mode = (await modeResponse.json()) as typeof mode;
    } catch {
      mode = {};
    }
  }

  const registered =
    webhookResponse.ok &&
    typeof webhook.url === 'string' &&
    typeof webhook.signingSecret === 'string';
  const approvalMode =
    mode.newCreatorApprovalMode === 'PLATFORM' || webhook.newCreatorApprovalMode === 'PLATFORM'
      ? 'PLATFORM'
      : 'DASHBOARD';
  const events = Array.isArray(webhook.events)
    ? webhook.events.filter((event): event is string => typeof event === 'string')
    : [];

  return {
    registered,
    url: registered && typeof webhook.url === 'string' ? webhook.url : null,
    events,
    signingSecret: registered && typeof webhook.signingSecret === 'string' ? webhook.signingSecret : null,
    installId: typeof webhook.installId === 'string' ? webhook.installId : null,
    newCreatorApprovalMode: approvalMode,
    deliveriesEnabled: registered && approvalMode === 'PLATFORM',
  };
}

export async function setVyralPartnershipApprovalMode(
  host: string,
  accessToken: string,
  newCreatorApprovalMode: 'PLATFORM' | 'DASHBOARD',
  fetchImpl: typeof fetch,
): Promise<void> {
  const response = await fetchImpl(`${vyralOrigin(host)}/api/platform/v1/partnership-approval-mode`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ newCreatorApprovalMode }),
  });
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 400);
    throw new Error(
      `Vyral rejected approval mode ${newCreatorApprovalMode} (HTTP ${response.status})${detail ? `: ${detail}` : ''}`,
    );
  }
}

export async function sendPartnershipDecision(
  host: string,
  accessToken: string,
  requestId: string,
  action: 'approve' | 'reject',
  fetchImpl: typeof fetch,
): Promise<{ status: number; body: string; method: string; path: string; requestBody: string }> {
  const path = '/api/platform/v1/partnership-requests/status';
  const requestBody = JSON.stringify({ requestId, action });
  const response = await fetchImpl(`${vyralOrigin(host)}${path}`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: requestBody,
    signal: AbortSignal.timeout(7_000),
  });
  return {
    status: response.status,
    body: (await response.text()).slice(0, 4000),
    method: 'PUT',
    path,
    requestBody,
  };
}

export async function revokeVyralToken(
  host: string,
  input: { token: string; clientId: string; clientSecret: string },
  fetchImpl: typeof fetch,
): Promise<void> {
  await fetchImpl(`${vyralOrigin(host)}/api/platform/oauth/revoke`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      token: input.token,
      client_id: input.clientId,
      client_secret: input.clientSecret,
    }),
  });
}
