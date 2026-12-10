import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { MessageLogItem, ReminderSettings, StaffRole, TenantUser } from '@/lib/admin-types';
import { renderScreen } from '@/test/admin';
import { on, stubApi } from '@/test/render';
import { RemindersCard } from './settings-reminders';
import { StaffRolesCard, UserRole } from './settings-roles';
import { CustomerAppCard, GroupsCard, SubscriberPolicyCard } from './settings-subscribers';

const body = (calls: { init?: RequestInit }[], method: string) => JSON.parse(calls.filter((c) => c.init?.method === method).at(-1)!.init!.body as string);

describe('subscriber policies', () => {
  const policy = { expiryHour: null, stopDebtors: { enabled: false, afterDays: 3 }, deleteExpired: { enabled: false, afterMonths: 3 } };
  it('saves what changed and shows how many customers it would affect', async () => {
    const { calls } = stubApi(
      on('GET', /settings\/subscribers$/, { body: policy }),
      on('PATCH', /settings\/subscribers$/, { body: { ...policy, stopDebtors: { enabled: true, afterDays: 5 }, preview: { wouldSuspend: 12, wouldDelete: 0 } } }),
    );
    renderScreen(<SubscriberPolicyCard />);
    fireEvent.click(await screen.findByLabelText('Suspend customers who owe money'));
    fireEvent.change(screen.getByLabelText('After how many days of debt'), { target: { value: '5' } });
    fireEvent.change(screen.getByLabelText('A period ends at'), { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Right now this would suspend 12 customers.')).toBeTruthy();
    expect(body(calls, 'PATCH')).toEqual({ expiryHour: 0, stopDebtors: { enabled: true, afterDays: 5 }, deleteExpired: { enabled: false, afterMonths: 3 } });
  });
  it('refuses a number out of range before asking the server', async () => {
    const { calls } = stubApi(on('GET', /settings\/subscribers$/, { body: policy }));
    renderScreen(<SubscriberPolicyCard />);
    fireEvent.change(await screen.findByLabelText('After how many days of debt'), { target: { value: '99' } });
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);
    expect(calls.some((c) => c.init?.method === 'PATCH')).toBe(false);
  });
});

describe('customer app', () => {
  it('switches it on and lets the provider choose what customers can do', async () => {
    const { calls } = stubApi(
      on('GET', /settings\/customer-app$/, { body: { enabled: false, viewUsage: true, viewLedger: true, renew: false, buyAddOns: false, changePassword: true } }),
      on('PATCH', /settings\/customer-app$/, { body: {} }),
    );
    renderScreen(<CustomerAppCard />);
    expect(screen.queryByLabelText('Renew from their balance')).toBeNull();
    fireEvent.click(await screen.findByLabelText('Let customers sign in'));
    fireEvent.click(screen.getByLabelText('Renew from their balance'));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'PATCH')).toBe(true));
    expect(body(calls, 'PATCH')).toMatchObject({ enabled: true, renew: true, buyAddOns: false });
  });
});

