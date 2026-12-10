import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderScreen } from '@/test/admin';
import { on, stubApi } from '@/test/render';
import { HotspotScreen } from './hotspot';

const hs = { title: 'Welcome', welcome: 'Hi', logoUrl: null, primaryColor: '#0b6cff', supportPhone: null, terms: null, walledGarden: ['pay.example.com'] };
const store = { enabled: false, title: '', description: '', logoUrl: null, primaryColor: '#0b6cff', contactPhone: null, whatsapp: null, planIds: null };
const ann = { id: 'n1', title: 'Maintenance', body: 'Tonight at 2', startsAt: null, endsAt: null, isActive: true, live: true, createdAt: '2026-12-10T00:00:00Z' };
const routes = [on('GET', /settings\/hotspot$/, { body: hs }), on('GET', /settings\/storefront$/, { body: store }), on('GET', /hotspot-announcements/, { body: [ann] })];

describe('hotspot page, announcements and store', () => {
  it('shows the settings read-only to a provider admin, with announcements they can still manage', async () => {
    stubApi(...routes);
    renderScreen(<HotspotScreen />);
    expect(await screen.findByText('Maintenance')).toBeTruthy();
    expect(screen.getByText('Showing')).toBeTruthy();
    expect((screen.getAllByLabelText('Title')[0] as HTMLInputElement).closest('fieldset')!.disabled).toBe(true);
  });

  it('turns an announcement off', async () => {
    const { calls } = stubApi(...routes, on('PATCH', /hotspot-announcements\/n1$/, { body: { ...ann, isActive: false, live: false } }));
    renderScreen(<HotspotScreen />);
    await screen.findByText('Maintenance');
    fireEvent.click(screen.getByRole('button', { name: 'Turn off' }));
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'PATCH')).toBe(true));
    expect(JSON.parse(calls.find((c) => c.init?.method === 'PATCH')!.init!.body as string)).toEqual({ isActive: false });
  });
});
