export const APPLICATION_STATUSES = ['Pending', 'Approved', 'Waitlisted', 'Rejected'] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export type Application = {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  country: string;
  instagramHandle: string;
  instagramFollowers: number;
  tiktokHandle: string;
  youtubeChannel: string;
  website: string;
  contentCategory: string;
  status: ApplicationStatus;
  adminNotes: string;
  reviewedAt: string;
  createdAt: string;
  updatedAt: string;
};

export type NewApplication = Omit<Application, 'id' | 'status' | 'adminNotes' | 'reviewedAt' | 'createdAt' | 'updatedAt'>;

export type AuditEntry = {
  id: string;
  applicationId: string;
  adminEmail: string;
  previousStatus: string;
  newStatus: string;
  note: string;
  createdAt: string;
};

export type PartnershipRequest = {
  id: string;
  vyralRequestId: string;
  eventType: string;
  instagramUsername: string | null;
  creatorEmail: string | null;
  vyralStatus: string | null;
  rawPayload: string;
  receivedAt: string;
  processingState: string;
  applicationId: string | null;
  decisionMethod: string;
  decisionPath: string;
  decisionBody: string;
  decisionResponse: string;
  decisionHttpStatus: number | null;
  decisionSentAt: string;
};

export type VyralCredentials = { clientId: string; clientSecret: string };

export type VyralInstall = {
  accessToken: string;
  orgId: string;
  orgName: string;
  installId: string;
  scope: string;
  tokenExpiresAt: string;
  connectedAt: string;
  active: boolean;
  webhookId: string;
  webhookUrl: string;
  signingSecret: string;
  webhookRegisteredAt: string;
};

export type ApplicationFilter = {
  search: string;
  status: string;
  country: string;
};

export type Store = {
  findAdmin(email: string): Promise<{ email: string; passwordHash: string; role: string } | null>;
  insertAdmin(email: string, passwordHash: string): Promise<void>;
  insertApplication(row: NewApplication & { id: string; createdAt: string }): Promise<void>;
  listApplications(filter: ApplicationFilter): Promise<Application[]>;
  countByStatus(): Promise<Record<ApplicationStatus | 'total', number>>;
  getApplication(id: string): Promise<Application | null>;
  findApplicationByEmail(email: string): Promise<Application | null>;
  findApplicationByHandle(handle: string): Promise<Application | null>;
  updateApplication(
    id: string,
    input: { status: ApplicationStatus; adminNotes: string; reviewedAt: string; updatedAt: string },
  ): Promise<void>;
  deleteApplication(id: string): Promise<void>;
  addAudit(entry: AuditEntry): Promise<void>;
  listAudit(applicationId: string): Promise<AuditEntry[]>;
  getCredentials(): Promise<VyralCredentials | null>;
  saveCredentials(credentials: VyralCredentials): Promise<void>;
  clearCredentials(): Promise<void>;
  getInstall(): Promise<VyralInstall | null>;
  saveInstall(install: VyralInstall): Promise<void>;
  clearInstall(): Promise<void>;
  putOAuthState(state: string, adminEmail: string, expiresAt: string): Promise<void>;
  consumeOAuthState(state: string, now: string): Promise<string | null>;
  insertPartnershipRequest(row: PartnershipRequest): Promise<boolean>;
  getPartnershipRequestByVyralId(vyralRequestId: string): Promise<PartnershipRequest | null>;
  listPartnershipRequests(): Promise<PartnershipRequest[]>;
  updatePartnershipRequest(row: PartnershipRequest): Promise<void>;
  deletePartnershipRequest(id: string): Promise<void>;
  listOpenRequestsForApplication(applicationId: string): Promise<PartnershipRequest[]>;
};

type D1Prepared = {
  bind(...values: unknown[]): D1Prepared;
  all<T>(): Promise<{ results?: T[] }>;
  first<T>(): Promise<T | null>;
  run(): Promise<unknown>;
};

export type D1Database = {
  prepare(query: string): D1Prepared;
};

