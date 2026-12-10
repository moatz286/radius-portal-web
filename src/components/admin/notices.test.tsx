import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { renderScreen } from '@/test/admin';
import { on, stubApi } from '@/test/render';
import { NewsScreen, NoticeBanner } from './notices';

const n = { id: 'n1', title: 'Maintenance tonight', body: 'From 2 am', startsAt: null, endsAt: null, isActive: true, live: true, createdAt: '2026-12-10T00:00:00Z' };

beforeEach(() => window.localStorage.clear());

describe('platform notices', () => {
  it('shows a live notice and hides it for this user once they press Got it', async () => {
    stubApi(on('GET', /\/notices$/, { body: [n] }));
    renderScreen(<NoticeBanner userId="u1" />);
    expect(await screen.findByText('Maintenance tonight')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Got it' }));
    await waitFor(() => expect(screen.queryByText('Maintenance tonight')).toBeNull());
    expect(window.localStorage.getItem('rb_dismissed_notices:u1')).toContain('n1');
  });

  it('shows nothing when the notices cannot be read', async () => {
    stubApi(on('GET', /\/notices$/, { status: 500, body: { message: 'no' } }));
    renderScreen(<NoticeBanner userId="u1" />);
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('lets the owner post one', async () => {
    const { calls } = stubApi(on('GET', /platform\/notices$/, { body: [] }), on('POST', /platform\/notices$/, { body: n }));
    renderScreen(<NewsScreen />);
    await screen.findByText('No notices yet');
    fireEvent.click(screen.getAllByRole('button', { name: 'New notice' })[0]!);
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Maintenance tonight' } });
    fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'From 2 am' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'POST')).toBe(true));
    expect(JSON.parse(calls.find((c) => c.init?.method === 'POST')!.init!.body as string)).toEqual({ title: 'Maintenance tonight', body: 'From 2 am' });
  });
});
