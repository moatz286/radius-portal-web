import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { LoginAttempt } from '@/lib/admin-types';
import { renderScreen } from '@/test/admin';
import { on, stubApi } from '@/test/render';
import { LoginsScreen } from './logins';

const no: LoginAttempt = { id: '2', username: 'ali.home', accepted: false, at: '2026-12-08T10:00:00Z', mac: 'AA:BB:CC:00:00:01', device: 'pppoe-in1', account: { kind: 'SUBSCRIBER', status: 'EXPIRED', planCode: 'HOME' }, reason: 'expired' };
const yes: LoginAttempt = { id: '1', username: 'ABC123', accepted: true, at: '2026-12-08T09:00:00Z', mac: null, device: null, account: null };

describe('login attempts', () => {
  it('lists attempts with what the name is now, and says when a name is nobody\'s', async () => {
    stubApi(on('GET', /logs\/logins/, { body: { items: [no, yes], nextCursor: null } }));
    renderScreen(<LoginsScreen />);
    expect(await screen.findByText('ali.home')).toBeTruthy();
    expect(screen.getByText('Customer · EXPIRED · plan HOME')).toBeTruthy();
    expect(screen.getByText('The time on this card or account has ended.')).toBeTruthy();
    expect(screen.getByText('This name belongs to no one.')).toBeTruthy();
  });

  it('asks only for rejected attempts when told to', async () => {
    const { calls } = stubApi(on('GET', /logs\/logins/, { body: { items: [], nextCursor: null } }));
    renderScreen(<LoginsScreen />);
    await screen.findByText('No attempts found');
    fireEvent.change(screen.getByLabelText('Result'), { target: { value: 'rejected' } });
    await waitFor(() => expect(calls.some((c) => String(c.url).includes('result=rejected'))).toBe(true));
  });
});
