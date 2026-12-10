import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { on, stubApi } from '@/test/render';
import { renderScreen } from '@/test/admin';
import { plan as planFx } from '@/test/fixtures';
import { splitCodes, VouchersScreen } from './vouchers';

describe('importing cards', () => {
  it('splits a pasted list or a spreadsheet column into codes', () => {
    expect(splitCodes('AB12CD34,\nZZ99YY88; qq11ww22   ')).toEqual(['AB12CD34', 'ZZ99YY88', 'qq11ww22']);
    expect(splitCodes('  ')).toEqual([]);
  });

  it('sends the codes with the chosen plan and lists what was skipped', async () => {
    const { calls } = stubApi(
      on('GET', /\/api\/v1\/plans$/, { body: [planFx({ id: 'p1', code: 'DAY', name: 'Daily', price: '1500.00' })] }),
      on('GET', /\/api\/v1\/resellers$/, { body: [] }),
      on('GET', /\/api\/v1\/vouchers$/, { body: { items: [], nextCursor: null } }),
      on('POST', /voucher-batches\/import$/, { body: { id: 'b1', imported: 1, skipped: [{ code: 'ZZ99YY88', reason: 'exists' }] } }),
    );
    renderScreen(<VouchersScreen />);
    fireEvent.click(await screen.findByRole('button', { name: 'Import cards' }));
    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByRole('option', { name: 'Daily' });
    fireEvent.change(within(dialog).getByLabelText('Plan'), { target: { value: 'p1' } });
    fireEvent.change(within(dialog).getByLabelText('Codes'), { target: { value: 'ab12cd34\nZZ99YY88' } });
    expect(within(dialog).getByText('2 codes found')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Import' }));
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'POST')).toBe(true));
    expect(JSON.parse(calls.find((c) => c.init?.method === 'POST')!.init!.body as string)).toMatchObject({ planId: 'p1', codes: ['ab12cd34', 'ZZ99YY88'] });
    expect(await screen.findByText(/ZZ99YY88 — /)).toBeTruthy();
  });
});
