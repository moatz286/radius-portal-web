import { writeFileSync } from 'node:fs';
import pg from 'pg';
import { stateFile, type State } from './state';

const API = process.env.E2E_API_URL ?? 'http://localhost:3100';
const PASSWORD = 'OwnerPass-12345';

async function call(path: string, init: { method?: string; token?: string; body?: unknown; headers?: Record<string, string> } = {}) {
  const res = await fetch(`${API}${path}`, {
    method: init.method ?? 'GET',
    headers: { 'content-type': 'application/json', ...(init.token ? { authorization: `Bearer ${init.token}` } : {}), ...init.headers },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

async function login(email: string, password: string) {
  const r = await call('/auth/login', { method: 'POST', body: { email, password } });
  if (r.status !== 200) throw new Error(`login ${email}: ${r.status} ${JSON.stringify(r.body)}`);
  return r.body.accessToken as string;
}

/**
 * Builds the world the tests share, with names made unique per run so the suite can be run again on the same database:
 * two platform owners (the first from the bootstrap call, the second from a copy of its password in the database), each with
 * one provider that has a package and an open invoice, and the first owner's bank account that providers pay into.
 */
export default async function globalSetup() {
  const run = Date.now().toString(36);
  const boot = process.env.E2E_BOOTSTRAP_TOKEN;
  const ownerEmail = process.env.E2E_OWNER_EMAIL ?? 'owner@e2e.local';
  if (boot) await call('/auth/bootstrap', { method: 'POST', headers: { 'x-bootstrap-token': boot }, body: { email: ownerEmail, password: PASSWORD } }); // 409 once one exists: fine
  const token = await login(ownerEmail, process.env.E2E_OWNER_PASSWORD ?? PASSWORD);

  const owner2Email = `owner2-${run}@e2e.local`;
  const db = new pg.Client({ connectionString: process.env.E2E_DATABASE_URL });
  await db.connect();
  await db.query(
    `INSERT INTO "User"(id, role, email, "passwordHash") SELECT gen_random_uuid(), 'SUPER_ADMIN', $1, "passwordHash" FROM "User" WHERE email = $2`,
    [owner2Email, ownerEmail],
  );
  await db.end();
  const token2 = await login(owner2Email, process.env.E2E_OWNER_PASSWORD ?? PASSWORD);

  const provider = async (who: string, ownerToken: string) => {
    const slug = `${who}-${run}`;
    const admin = { email: `admin@${slug}.e2e.local`, password: 'ProviderPass-12345' };
    const t = await call('/tenants', { method: 'POST', token: ownerToken, body: { slug, name: `${who} ISP ${run}`, admin } });
    if (t.status !== 201) throw new Error(`tenant ${slug}: ${t.status} ${JSON.stringify(t.body)}`);
    const b = await call(`/tenants/${t.body.id}/billing`, { method: 'PUT', token: ownerToken, body: { tier: 'BUSINESS', price: 475000 } });
    if (b.status !== 200) throw new Error(`billing ${slug}: ${b.status} ${JSON.stringify(b.body)}`);
    return { id: t.body.id as string, slug, name: t.body.name as string, ...admin };
  };
  const alpha = await provider('alpha', token);
  const beta = await provider('beta', token2);
  for (const t of [token, token2]) await call('/platform/account', { method: 'PUT', token: t, body: { bankName: 'Bank of Khartoum', accountName: 'Radius Platform Ltd', accountNumber: '1234567890' } });

  const state: State = {
    api: API,
    owner: { email: ownerEmail, password: process.env.E2E_OWNER_PASSWORD ?? PASSWORD, token },
    owner2: { email: owner2Email, password: process.env.E2E_OWNER_PASSWORD ?? PASSWORD, token: token2 },
    alpha,
    beta,
  };
  writeFileSync(stateFile, JSON.stringify(state));
}