describe('customer reminders', () => {
  const settings = (over: Partial<ReminderSettings> = {}): ReminderSettings => ({
    enabled: false, provider: null, ready: false, countryCode: '249', webhook: { url: null, secretSet: false },
    twilio: { accountSid: null, from: null, channel: 'sms', authTokenSet: false },
    triggers: { expirySoon: { enabled: true, daysBefore: 3 }, expired: { enabled: true }, debtSuspended: { enabled: true } },
    templates: {}, defaultTemplates: { expirySoon: 'Default soon', expired: 'Default ended', debtSuspended: 'Default debt' }, placeholders: ['name', 'expiry'], cardTemplate: null, defaultCardTemplate: 'Card {code}', cardPlaceholders: ['plan', 'code'], ...over,
  });
  const msg = (over: Partial<MessageLogItem> = {}): MessageLogItem => ({
    id: 'm1', subscriberId: 's1', username: 'ali.home', phone: '+249912345678', kind: 'EXPIRY_SOON', status: 'SENT', body: 'Your plan ends soon', provider: 'webhook', error: null, attempts: 1, nextAttemptAt: null, createdAt: '2026-12-07T10:00:00Z', sentAt: '2026-12-07T10:00:01Z', ...over,
  });
  const log = (items: MessageLogItem[]) => on('GET', /\/api\/v1\/messages$/, { body: { items, nextCursor: null } });

  it('sets up a gateway, never shows the secret back, and switches reminders on', async () => {
    const { calls } = stubApi(on('GET', /settings\/reminders$/, { body: settings() }), on('PATCH', /settings\/reminders$/, { body: settings({ enabled: true, provider: 'webhook', ready: true }) }), log([]));
    renderScreen(<RemindersCard />);
    fireEvent.click(await screen.findByLabelText('Send reminders'));
    fireEvent.change(screen.getByLabelText('Gateway'), { target: { value: 'webhook' } });
    fireEvent.change(screen.getByLabelText('Gateway address'), { target: { value: 'https://sms.example.com/send' } });
    fireEvent.change(screen.getByLabelText('Gateway secret'), { target: { value: 'tok-123' } });
    fireEvent.change(screen.getByLabelText('Plan ending soon'), { target: { value: 'Hi {name}, ends {expiry}' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'PATCH')).toBe(true));
    const sent = body(calls, 'PATCH');
    expect(sent).toMatchObject({ enabled: true, provider: 'webhook', webhook: { url: 'https://sms.example.com/send', secret: 'tok-123' }, templates: { expirySoon: 'Hi {name}, ends {expiry}', expired: null, debtSuspended: null } });
    expect(await screen.findByText('Saved.')).toBeTruthy();
    expect((screen.getByLabelText('Gateway secret') as HTMLInputElement).value).toBe(''); // cleared after saving
  });

  it('keeps a saved secret when the field is left empty', async () => {
    const { calls } = stubApi(on('GET', /settings\/reminders$/, { body: settings({ provider: 'webhook', ready: true, webhook: { url: 'https://sms.example.com/send', secretSet: true } }) }), on('PATCH', /settings\/reminders$/, { body: settings() }), log([]));
    renderScreen(<RemindersCard />);
    expect(await screen.findByText('A secret is saved. Leave empty to keep it.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'PATCH')).toBe(true));
    expect(body(calls, 'PATCH').webhook).toEqual({ url: 'https://sms.example.com/send' });
  });

  it('sends a test message and reports a refusal with its reason', async () => {
    stubApi(
      on('GET', /settings\/reminders$/, { body: settings({ provider: 'webhook', ready: true, webhook: { url: 'https://x.test', secretSet: false } }) }),
      on('POST', /reminders\/test$/, { body: msg({ kind: 'TEST', status: 'FAILED', error: 'The gateway answered 401: bad token' }) }),
      log([]),
    );
    renderScreen(<RemindersCard />);
    fireEvent.change(await screen.findByLabelText('Phone number'), { target: { value: '0912345678' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send test' }));
    expect(await screen.findByText('The gateway did not accept the message.')).toBeTruthy();
    expect(screen.getByText('The gateway answered 401: bad token')).toBeTruthy();
  });

  it('lists the send log and retries a failed message', async () => {
    const { calls } = stubApi(
      on('GET', /settings\/reminders$/, { body: settings({ provider: 'webhook', ready: true }) }),
      log([msg(), msg({ id: 'm2', status: 'FAILED', error: 'The gateway answered 500', username: 'omar' })]),
      on('POST', /messages\/m2\/retry/, { body: msg({ id: 'm2', status: 'PENDING' }) }),
    );
    renderScreen(<RemindersCard />);
    expect(await screen.findByText('ali.home')).toBeTruthy();
    expect(screen.getByText('The gateway answered 500')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(calls.some((c) => c.url.pathname === '/api/v1/messages/m2/retry')).toBe(true));
  });

  it('works in Arabic', async () => {
    stubApi(on('GET', /settings\/reminders$/, { body: settings() }), log([]));
    renderScreen(<RemindersCard />, { locale: 'ar' });
    expect(await screen.findByLabelText('إرسال التذكيرات')).toBeTruthy();
  });
});

describe('staff roles', () => {
  const role: StaffRole = { id: 'r1', name: 'Cashier lead', description: null, permissions: ['subscribers.suspend'], users: 1 };
  const catalog = on('GET', /staff-roles\/permissions$/, { body: [{ key: 'subscribers.suspend', description: 'Disable and enable subscribers' }, { key: 'reports.view', description: 'x' }, { key: 'messaging.manage', description: 'y' }] });

  it('creates a role from the permissions the server offers', async () => {
    const { calls } = stubApi(on('GET', /staff-roles$/, { body: [role] }), catalog, on('POST', /staff-roles$/, { status: 201, body: role }));
    renderScreen(<StaffRolesCard />);
    expect(await screen.findByText('Cashier lead')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'New role' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Role name'), { target: { value: 'Reporter' } });
    fireEvent.click(await within(dialog).findByLabelText(/See the summary report/));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'POST')).toBe(true));
    expect(body(calls, 'POST')).toMatchObject({ name: 'Reporter', permissions: ['reports.view'] });
  });

  it('explains a role that is still in use', async () => {
    stubApi(on('GET', /staff-roles$/, { body: [role] }), on('DELETE', /staff-roles\/r1$/, { status: 409, body: { statusCode: 409, message: 'x', code: 'STAFF_ROLE_IN_USE' } }));
    renderScreen(<StaffRolesCard />);
    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('This role is still given to administrators. Move them to another role first.')).toBeTruthy();
  });

  it('gives an administrator a role, or takes it away', async () => {
    const user: TenantUser = { id: 'u9', email: 'lead@shop.test', role: 'TENANT_ADMIN', tenantId: 't1', resellerId: null, locale: 'en', isActive: true, lastLoginAt: null, staffRoleId: null };
    const { calls } = stubApi(on('GET', /staff-roles$/, { body: [role] }), on('PATCH', /users\/u9$/, { body: user }));
    renderScreen(<UserRole user={user} />);
    expect(await screen.findByText('Everything')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Change role' }));
    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByRole('option', { name: 'Cashier lead' });
    fireEvent.change(within(dialog).getByLabelText('Role'), { target: { value: 'r1' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'PATCH')).toBe(true));
    expect(body(calls, 'PATCH')).toEqual({ staffRoleId: 'r1' });
  });

  it('shows no role control for a seller', () => {
    stubApi(on('GET', /staff-roles$/, { body: [] }));
    renderScreen(<UserRole user={{ id: 'u8', email: 'c@x.test', role: 'RESELLER', tenantId: 't1', resellerId: 'r1', locale: 'en', isActive: true, lastLoginAt: null }} />);
    expect(screen.queryByRole('button', { name: 'Change role' })).toBeNull();
  });
});

describe('customer groups', () => {
  it('adds, renames and deletes a group', async () => {
    const group = { id: 'g1', name: 'North tower', notes: null, subscribers: 12 };
    const { calls } = stubApi(
      on('GET', /subscriber-groups$/, { body: [group] }),
      on('POST', /subscriber-groups$/, { status: 201, body: group }),
      on('PATCH', /subscriber-groups\/g1$/, { body: group }),
      on('DELETE', /subscriber-groups\/g1$/, { body: { deleted: true, released: 12 } }),
    );
    renderScreen(<GroupsCard />);
    expect(await screen.findByText('North tower')).toBeTruthy();
    expect(screen.getByText(/12 customers/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('New group'), { target: { value: 'South' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add group' }));
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'POST')).toBe(true));
    expect(body(calls, 'POST')).toMatchObject({ name: 'South' });
    fireEvent.click(screen.getByRole('button', { name: 'Rename' }));
    fireEvent.change(within(await screen.findByRole('dialog')).getByLabelText('Group name'), { target: { value: 'North' } });
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'PATCH')).toBe(true));
    expect(body(calls, 'PATCH')).toEqual({ name: 'North' });
    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'DELETE')).toBe(true));
  });
});
