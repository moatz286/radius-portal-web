import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { TrashedSubscriber } from '@/lib/admin-types';
import { subscriber } from '@/test/fixtures';
import { renderScreen } from '@/test/admin';
import { on, stubApi } from '@/test/render';
import { TrashScreen } from './subscriber-trash';

const gone: TrashedSubscriber = { ...subscriber({ id: 's9', username: 'old.one', fullName: 'Old One' }), trashedAt: '2026-12-01T10:00:00Z', purgeAt: '2026-12-31T10:00:00Z' };
const trash = (items: TrashedSubscriber[]) => on('GET', /subscribers\/trash$/, { body: { retentionDays: 30, items, nextCursor: null } });
const ok = { action: 'x', requested: 1, succeeded: 1, failed: 0, results: [] };

describe('subscriber trash', () => {
  it('lists what was deleted with the day it goes for good, and restores a selection', async () => {
    const { calls } = stubApi(trash([gone]), on('POST', /trash\/restore$/, { body: ok }));
    renderScreen(<TrashScreen />);
    expect(await screen.findByText('Old One')).toBeTruthy();
    expect(screen.getAllByText(/removed for good/).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByLabelText('Select Old One'));
    fireEvent.click(screen.getByRole('button', { name: 'Restore' }));
    await waitFor(() => expect(calls.some((c) => c.url.pathname.endsWith('/trash/restore'))).toBe(true));
    expect(JSON.parse(calls.find((c) => c.init?.method === 'POST')!.init!.body as string)).toMatchObject({ ids: ['s9'] });
  });

  it('asks before deleting for good, and can empty the trash', async () => {
    const { calls } = stubApi(trash([gone]), on('POST', /trash\/purge$/, { body: ok }));
    renderScreen(<TrashScreen />);
    await screen.findByText('Old One');
    fireEvent.click(screen.getByRole('button', { name: 'Empty the trash' }));
    expect(calls.some((c) => c.init?.method === 'POST')).toBe(false);
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Empty the trash' }));
    await waitFor(() => expect(calls.some((c) => c.url.pathname.endsWith('/trash/purge'))).toBe(true));
    expect(JSON.parse(calls.find((c) => c.init?.method === 'POST')!.init!.body as string)).toMatchObject({ all: true });
  });

  it('has an empty state, in Arabic too', async () => {
    stubApi(trash([]));
    renderScreen(<TrashScreen />, { locale: 'ar' });
    expect(await screen.findByText('المحذوفات فارغة.')).toBeTruthy();
  });
});
