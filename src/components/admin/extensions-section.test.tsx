import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderScreen } from '@/test/admin';
import { on, stubApi } from '@/test/render';
import { ExtensionsSection } from './extensions-section';

const ext = (status: string) => ({ id: 'x1', subscriberId: 's1', previousExpiresAt: null, extendedUntil: '2026-12-20T10:00:00Z', reason: 'Salary day', status, grantedBy: null, createdAt: '2026-12-10T10:00:00Z', closedAt: null });

describe('temporary extensions', () => {
  it('gives days with a reason', async () => {
    const { calls } = stubApi(on('GET', /subscriber-extensions/, { body: { items: [], nextCursor: null } }), on('POST', /subscribers\/s1\/extensions$/, { body: ext('ACTIVE') }));
    renderScreen(<ExtensionsSection id="s1" disabled={false} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Give days' }));
    fireEvent.change(screen.getByLabelText('Days (1 to 30)'), { target: { value: '٥' } });
    fireEvent.change(screen.getByLabelText('Reason (optional)'), { target: { value: 'Salary day' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Give days' }).at(-1)!);
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'POST')).toBe(true));
    expect(JSON.parse(calls.find((c) => c.init?.method === 'POST')!.init!.body as string)).toEqual({ days: 5, reason: 'Salary day' });
  });

  it('allows one open extension at a time and can cancel it', async () => {
    const { calls } = stubApi(on('GET', /subscriber-extensions/, { body: { items: [ext('ACTIVE')], nextCursor: null } }), on('POST', /extensions\/x1\/cancel$/, { body: ext('CANCELLED') }));
    renderScreen(<ExtensionsSection id="s1" disabled={false} />);
    await screen.findByText('Salary day');
    expect((screen.getByRole('button', { name: 'Give days' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel extension' }));
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'POST')).toBe(true));
  });

  it('is hidden when the user may not see it', async () => {
    stubApi(on('GET', /subscriber-extensions/, { status: 403, body: { message: 'Forbidden' } }));
    renderScreen(<ExtensionsSection id="s1" disabled={false} />);
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText('Free days before payment')).toBeNull();
  });
});
