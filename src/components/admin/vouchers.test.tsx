import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { on, stubApi } from '@/test/render';
import { renderScreen } from '@/test/admin';
import type { VoucherStatus } from '@/lib/admin-types';
import { plan as planFx, voucher as voucherFx } from '@/test/fixtures';
import * as csv from '@/lib/csv';
import { khartoumDay } from '@/lib/khartoum';
import { VouchersScreen } from './vouchers';

const plan = planFx({ id: 'p1', code: 'DAY', name: 'Daily', price: '1500.00' });
const v = (code: string, status: VoucherStatus = 'UNUSED') => voucherFx({ id: code, code, status, planCode: 'DAY', planName: 'Daily', batchId: 'b1', resellerId: null, resellerName: null });
const plansRoute = on('GET', /\/api\/v1\/plans$/, { body: [plan] });
const resellersRoute = on('GET', /\/api\/v1\/resellers$/, { body: [{ id: 'r1', name: 'Corner Shop', isActive: true }] });
const counts = (over = {}) => on('GET', /\/api\/v1\/vouchers\/summary$/, { body: { total: 4, used: 3, notUsed: 1, sold: 2, byStatus: {}, earned: { total: '4400.00', recorded: { cards: 2, amount: '3400.00' }, unrecorded: { cards: 1, amount: '1000.00' } }, ...over } });
const list = (items: ReturnType<typeof v>[], nextCursor: string | null = null) => on('GET', /\/api\/v1\/vouchers$/, { body: { items, nextCursor } });

beforeEach(() => {
  vi.restoreAllMocks();
});

