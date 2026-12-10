import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderScreen } from '@/test/admin';
import { on, stubApi } from '@/test/render';
import { GlobalSearch } from './global-search';

describe('search', () => {
  it('shows matches from every kind, with Arabic digits turned into plain ones', async () => {
    const { calls } = stubApi(on('GET', /\/search/, { body: { subscribers: [{ id: 's1', username: 'zainab.home', fullName: 'Zainab Omer', phone: '0912345678', status: 'ACTIVE' }], vouchers: [{ code: 'ABCD2345', status: 'UNUSED', planName: 'Daily' }], resellers: [], tickets: [] } }));
    renderScreen(<GlobalSearch />);
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: '٠٩١٢' } });
    expect(await screen.findByText(/Zainab Omer/)).toBeTruthy();
    expect(screen.getByText('ABCD2345')).toBeTruthy();
    expect(calls.some((c) => /q=0912/.test(String(c.url)))).toBe(true);
  });

  it('says when nothing matches, and waits for two characters', async () => {
    const { calls } = stubApi(on('GET', /\/search/, { body: { subscribers: [], vouchers: [], resellers: [], tickets: [] } }));
    renderScreen(<GlobalSearch />);
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'z' } });
    await new Promise((r) => setTimeout(r, 400));
    expect(calls.length).toBe(0);
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'zz' } });
    expect(await screen.findByText('Nothing found')).toBeTruthy();
  });
});
