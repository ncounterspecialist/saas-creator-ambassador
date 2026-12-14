import { vyralOrigin } from './invite-vyral.js';

type VyralFetch = typeof fetch;

async function readErrorDetail(response: Response): Promise<string> {
  const text = await response.text();
  try {
    const parsed = JSON.parse(text) as { error?: unknown; message?: unknown; details?: unknown };
    const parts = [parsed.error, parsed.message, parsed.details]
      .filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
      .map((value) => value.trim());
    if (parts.length > 0) return parts.join(' · ');
  } catch {
    // plain text / HTML body
  }
  const trimmed = text.trim();
  // Never surface HTML error pages (e.g. Next.js 404) into the sample UI.
  if (!trimmed || /<\/?[a-z][\s\S]*>/i.test(trimmed) || trimmed.startsWith('<!DOCTYPE')) {
    return `HTTP ${response.status}`;
  }
  return trimmed.length > 280 ? `${trimmed.slice(0, 277)}…` : trimmed;
}

async function platformJson<T>(
  host: string,
  accessToken: string,
  path: string,
  init: RequestInit,
  fetchImpl: VyralFetch,
): Promise<T> {
  const token = accessToken.trim();
  if (!token) {
    throw new Error('Connect Vyral before using this page.');
  }
  const response = await fetchImpl(`${vyralOrigin(host)}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init.headers ?? {}),
    },
  });
  if (!response.ok) {
    throw new Error(await readErrorDetail(response));
  }
  return (await response.json()) as T;
}

export type AffiliateLinkResult = {
  email?: string;
  affiliateCode: string;
  storeDomain?: string;
  /** OneLink tracker URL (`onelink.vyral.co.in/...`). */
  affiliateLink?: string;
  /** Public short URL for sharing (`https://vyral.co.in/p/...`). */
  shortLink?: string;
  created?: boolean;
};

export type AnalyticsSummary = {
  from: string;
  to: string;
  orderCount: number;
  salesAmount: number;
  commissionAmount: number;
  currency: string | null;
};

export type AnalyticsCreator = {
  creatorOrgId: string;
  email: string | null;
  orderCount: number;
  salesAmount: number;
  commissionAmount: number;
  currency: string | null;
};

export type BrandPayout = {
  orderId: string;
  saleAmount: number;
  commissionAmount: number;
  currency: string;
  processingTimestamp: number;
};

export type CreatorPayout = BrandPayout & {
  email: string;
  affiliateCode: string;
};

export type KycStatus = {
  email: string;
  hasBankDetails: boolean;
  bankAccountLast4: string | null;
  beneficiaryStatus: string | null;
  beneficiaryId: string | null;
};

export type BrandCreatorOrgResult = {
  email: string;
  creatorOrgId: string;
  created?: boolean;
};

export async function createBrandCreatorOrg(
  host: string,
  accessToken: string,
  email: string,
  fetchImpl: VyralFetch,
): Promise<BrandCreatorOrgResult> {
  return platformJson(host, accessToken, '/api/platform/v1/creators', {
    method: 'POST',
    body: JSON.stringify({ email }),
  }, fetchImpl);
}

export async function getBrandCreatorOrg(
  host: string,
  accessToken: string,
  email: string,
  fetchImpl: VyralFetch,
): Promise<BrandCreatorOrgResult> {
  const path = `/api/platform/v1/creators?email=${encodeURIComponent(email)}`;
  return platformJson(host, accessToken, path, { method: 'GET' }, fetchImpl);
}

export async function listBrandCreatorOrgs(
  host: string,
  accessToken: string,
  fetchImpl: VyralFetch,
): Promise<{ creators: BrandCreatorOrgResult[] }> {
  return platformJson(host, accessToken, '/api/platform/v1/creators/list', { method: 'GET' }, fetchImpl);
}

export type BrandSocialMediaPost = {
  email: string;
  creatorOrgId: string;
  mediaId: string;
  postUrl: string;
  storyPostedAt: number;
  affiliateCode: string;
};

export async function listBrandSocialMediaPosts(
  host: string,
  accessToken: string,
  fetchImpl: VyralFetch,
): Promise<{ posts: BrandSocialMediaPost[] }> {
  return platformJson(host, accessToken, '/api/platform/v1/social-media-posts', { method: 'GET' }, fetchImpl);
}

export async function createAffiliateLink(
  host: string,
  accessToken: string,
  email: string,
  fetchImpl: VyralFetch,
): Promise<AffiliateLinkResult> {
  return platformJson(host, accessToken, '/api/platform/v1/affiliate-links', {
    method: 'POST',
    body: JSON.stringify({ email }),
  }, fetchImpl);
}

export async function getAffiliateLink(
  host: string,
  accessToken: string,
  email: string,
  fetchImpl: VyralFetch,
): Promise<AffiliateLinkResult> {
  const path = `/api/platform/v1/affiliate-links?email=${encodeURIComponent(email)}`;
  return platformJson(host, accessToken, path, { method: 'GET' }, fetchImpl);
}

export async function getAnalyticsSummary(
  host: string,
  accessToken: string,
  from: string,
  to: string,
  fetchImpl: VyralFetch,
): Promise<AnalyticsSummary> {
  const path = `/api/platform/v1/analytics/summary?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
  return platformJson(host, accessToken, path, { method: 'GET' }, fetchImpl);
}

export async function getAnalyticsCreators(
  host: string,
  accessToken: string,
  from: string,
  to: string,
  fetchImpl: VyralFetch,
): Promise<{ from: string; to: string; creators: AnalyticsCreator[] }> {
  const path = `/api/platform/v1/analytics/creators?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
  return platformJson(host, accessToken, path, { method: 'GET' }, fetchImpl);
}

export type CreatorAnalyticsDetail = {
  from: string;
  to: string;
  email: string;
  creatorOrgId: string;
  affiliateCode: string | null;
  storeDomain: string;
  clickCount: number;
  orderCount: number;
  salesAmount: number;
  commissionAmount: number;
  currency: string | null;
};

export async function getCreatorAnalytics(
  host: string,
  accessToken: string,
  email: string,
  from: string,
  to: string,
  fetchImpl: VyralFetch,
): Promise<CreatorAnalyticsDetail> {
  const path = `/api/platform/v1/analytics/creator?email=${encodeURIComponent(email)}&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
  return platformJson(host, accessToken, path, { method: 'GET' }, fetchImpl);
}

export async function getBrandPayouts(
  host: string,
  accessToken: string,
  from: string,
  to: string,
  fetchImpl: VyralFetch,
): Promise<{ from: string; to: string; payouts: BrandPayout[] }> {
  const path = `/api/platform/v1/payouts?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
  return platformJson(host, accessToken, path, { method: 'GET' }, fetchImpl);
}

export async function getCreatorPayouts(
  host: string,
  accessToken: string,
  email: string,
  from: string,
  to: string,
  fetchImpl: VyralFetch,
): Promise<{ from: string; to: string; email: string; payouts: CreatorPayout[] }> {
  const path = `/api/platform/v1/creators/payouts?email=${encodeURIComponent(email)}&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
  return platformJson(host, accessToken, path, { method: 'GET' }, fetchImpl);
}

export async function getCreatorKyc(
  host: string,
  accessToken: string,
  email: string,
  fetchImpl: VyralFetch,
): Promise<KycStatus> {
  const path = `/api/platform/v1/creators/kyc?email=${encodeURIComponent(email)}`;
  return platformJson(host, accessToken, path, { method: 'GET' }, fetchImpl);
}

export async function registerCreatorKyc(
  host: string,
  accessToken: string,
  body: {
    email: string;
    bankName: string;
    accountNumber: string;
    ifscCode: string;
    accountHolderName: string;
    accountType: 'CURRENT' | 'SAVINGS';
  },
  fetchImpl: VyralFetch,
): Promise<KycStatus> {
  return platformJson(host, accessToken, '/api/platform/v1/creators/kyc', {
    method: 'POST',
    body: JSON.stringify(body),
  }, fetchImpl);
}

export type StoreOrderResult = {
  orderId: string;
  affiliateCode: string;
  amount: number;
  currency: string;
  commission: number;
  recorded: boolean;
};

export async function recordStoreOrder(
  host: string,
  accessToken: string,
  body: {
    orderId: string;
    amount: number;
    currency: string;
    status: 'paid' | 'refunded' | 'cancelled';
    affiliateCode: string;
    commission: number;
  },
  fetchImpl: VyralFetch,
): Promise<StoreOrderResult> {
  return platformJson(host, accessToken, '/api/platform/v1/store-orders', {
    method: 'POST',
    body: JSON.stringify(body),
  }, fetchImpl);
}

export type AmbassadorProgramResult = {
  programId: string;
  orgId: string;
  name: string;
  status: 'ACTIVE' | 'PAUSED';
  terms: string;
  drives: Array<'SUBSCRIPTION' | 'ONE_TIME_ORDER'>;
};

export async function getAmbassadorProgram(
  host: string,
  accessToken: string,
  fetchImpl: VyralFetch,
): Promise<AmbassadorProgramResult> {
  return platformJson(host, accessToken, '/api/platform/v1/ambassador-programs', { method: 'GET' }, fetchImpl);
}

export async function registerAmbassadorProgram(
  host: string,
  accessToken: string,
  body: {
    name: string;
    status: 'ACTIVE' | 'PAUSED';
    terms: string;
    drives: Array<'SUBSCRIPTION' | 'ONE_TIME_ORDER'>;
  },
  fetchImpl: VyralFetch,
): Promise<AmbassadorProgramResult> {
  return platformJson(host, accessToken, '/api/platform/v1/ambassador-programs', {
    method: 'POST',
    body: JSON.stringify(body),
  }, fetchImpl);
}