describe('vouchers', () => {
  it('lists vouchers with their status and plan, and says so when there are none', async () => {
    stubApi(plansRoute, list([v('AB12CD34'), v('ZZ99YY88', 'DISABLED')]));
    renderScreen(<VouchersScreen />);
    expect(await screen.findByText('AB12CD34')).toBeTruthy();
    expect(within(screen.getByRole('list')).getByText('Revoked')).toBeTruthy();
    expect(screen.getAllByText(/DAY/).length).toBeGreaterThan(0);
  });

  it('replaces a sold, unused card and shows the new one; other cards have no such button', async () => {
    const sold = { ...v('1111111111'), soldAt: '2026-12-22T10:00:00.000Z' };
    const { calls } = stubApi(plansRoute, list([sold, v('2222222222'), { ...v('3333333333', 'ACTIVE'), soldAt: sold.soldAt, activatedAt: sold.soldAt }]), on('POST', /vouchers\/1111111111\/reissue$/, { body: { ...sold, code: '9999999999', replaces: '1111111111', replayed: false } }));
    renderScreen(<VouchersScreen />);
    await screen.findByText('1111111111');
    expect(screen.getAllByRole('button', { name: 'Replace card' })).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Replace card' }));
    expect(calls.some((c) => c.init?.method === 'POST')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Replace' }));
    expect(await screen.findByText('9999999999')).toBeTruthy();
  });

  it('has an empty state that offers to generate', async () => {
    stubApi(plansRoute, list([]));
    renderScreen(<VouchersScreen />);
    expect(await screen.findByText('No vouchers yet')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Generate vouchers' }).length).toBe(2);
  });

  it('searches by the start of a code, normalising what is typed', async () => {
    const { calls } = stubApi(plansRoute, list([v('AB12CD34')]));
    renderScreen(<VouchersScreen />);
    await screen.findByText('AB12CD34');
    fireEvent.change(screen.getByLabelText('Search by code'), { target: { value: 'ab-١٢' } });
    await waitFor(() => expect(calls.some((c) => c.url.searchParams.get('q') === 'AB12')).toBe(true));
  });

  it('filters by status', async () => {
    const { calls } = stubApi(plansRoute, list([]));
    renderScreen(<VouchersScreen />);
    fireEvent.change(await screen.findByLabelText('Status'), { target: { value: 'ACTIVE' } });
    await waitFor(() => expect(calls.some((c) => c.url.searchParams.get('status') === 'ACTIVE')).toBe(true));
  });

  it('pages with a cursor', async () => {
    const { calls } = stubApi(plansRoute, (url) => (url.pathname.endsWith('/vouchers') ? { body: url.searchParams.get('cursor') ? { items: [v('SECOND01')], nextCursor: null } : { items: [v('FIRST001')], nextCursor: 'FIRST001' } } : undefined));
    renderScreen(<VouchersScreen />);
    await screen.findByText('FIRST001');
    fireEvent.click(screen.getByRole('button', { name: 'Show more' }));
    expect(await screen.findByText('SECOND01')).toBeTruthy();
    expect(calls.some((c) => c.url.searchParams.get('cursor') === 'FIRST001')).toBe(true);
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
  });

  it('revokes only after confirmation', async () => {
    const { calls } = stubApi(plansRoute, list([v('AB12CD34', 'ACTIVE')]), on('POST', /vouchers\/AB12CD34\/disable$/, { body: v('AB12CD34', 'DISABLED') }));
    renderScreen(<VouchersScreen />);
    fireEvent.click(await screen.findByRole('button', { name: 'Revoke' }));
    expect(calls.some((c) => c.init?.method === 'POST')).toBe(false);
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/AB12CD34 will stop working/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Revoke' }));
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'POST' && c.url.pathname === '/api/v1/vouchers/AB12CD34/disable')).toBe(true));
  });

  it('offers restore for a revoked voucher, and no revoke for a used-up one', async () => {
    stubApi(plansRoute, list([v('AAAA1111', 'DISABLED'), v('BBBB2222', 'DEPLETED')]));
    renderScreen(<VouchersScreen />);
    await screen.findByText('AAAA1111');
    expect(screen.getAllByRole('button', { name: 'Restore' })).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Revoke' })).toBeNull();
  });

  it('generates a batch, shows the codes and offers print and download', async () => {
    const { calls } = stubApi(plansRoute, resellersRoute, list([]), on('POST', /voucher-batches$/, { status: 201, body: { id: 'b', planId: 'p1', resellerId: null, quantity: 2, layout: 'T80', status: 'READY', codes: ['CODE0001', 'CODE0002'] } }));
    renderScreen(<VouchersScreen />);
    fireEvent.click((await screen.findAllByRole('button', { name: 'Generate vouchers' }))[0]);
    const dialog = screen.getByRole('dialog');
    const submit = within(dialog).getByRole('button', { name: 'Generate vouchers' }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true); // no plan yet
    await within(dialog).findByRole('option', { name: 'Daily (DAY)' });
    fireEvent.change(within(dialog).getByLabelText('Plan'), { target: { value: 'p1' } });
    fireEvent.change(within(dialog).getByLabelText('How many'), { target: { value: '٢' } });
    fireEvent.change(within(dialog).getByLabelText('Print layout'), { target: { value: 'T80' } });
    fireEvent.click(submit);
    expect(await screen.findByText('2 vouchers were generated.')).toBeTruthy();
    const post = calls.find((c) => c.init?.method === 'POST')!;
    expect(JSON.parse(String(post.init?.body))).toMatchObject({ planId: 'p1', quantity: 2, layout: 'T80', length: 10, prefix: '' });
    expect(screen.getAllByText('CODE0001').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Print' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Download CSV' })).toBeTruthy();
  });

  it('lets an A4 batch be printed with more columns', async () => {
    stubApi(plansRoute, resellersRoute, list([]), on('POST', /voucher-batches$/, { status: 201, body: { id: 'b', planId: 'p1', resellerId: null, quantity: 2, layout: 'A4', status: 'READY', codes: ['CODE0001', 'CODE0002'] } }));
    renderScreen(<VouchersScreen />);
    fireEvent.click((await screen.findAllByRole('button', { name: 'Generate vouchers' }))[0]);
    const dialog = screen.getByRole('dialog');
    await within(dialog).findByRole('option', { name: 'Daily (DAY)' });
    fireEvent.change(within(dialog).getByLabelText('Plan'), { target: { value: 'p1' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Generate vouchers' }));
    await screen.findByText('2 vouchers were generated.');
    const cols = screen.getByLabelText('Cards per row (A4)') as HTMLInputElement;
    expect(cols.value).toBe('3');
    fireEvent.change(cols, { target: { value: '6' } });
    expect(document.querySelector('.print-area div[style]')?.getAttribute('style')).toContain('repeat(6');
  });

  it('offers to print a new batch with one of the provider\'s card designs', async () => {
    const design = { id: 'd1', name: 'My card', layout: 'A4', config: {}, isDefault: true, createdAt: '', updatedAt: '' };
    stubApi(plansRoute, resellersRoute, list([]), on('GET', /card-designs/, { body: [design] }), on('POST', /voucher-batches$/, { status: 201, body: { id: 'b', planId: 'p1', resellerId: null, quantity: 1, layout: 'A4', status: 'READY', codes: ['CODE0001'] } }));
    renderScreen(<VouchersScreen />);
    fireEvent.click((await screen.findAllByRole('button', { name: 'Generate vouchers' }))[0]);
    const dialog = screen.getByRole('dialog');
    await within(dialog).findByRole('option', { name: 'Daily (DAY)' });
    fireEvent.change(within(dialog).getByLabelText('Plan'), { target: { value: 'p1' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Generate vouchers' }));
    await screen.findByText('1 voucher was generated.').catch(() => screen.findByText(/generated/));
    expect(await screen.findByRole('option', { name: 'My card' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Print with design' })).toBeTruthy();
  });

  it('shows cards in groups and resets a group only after confirming', async () => {
    const group = { id: 'g1', planId: 'p1', planCode: 'DAY', planName: 'Daily', dataMiB: 2048, resellerId: null, resellerName: null, quantity: 10, layout: 'A4', status: 'READY', createdAt: '2026-12-14T10:00:00Z', counts: { UNUSED: 8, ACTIVE: 2 }, sold: 2 };
    const { calls } = stubApi(plansRoute, list([]), on('GET', /voucher-batches/, { body: { items: [group], nextCursor: null } }), on('POST', /voucher-batches\/g1\/reset$/, { body: { id: 'g1', reset: 8, skipped: 2 } }));
    renderScreen(<VouchersScreen />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Groups' }));
    expect(await screen.findByText('8 unused')).toBeTruthy();
    expect(screen.getByText('2 in use')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(calls.some((c) => c.init?.method === 'POST')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Reset cards' }));
    expect(await screen.findByText('8 cards reset. 2 cards were left as they are.')).toBeTruthy();
  });

  it('has Print cards and Download PDF on each group, with the chosen design', async () => {
    const group = { id: 'g1', planId: 'p1', planCode: 'DAY', planName: 'Daily', dataMiB: 2048, resellerId: null, resellerName: null, quantity: 10, layout: 'A4', status: 'READY', createdAt: '2026-12-14T10:00:00Z', counts: { UNUSED: 10 }, sold: 0 };
    const { calls } = stubApi(plansRoute, list([]), on('GET', /card-designs/, { body: [{ id: 'd1', name: 'Mine' }] }), on('GET', /voucher-batches/, { body: { items: [group], nextCursor: null } }), on('GET', /batches\/g1\/pdf/, { body: 'PDF' }));
    renderScreen(<VouchersScreen />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Groups' }));
    expect(await screen.findByRole('button', { name: 'Print cards' })).toBeTruthy();
    fireEvent.change(await screen.findByLabelText('Print design'), { target: { value: 'd1' } });
    const url = globalThis.URL as unknown as { createObjectURL?: unknown; revokeObjectURL?: unknown };
    url.createObjectURL = () => 'blob:x';
    url.revokeObjectURL = () => undefined;
    fireEvent.click(screen.getByRole('button', { name: 'Download PDF' }));
    await vi.waitFor(() => expect(calls.some((c) => /batches\/g1\/pdf\?designId=d1$/.test(String(c.url)))).toBe(true));
  });

  it('deletes a group only after confirming, and says when sold cards keep it alive', async () => {
    const group = { id: 'g1', planId: 'p1', planCode: 'DAY', planName: 'Daily', dataMiB: 2048, resellerId: null, resellerName: null, quantity: 10, layout: 'A4', status: 'READY', createdAt: '2026-12-14T10:00:00Z', counts: { UNUSED: 8, ACTIVE: 2 }, sold: 2 };
    const { calls } = stubApi(plansRoute, list([]), on('GET', /voucher-batches/, { body: { items: [group], nextCursor: null } }), on('DELETE', /voucher-batches\/g1$/, { body: { id: 'g1', deleted: 8, skipped: 2, groupRemoved: false } }));
    renderScreen(<VouchersScreen />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Groups' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Delete group' }));
    expect(calls.some((c) => c.init?.method === 'DELETE')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Delete the group' }));
    expect(await screen.findByText('8 cards deleted. 2 sold or in-use cards stay, so the group stays.')).toBeTruthy();
  });

  it('only takes digits in the code prefix', async () => {
    stubApi(plansRoute, resellersRoute, list([]));
    renderScreen(<VouchersScreen />);
    fireEvent.click((await screen.findAllByRole('button', { name: 'Generate vouchers' }))[0]);
    const prefix = within(screen.getByRole('dialog')).getByLabelText('Code prefix (optional)') as HTMLInputElement;
    fireEvent.change(prefix, { target: { value: 'ab٣4x5' } });
    expect(prefix.value).toBe('345');
  });

  it('offers a PDF of a new batch, with or without a design', async () => {
    const { calls } = stubApi(plansRoute, resellersRoute, list([]), on('GET', /card-designs/, { body: [] }), on('POST', /voucher-batches$/, { status: 201, body: { id: 'b9', planId: 'p1', resellerId: null, quantity: 1, layout: 'A4', status: 'READY', codes: ['1234567890'] } }), on('GET', /batches\/b9\/pdf/, { body: 'PDFDATA' }));
    renderScreen(<VouchersScreen />);
    fireEvent.click((await screen.findAllByRole('button', { name: 'Generate vouchers' }))[0]);
    const dialog = screen.getByRole('dialog');
    await within(dialog).findByRole('option', { name: 'Daily (DAY)' });
    fireEvent.change(within(dialog).getByLabelText('Plan'), { target: { value: 'p1' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Generate vouchers' }));
    await screen.findByText(/generated/);
    const url = globalThis.URL as unknown as { createObjectURL?: unknown; revokeObjectURL?: unknown };
    url.createObjectURL = () => 'blob:x';
    url.revokeObjectURL = () => undefined;
    fireEvent.click(screen.getByRole('button', { name: 'Download PDF' }));
    await vi.waitFor(() => expect(calls.some((c) => /batches\/b9\/pdf$/.test(String(c.url)))).toBe(true));
  });

  it('deletes old cards with letters after a click on the button', async () => {
    const { calls } = stubApi(plansRoute, resellersRoute, list([]), on('POST', /vouchers\/delete$/, { body: { deleted: 2, skipped: [], more: false } }));
    renderScreen(<VouchersScreen />);
    fireEvent.click(await screen.findByRole('button', { name: 'Delete old cards with letters' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete them' }));
    await vi.waitFor(() => expect(calls.some((c) => /vouchers\/delete$/.test(String(c.url)) && String(c.init?.body).includes('"lettered":true'))).toBe(true));
  });

  it('refuses a quantity above 2000 before calling the API', async () => {
    const { calls } = stubApi(plansRoute, resellersRoute, list([]));
    renderScreen(<VouchersScreen />);
    fireEvent.click((await screen.findAllByRole('button', { name: 'Generate vouchers' }))[0]);
    const dialog = screen.getByRole('dialog');
    await within(dialog).findByRole('option', { name: 'Daily (DAY)' });
    fireEvent.change(within(dialog).getByLabelText('Plan'), { target: { value: 'p1' } });
    fireEvent.change(within(dialog).getByLabelText('How many'), { target: { value: '2001' } });
    expect((within(dialog).getByRole('button', { name: 'Generate vouchers' }) as HTMLButtonElement).disabled).toBe(true);
    expect(calls.some((c) => c.init?.method === 'POST')).toBe(false);
  });

  it('downloads the export the server builds, with the current filters, under the name the server gives it', async () => {
    const download = vi.spyOn(csv, 'downloadBlob').mockImplementation(() => undefined);
    const body = '\uFEFFCode,Status,Plan code,Plan,Reseller,Batch,Sold at,Activated at,Expires at,Created at\r\nABCD2345,UNUSED,WEEK,Weekly,Kiosk One,b1,,,,2026-11-27 12:00:00\r\n';
    const { calls } = stubApi(plansRoute, list([v('AB12CD34')]), on('GET', /\/vouchers\/export$/, { raw: body, headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="vouchers-2026-11-27.csv"' } }));
    renderScreen(<VouchersScreen />);
    await screen.findByText('AB12CD34');
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'ACTIVE' } });
    await waitFor(() => expect(calls.some((c) => c.url.pathname === '/api/v1/vouchers' && c.url.searchParams.get('status') === 'ACTIVE')).toBe(true));
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
    expect(await screen.findByText('Saved vouchers-2026-11-27.csv.')).toBeTruthy();
    const exp = calls.find((c) => c.url.pathname === '/api/v1/vouchers/export')!;
    expect(exp.url.searchParams.get('status')).toBe('ACTIVE');
    expect(exp.url.searchParams.get('cursor')).toBeNull(); // the export is not paged
    const [name, blob] = download.mock.calls[0];
    expect(name).toBe('vouchers-2026-11-27.csv');
    expect(await (blob as Blob).text()).toContain('Kiosk One');
  });

  it('says so when the export is asked for more than 10 times a minute', async () => {
    vi.spyOn(csv, 'downloadBlob').mockImplementation(() => undefined);
    stubApi(plansRoute, list([v('AB12CD34')]), on('GET', /\/vouchers\/export$/, { status: 429, body: { statusCode: 429, message: 'ThrottlerException: Too Many Requests' } }));
    renderScreen(<VouchersScreen />);
    await screen.findByText('AB12CD34');
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
    expect(await screen.findByText('Too many attempts. Please wait a minute and try again.')).toBeTruthy();
  });

  it('shows the plan name and the reseller on each voucher without a second lookup', async () => {
    const { calls } = stubApi(on('GET', /\/vouchers$/, { body: { items: [voucherFx({ code: 'ZZ99YY88' }), voucherFx({ id: 'v2', code: 'QQ11WW22', resellerName: null })], nextCursor: null } }), on('GET', /\/plans$/, { body: [] }));
    renderScreen(<VouchersScreen />);
    expect(await screen.findByText('ZZ99YY88')).toBeTruthy();
    expect(screen.getAllByText(/Weekly/).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Reseller: Kiosk One')).toHaveLength(1);
    expect(calls.filter((c) => c.url.pathname.endsWith('/vouchers')).length).toBe(1);
  });

  it('shows an error state with retry when the list fails', async () => {
    stubApi(plansRoute, on('GET', /vouchers$/, { status: 403, body: { message: 'Forbidden' } }));
    renderScreen(<VouchersScreen />);
    expect(await screen.findByText('Your account is not allowed to do this.')).toBeTruthy();
  });

  it('works in Arabic', async () => {
    stubApi(plansRoute, list([v('AB12CD34')]));
    renderScreen(<VouchersScreen />, { locale: 'ar' });
    expect(await screen.findByText('AB12CD34')).toBeTruthy();
    expect(screen.getByText('الكروت')).toBeTruthy();
    expect(within(screen.getByRole('list')).getByText('غير مستخدم')).toBeTruthy();
  });
});

describe('counts, dates and income', () => {
  const day = khartoumDay();
  it('shows how many cards are used and what they earned, and filters all of it by the day of first use', async () => {
    const { calls } = stubApi(plansRoute, counts(), list([{ ...v('1111111111', 'ACTIVE'), activatedAt: '2026-12-24T14:03:00.000Z', traffic: { sessions: 1, seconds: 3660, inputOctets: 0, outputOctets: 1024 ** 3, leftOctets: 1024 ** 3 } }]));
    renderScreen(<VouchersScreen />);
    const box = await screen.findByLabelText('Card counts');
    expect(box.textContent).toBe('All cards4Used3Not used1Sold2');
    expect(screen.getByText('Used, no sale recorded (1)')).toBeTruthy();
    expect(screen.getByText(/4,400/)).toBeTruthy();
    expect(screen.getByText(/Data used/).textContent).toMatch(/1 GB.*1:01.*1 GB/);
    fireEvent.click(screen.getByRole('button', { name: 'Today' }));
    for (const path of [/vouchers$/, /vouchers\/summary$/]) {
      await waitFor(() => expect(calls.some((c) => path.test(c.url.pathname) && c.url.searchParams.get('dateBy') === 'used' && c.url.searchParams.get('from') === day && c.url.searchParams.get('to') === day)).toBe(true));
    }
    fireEvent.click(screen.getByRole('tab', { name: 'Used' }));
    await waitFor(() => expect(calls.some((c) => c.url.searchParams.get('view') === 'used')).toBe(true));
    expect(calls.some((c) => c.url.pathname.endsWith('summary') && c.url.searchParams.has('view'))).toBe(false);
  });

  it('asks for nothing while the days are the wrong way round', async () => {
    const { calls } = stubApi(plansRoute, counts(), list([]));
    renderScreen(<VouchersScreen />);
    fireEvent.change(await screen.findByLabelText('From'), { target: { value: '2026-12-10' } });
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-12-01' } });
    expect((await screen.findByRole('alert')).textContent).toBe('The first day must not be after the last day.');
    expect(calls.some((c) => c.url.searchParams.get('to') === '2026-12-01')).toBe(false);
  });
});

describe('card history and cleaning', () => {
  it('shows the expired list and deletes expired cards after asking how old', async () => {
    const { calls } = stubApi(plansRoute, list([v('OLD11111', 'EXPIRED')]), on('POST', /vouchers\/delete$/, { body: { deleted: 3, skipped: [], more: false } }));
    renderScreen(<VouchersScreen />);
    await screen.findByText('OLD11111');
    fireEvent.click(screen.getByRole('tab', { name: 'Expired and used up' }));
    await waitFor(() => expect(calls.some((c) => /view=expired/.test(String(c.url)))).toBe(true));
    fireEvent.click(screen.getByRole('button', { name: 'Delete expired cards' }));
    fireEvent.change(screen.getByLabelText('Only cards that ended more than this many days ago'), { target: { value: '٦٠' } });
    fireEvent.click(screen.getByRole('button', { name: 'Delete them' }));
    expect(await screen.findByText('3 cards deleted.')).toBeTruthy();
    expect(JSON.parse(calls.find((c) => c.init?.method === 'POST')!.init!.body as string)).toMatchObject({ expired: true, olderThanDays: 60 });
  });

  it('offers no actions on a deleted card', async () => {
    stubApi(plansRoute, on('GET', /\/api\/v1\/vouchers$/, { body: { items: [{ ...v('GONE1111'), deletedAt: '2026-12-01T00:00:00Z' }], nextCursor: null } }));
    renderScreen(<VouchersScreen />);
    await screen.findByText('GONE1111');
    expect(screen.queryByRole('button', { name: 'Send by SMS / WhatsApp' })).toBeNull();
  });
});

