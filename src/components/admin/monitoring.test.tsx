import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderScreen } from '@/test/admin';
import { on, stubApi } from '@/test/render';
import { MonitoringScreen } from './monitoring';

const remote = { configured: true, enabled: false, host: null, port: null, address: null, until: null, remainingSeconds: 0 };
const vpn = { total: 2, connected: 1, stale: 0, down: 1, never: 0, unknown: 0, items: [
  { id: 1, shortname: 'omdurman-1', tunnelIp: '10.8.0.2', status: 'connected', lastHandshakeAt: '2026-12-10T10:00:00Z', handshakeAgeSeconds: 40, rxBytes: 1000, txBytes: 2000, checkedAt: '2026-12-10T10:00:30Z', remoteAccess: remote },
  { id: 2, shortname: 'khartoum-2', tunnelIp: '10.8.0.3', status: 'down', lastHandshakeAt: null, handshakeAgeSeconds: null, rxBytes: null, txBytes: null, checkedAt: '2026-12-10T10:00:30Z', remoteAccess: { ...remote, enabled: true, address: 'hub.example.com:20001', port: 20001, host: 'hub.example.com', remainingSeconds: 1800, until: '2026-12-10T11:00:00Z' } },
] };
const routes = [
  on('GET', /monitoring\/vpn/, { body: vpn }),
  on('GET', /monitoring\/network/, { body: { from: 'a', to: 'b', totals: { sessions: 5, inputOctets: 10, outputOctets: 20 }, devices: [{ id: 1, shortname: 'omdurman-1', sessions: 5, users: 3, seconds: 100, inputOctets: 10, outputOctets: 20 }], days: [] } }),
  on('GET', /logs\/logins\/summary/, { body: { from: 'a', to: 'b', totals: { accepted: 90, rejected: 7 }, days: [], topRejectedAccounts: [{ username: 'ali', rejected: 5 }], devices: [] } }),
];

describe('monitoring', () => {
  it('shows each tunnel, the open Winbox address, traffic and the login summary', async () => {
    stubApi(...routes);
    renderScreen(<MonitoringScreen />);
    expect(await screen.findByText('omdurman-1', { selector: 'p' })).toBeTruthy();
    expect(screen.getByText('hub.example.com:20001')).toBeTruthy();
    expect((await screen.findByTestId('accepted')).textContent).toBe('90');
    expect(screen.getByTestId('rejected').textContent).toBe('7');
  });

  it('does not offer to open Winbox to a provider admin', async () => {
    stubApi(...routes);
    renderScreen(<MonitoringScreen />);
    await screen.findByText('khartoum-2', { selector: 'p' });
    expect(screen.queryByRole('button', { name: 'Open Winbox for 1 hour' })).toBeNull();
  });
});