function applicationFromRow(row: Record<string, unknown>): Application {
  return {
    id: String(row.id),
    fullName: String(row.full_name),
    email: String(row.email),
    phone: String(row.phone),
    country: String(row.country),
    instagramHandle: String(row.instagram_handle),
    instagramFollowers: Number(row.instagram_followers),
    tiktokHandle: String(row.tiktok_handle ?? ''),
    youtubeChannel: String(row.youtube_channel ?? ''),
    website: String(row.website ?? ''),
    contentCategory: String(row.content_category),
    status: String(row.status) as ApplicationStatus,
    adminNotes: String(row.admin_notes ?? ''),
    reviewedAt: String(row.reviewed_at ?? ''),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function requestFromRow(row: Record<string, unknown>): PartnershipRequest {
  return {
    id: String(row.id),
    vyralRequestId: String(row.vyral_request_id),
    eventType: String(row.event_type),
    instagramUsername: row.instagram_username == null ? null : String(row.instagram_username),
    creatorEmail: row.creator_email == null ? null : String(row.creator_email),
    vyralStatus: row.vyral_status == null ? null : String(row.vyral_status),
    rawPayload: String(row.raw_payload),
    receivedAt: String(row.received_at),
    processingState: String(row.processing_state),
    applicationId: row.application_id == null ? null : String(row.application_id),
    decisionMethod: String(row.decision_method ?? ''),
    decisionPath: String(row.decision_path ?? ''),
    decisionBody: String(row.decision_body ?? ''),
    decisionResponse: String(row.decision_response ?? ''),
    decisionHttpStatus: row.decision_http_status == null ? null : Number(row.decision_http_status),
    decisionSentAt: String(row.decision_sent_at ?? ''),
  };
}

function installFromRow(row: Record<string, unknown> | null): VyralInstall | null {
  if (!row) {
    return null;
  }
  return {
    accessToken: String(row.access_token),
    orgId: String(row.org_id),
    orgName: String(row.org_name),
    installId: String(row.install_id),
    scope: String(row.scope),
    tokenExpiresAt: String(row.token_expires_at),
    connectedAt: String(row.connected_at),
    active: Number(row.active) === 1,
    webhookId: String(row.webhook_id ?? ''),
    webhookUrl: String(row.webhook_url ?? ''),
    signingSecret: String(row.signing_secret ?? ''),
    webhookRegisteredAt: String(row.webhook_registered_at ?? ''),
  };
}

export class D1Store implements Store {
  constructor(private readonly db: D1Database) {}

  private async first<T>(query: string, ...values: unknown[]): Promise<T | null> {
    const row = await this.db.prepare(query).bind(...values).first<T>();
    return row ?? null;
  }

  async findAdmin(email: string) {
    const row = await this.first<{ email: string; password_hash: string; role: string }>(
      'SELECT email, password_hash, role FROM user_roles WHERE email = ?',
      email,
    );
    if (!row) return null;
    return { email: row.email, passwordHash: row.password_hash, role: row.role };
  }

  async insertAdmin(email: string, passwordHash: string) {
    await this.db.prepare(
      'INSERT INTO user_roles (email, password_hash, role) VALUES (?, ?, ?)',
    ).bind(email, passwordHash, 'admin').run();
  }

  async insertApplication(row: NewApplication & { id: string; createdAt: string }) {
    await this.db.prepare(
      `INSERT INTO affiliate_applications (
        id, full_name, email, phone, country, instagram_handle, instagram_followers,
        tiktok_handle, youtube_channel, website, content_category, status, admin_notes,
        reviewed_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', '', '', ?, ?)`,
    ).bind(
      row.id, row.fullName, row.email, row.phone, row.country, row.instagramHandle,
      row.instagramFollowers, row.tiktokHandle, row.youtubeChannel, row.website,
      row.contentCategory, row.createdAt, row.createdAt,
    ).run();
  }

  async listApplications(filter: ApplicationFilter) {
    const rows = await this.db.prepare(
      'SELECT * FROM affiliate_applications ORDER BY created_at DESC',
    ).all<Record<string, unknown>>();
    return (rows.results ?? []).map(applicationFromRow).filter((row) => matchesFilter(row, filter));
  }

  async countByStatus() {
    const rows = await this.listApplications({ search: '', status: '', country: '' });
    return countStatuses(rows);
  }

  async getApplication(id: string) {
    const row = await this.first<Record<string, unknown>>(
      'SELECT * FROM affiliate_applications WHERE id = ?',
      id,
    );
    return row ? applicationFromRow(row) : null;
  }

  async findApplicationByEmail(email: string) {
    const row = await this.first<Record<string, unknown>>(
      'SELECT * FROM affiliate_applications WHERE email = ?',
      email,
    );
    return row ? applicationFromRow(row) : null;
  }

  async findApplicationByHandle(handle: string) {
    const rows = await this.listApplications({ search: '', status: '', country: '' });
    return rows.find((row) => normalizeHandle(row.instagramHandle) === handle) ?? null;
  }

  async updateApplication(id: string, input: { status: ApplicationStatus; adminNotes: string; reviewedAt: string; updatedAt: string }) {
    await this.db.prepare(
      `UPDATE affiliate_applications
       SET status = ?, admin_notes = ?, reviewed_at = ?, updated_at = ?
       WHERE id = ?`,
    ).bind(input.status, input.adminNotes, input.reviewedAt, input.updatedAt, id).run();
  }

  async deleteApplication(id: string) {
    await this.db.prepare('DELETE FROM application_audit_log WHERE application_id = ?').bind(id).run();
    await this.db.prepare('DELETE FROM affiliate_applications WHERE id = ?').bind(id).run();
  }

  async addAudit(entry: AuditEntry) {
    await this.db.prepare(
      `INSERT INTO application_audit_log
       (id, application_id, admin_email, previous_status, new_status, note, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).bind(entry.id, entry.applicationId, entry.adminEmail, entry.previousStatus, entry.newStatus, entry.note, entry.createdAt).run();
  }

  async listAudit(applicationId: string) {
    const rows = await this.db.prepare(
      'SELECT * FROM application_audit_log WHERE application_id = ? ORDER BY created_at DESC',
    ).bind(applicationId).all<Record<string, unknown>>();
    return (rows.results ?? []).map((row) => ({
      id: String(row.id),
      applicationId: String(row.application_id),
      adminEmail: String(row.admin_email),
      previousStatus: String(row.previous_status),
      newStatus: String(row.new_status),
      note: String(row.note),
      createdAt: String(row.created_at),
    }));
  }

  async getCredentials() {
    const row = await this.first<{ client_id: string; client_secret: string }>(
      'SELECT client_id, client_secret FROM vyral_app_credentials WHERE id = 1',
    );
    return row ? { clientId: row.client_id, clientSecret: row.client_secret } : null;
  }

  async saveCredentials(credentials: VyralCredentials) {
    await this.db.prepare(
      `INSERT INTO vyral_app_credentials (id, client_id, client_secret) VALUES (1, ?, ?)
       ON CONFLICT(id) DO UPDATE SET client_id = excluded.client_id, client_secret = excluded.client_secret`,
    ).bind(credentials.clientId, credentials.clientSecret).run();
  }

  async clearCredentials() {
    await this.db.prepare('DELETE FROM vyral_app_credentials WHERE id = 1').run();
  }

  async getInstall() {
    return installFromRow(await this.first<Record<string, unknown>>('SELECT * FROM vyral_installs WHERE id = 1'));
  }

  async saveInstall(install: VyralInstall) {
    await this.db.prepare(
      `INSERT INTO vyral_installs (
        id, access_token, org_id, org_name, install_id, scope, token_expires_at, connected_at, active,
        webhook_id, webhook_url, signing_secret, webhook_registered_at
      ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        access_token = excluded.access_token,
        org_id = excluded.org_id,
        org_name = excluded.org_name,
        install_id = excluded.install_id,
        scope = excluded.scope,
        token_expires_at = excluded.token_expires_at,
        connected_at = excluded.connected_at,
        active = excluded.active,
        webhook_id = excluded.webhook_id,
        webhook_url = excluded.webhook_url,
        signing_secret = excluded.signing_secret,
        webhook_registered_at = excluded.webhook_registered_at`,
    ).bind(
      install.accessToken, install.orgId, install.orgName, install.installId, install.scope,
      install.tokenExpiresAt, install.connectedAt, install.active ? 1 : 0, install.webhookId,
      install.webhookUrl, install.signingSecret, install.webhookRegisteredAt,
    ).run();
  }

  async clearInstall() {
    await this.db.prepare('DELETE FROM vyral_installs WHERE id = 1').run();
  }

  async putOAuthState(state: string, adminEmail: string, expiresAt: string) {
    await this.db.prepare(
      'INSERT INTO vyral_oauth_states (state, admin_email, expires_at, used) VALUES (?, ?, ?, 0)',
    ).bind(state, adminEmail, expiresAt).run();
  }

  async consumeOAuthState(state: string, now: string) {
    const row = await this.first<{ admin_email: string; expires_at: string; used: number }>(
      'SELECT admin_email, expires_at, used FROM vyral_oauth_states WHERE state = ?',
      state,
    );
    if (!row || row.used === 1 || row.expires_at < now) {
      return null;
    }
    await this.db.prepare('UPDATE vyral_oauth_states SET used = 1 WHERE state = ?').bind(state).run();
    return row.admin_email;
  }

  async insertPartnershipRequest(row: PartnershipRequest) {
    try {
      await this.db.prepare(
        `INSERT INTO vyral_partnership_requests (
          id, vyral_request_id, event_type, instagram_username, creator_email, vyral_status, raw_payload,
          received_at, processing_state, application_id, decision_method, decision_path, decision_body,
          decision_response, decision_http_status, decision_sent_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(
        row.id, row.vyralRequestId, row.eventType, row.instagramUsername, row.creatorEmail, row.vyralStatus,
        row.rawPayload, row.receivedAt, row.processingState, row.applicationId, row.decisionMethod,
        row.decisionPath, row.decisionBody, row.decisionResponse, row.decisionHttpStatus, row.decisionSentAt,
      ).run();
      return true;
    } catch {
      return false;
    }
  }

  async getPartnershipRequestByVyralId(vyralRequestId: string) {
    const row = await this.first<Record<string, unknown>>(
      'SELECT * FROM vyral_partnership_requests WHERE vyral_request_id = ?',
      vyralRequestId,
    );
    return row ? requestFromRow(row) : null;
  }

  async listPartnershipRequests() {
    const rows = await this.db.prepare(
      'SELECT * FROM vyral_partnership_requests ORDER BY received_at DESC',
    ).all<Record<string, unknown>>();
    return (rows.results ?? []).map(requestFromRow);
  }

  async updatePartnershipRequest(row: PartnershipRequest) {
    await this.db.prepare(
      `UPDATE vyral_partnership_requests SET
        processing_state = ?, application_id = ?, decision_method = ?, decision_path = ?,
        decision_body = ?, decision_response = ?, decision_http_status = ?, decision_sent_at = ?
       WHERE id = ?`,
    ).bind(
      row.processingState, row.applicationId, row.decisionMethod, row.decisionPath, row.decisionBody,
      row.decisionResponse, row.decisionHttpStatus, row.decisionSentAt, row.id,
    ).run();
  }

  async deletePartnershipRequest(id: string) {
    await this.db.prepare('DELETE FROM vyral_partnership_requests WHERE id = ?').bind(id).run();
  }

  async listOpenRequestsForApplication(applicationId: string) {
    const rows = await this.listPartnershipRequests();
    return rows.filter((row) => row.applicationId === applicationId && row.processingState === 'waiting');
  }
}

export class MemoryStore implements Store {
  private admins = new Map<string, { email: string; passwordHash: string; role: string }>();
  private applications: Application[] = [];
  private audits: AuditEntry[] = [];
  private credentials: VyralCredentials | null = null;
  private install: VyralInstall | null = null;
  private states = new Map<string, { adminEmail: string; expiresAt: string; used: boolean }>();
  private requests: PartnershipRequest[] = [];

  async findAdmin(email: string) {
    return this.admins.get(email) ?? null;
  }

  async insertAdmin(email: string, passwordHash: string) {
    this.admins.set(email, { email, passwordHash, role: 'admin' });
  }

  async insertApplication(row: NewApplication & { id: string; createdAt: string }) {
    if (this.applications.some((item) => item.email === row.email)) {
      throw new Error('UNIQUE');
    }
    this.applications.unshift({
      ...row,
      status: 'Pending',
      adminNotes: '',
      reviewedAt: '',
      updatedAt: row.createdAt,
    });
  }

  async listApplications(filter: ApplicationFilter) {
    return this.applications.filter((row) => matchesFilter(row, filter));
  }

  async countByStatus() {
    return countStatuses(this.applications);
  }

  async getApplication(id: string) {
    return this.applications.find((row) => row.id === id) ?? null;
  }

  async findApplicationByEmail(email: string) {
    return this.applications.find((row) => row.email === email) ?? null;
  }

  async findApplicationByHandle(handle: string) {
    return this.applications.find((row) => normalizeHandle(row.instagramHandle) === handle) ?? null;
  }

  async updateApplication(id: string, input: { status: ApplicationStatus; adminNotes: string; reviewedAt: string; updatedAt: string }) {
    const row = await this.getApplication(id);
    if (!row) return;
    row.status = input.status;
    row.adminNotes = input.adminNotes;
    row.reviewedAt = input.reviewedAt;
    row.updatedAt = input.updatedAt;
  }

  async deleteApplication(id: string) {
    this.audits = this.audits.filter((entry) => entry.applicationId !== id);
    this.applications = this.applications.filter((row) => row.id !== id);
  }

  async addAudit(entry: AuditEntry) {
    this.audits.unshift(entry);
  }

  async listAudit(applicationId: string) {
    return this.audits.filter((entry) => entry.applicationId === applicationId);
  }

  async getCredentials() {
    return this.credentials;
  }

  async saveCredentials(credentials: VyralCredentials) {
    this.credentials = credentials;
  }

  async clearCredentials() {
    this.credentials = null;
  }

  async getInstall() {
    return this.install;
  }

  async saveInstall(install: VyralInstall) {
    this.install = install;
  }

  async clearInstall() {
    this.install = null;
  }

  async putOAuthState(state: string, adminEmail: string, expiresAt: string) {
    this.states.set(state, { adminEmail, expiresAt, used: false });
  }

  async consumeOAuthState(state: string, now: string) {
    const row = this.states.get(state);
    if (!row || row.used || row.expiresAt < now) return null;
    row.used = true;
    return row.adminEmail;
  }

  async insertPartnershipRequest(row: PartnershipRequest) {
    if (this.requests.some((item) => item.vyralRequestId === row.vyralRequestId)) return false;
    this.requests.unshift(row);
    return true;
  }

  async getPartnershipRequestByVyralId(vyralRequestId: string) {
    return this.requests.find((row) => row.vyralRequestId === vyralRequestId) ?? null;
  }

  async listPartnershipRequests() {
    return [...this.requests].sort((left, right) => right.receivedAt.localeCompare(left.receivedAt));
  }

  async updatePartnershipRequest(row: PartnershipRequest) {
    const index = this.requests.findIndex((item) => item.id === row.id);
    if (index >= 0) this.requests[index] = row;
  }

  async deletePartnershipRequest(id: string) {
    this.requests = this.requests.filter((row) => row.id !== id);
  }

  async listOpenRequestsForApplication(applicationId: string) {
    return this.requests.filter((row) => row.applicationId === applicationId && row.processingState === 'waiting');
  }
}

export function normalizeHandle(value: string): string {
  return value.trim().replace(/^@+/, '').toLowerCase();
}

function matchesFilter(row: Application, filter: ApplicationFilter): boolean {
  if (filter.status && row.status !== filter.status) return false;
  if (filter.country && row.country !== filter.country) return false;
  const search = filter.search.trim().toLowerCase();
  if (!search) return true;
  return [row.fullName, row.email, row.instagramHandle, row.phone].some((value) => value.toLowerCase().includes(search));
}

function countStatuses(rows: Application[]): Record<ApplicationStatus | 'total', number> {
  const counts: Record<ApplicationStatus | 'total', number> = {
    total: rows.length,
    Pending: 0,
    Approved: 0,
    Waitlisted: 0,
    Rejected: 0,
  };
  for (const row of rows) counts[row.status] += 1;
  return counts;
}
