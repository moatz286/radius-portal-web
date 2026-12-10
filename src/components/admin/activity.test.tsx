import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderScreen } from '@/test/admin';
import { on, stubApi } from '@/test/render';
import { ActivityScreen } from './activity';

const entry = { id: 'a1', at: '2026-12-10T09:00:00Z', actor: 'u1', actorEmail: 'admin@isp.test', action: 'voucher.delete', entity: 'Voucher', entityId: 'abcdef12-0000', meta: { code: 'AB12', was: 'EXPIRED' } };

describe('activity log', () => {
  it('shows who did what, with the details on request', async () => {
    stubApi(on('GET', /audit-logs/, { body: { items: [entry], nextCursor: null } }));
    renderScreen(<ActivityScreen />);
    expect(await screen.findByText('voucher.delete')).toBeTruthy();
    expect(screen.getByText('admin@isp.test')).toBeTruthy();
    expect(screen.getByText(/"was": "EXPIRED"/)).toBeTruthy();
  });

  it('filters by the start of the action', async () => {
    const { calls } = stubApi(on('GET', /audit-logs/, { body: { items: [], nextCursor: null } }));
    renderScreen(<ActivityScreen />);
    await screen.findByText('Nothing recorded for these filters');
    fireEvent.change(screen.getByLabelText('Action'), { target: { value: 'voucher' } });
    await waitFor(() => expect(calls.some((c) => /action=voucher/.test(String(c.url)))).toBe(true));
  });
});
