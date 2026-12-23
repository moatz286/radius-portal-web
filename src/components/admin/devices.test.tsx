import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { on, stubApi } from '@/test/render';
import { renderScreen } from '@/test/admin';
import { device } from '@/test/fixtures';
import { DevicesScreen } from './devices';

const KEY = 'B'.repeat(43) + '=';
const list = (...d: ReturnType<typeof device>[]) => on('GET', /\/api\/v1\/nas$/, { body: d });
const script = '/interface wireguard add name=wg-billing\n/radius add secret=SECRET123\n';

describe('device health', () => {
  it('shows the health of each device, with the last probe, version, board, uptime and CPU', async () => {
    stubApi(list(
      device({ shortname: 'Tower 1', health: { status: 'online', reason: 'probe_ok' }, lastAccountingAt: '2026-11-27T10:00:00.000Z', openSessions: 12,
        probe: { at: '2026-11-27T10:05:00.000Z', ok: true, error: null, version: '7.15.2 (stable)', board: 'RB4011iGS+', uptimeSeconds: 3 * 86400, cpuLoad: 17 } }),
      device({ id: 8, shortname: 'Tower 2', health: { status: 'degraded', reason: 'high_cpu' }, failedCommands: 3, probe: { at: '2026-11-27T10:05:00.000Z', ok: true, error: null, version: '7.14', board: 'hAP', uptimeSeconds: 7200, cpuLoad: 95 } }),
      device({ id: 9, shortname: 'Tower 3', health: { status: 'offline', reason: 'probe_failed' }, probe: { at: '2026-11-27T10:05:00.000Z', ok: false, error: 'timeout', version: null, board: null, uptimeSeconds: null, cpuLoad: null } }),
      device({ id: 10, shortname: 'Tower 4' }),
      device({ id: 11, shortname: 'Tower 5', isActive: false, health: { status: 'disabled', reason: 'switched_off' } }),
    ));
    renderScreen(<DevicesScreen />);
    expect(await screen.findByText('Tower 1')).toBeTruthy();
    for (const label of ['Online', 'Degraded', 'Offline', 'Not known', 'Disabled']) expect(screen.getAllByText(label).length).toBeGreaterThan(0);
    expect(screen.getByText('7.15.2 (stable)')).toBeTruthy();
    expect(screen.getByText('RB4011iGS+')).toBeTruthy();
    expect(screen.getByText('3 days')).toBeTruthy();
    expect(screen.getByText('17%')).toBeTruthy();
    expect(screen.getByText('95%')).toBeTruthy();
    expect(screen.getByText('failed')).toBeTruthy();
    expect(screen.getByText('No information yet: the router has not been probed and has sent no accounting.')).toBeTruthy();
    expect(screen.getAllByText('Never').length).toBeGreaterThan(0);
  });

  it('says what to do about a router with no tunnel, and refuses its admin as the API user', async () => {
    stubApi(list(device({ health: { status: 'offline', reason: 'tunnel_down' } })));
    renderScreen(<DevicesScreen />);
    expect((await screen.findByTestId('reason')).textContent).toMatch(/tunnel is down/);
    fireEvent.click(screen.getByRole('button', { name: 'Add a device' }));
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'R' } });
    fireEvent.change(screen.getByLabelText('User name'), { target: { value: 'Admin' } });
    expect(screen.getByText(/Do not use the router's own admin/)).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('shows a health reason it has no words for as the API sent it, rather than hiding it', async () => {
    stubApi(list(device({ health: { status: 'offline', reason: 'probe_failed_no_accounting' } })));
    renderScreen(<DevicesScreen />);
    expect((await screen.findByTestId('reason')).textContent).toBe('probe_failed_no_accounting');
  });

  it('has empty and error states, and in Arabic', async () => {
    stubApi(list());
    const first = renderScreen(<DevicesScreen />);
    expect(await screen.findByText('No devices yet')).toBeTruthy();
    first.unmount();
    stubApi(on('GET', /nas$/, { status: 500, body: { message: 'x' } }));
    const second = renderScreen(<DevicesScreen />);
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
    second.unmount();
    stubApi(list(device({ health: { status: 'online', reason: 'x' } })));
    renderScreen(<DevicesScreen />, { locale: 'ar' });
    expect(await screen.findByText('متصل')).toBeTruthy();
  });
});

describe('adding a device', () => {
  it('validates, creates, and shows the RADIUS secret and the script once', async () => {
    const created = { ...device({ id: 20, shortname: 'New router', tunnelIp: '10.200.1.9' }), radiusSecret: 'SECRET123SECRET123SECRET1', routerosScript: script, missingSettings: ['WG_HUB_ENDPOINT'], note: 'Shown once' };
    const { calls } = stubApi(list(), on('POST', /\/api\/v1\/nas$/, { status: 201, body: created }));
    renderScreen(<DevicesScreen />);
    fireEvent.click((await screen.findAllByRole('button', { name: 'Add a device' }))[0]);
    const d = screen.getByRole('dialog');
    const save = within(d).getByRole('button', { name: 'Save' }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    fireEvent.change(within(d).getByLabelText('Name'), { target: { value: 'New router' } });
    fireEvent.click(within(d).getByLabelText('I already have a WireGuard key and address (advanced)'));
    fireEvent.change(within(d).getByLabelText('Tunnel address'), { target: { value: '١٠.٢٠٠.١.٩' } }); // Arabic digits
    fireEvent.change(within(d).getByLabelText('WireGuard public key'), { target: { value: 'too short' } });
    expect(save.disabled).toBe(true);
    fireEvent.change(within(d).getByLabelText('WireGuard public key'), { target: { value: KEY } });
    fireEvent.change(within(d).getByLabelText('User name'), { target: { value: 'billing' } });
    fireEvent.change(within(d).getByLabelText('Password'), { target: { value: 'router-password' } });
    expect(save.disabled).toBe(false);
    fireEvent.click(save);
    expect(await screen.findByTestId('radius-secret')).toBeTruthy();
    expect(screen.getByTestId('radius-secret').textContent).toBe('SECRET123SECRET123SECRET1');
    expect(screen.getByTestId('script').textContent).toContain('/radius add secret=SECRET123');
    expect(screen.getByText(/WG_HUB_ENDPOINT/)).toBeTruthy();
    expect(screen.getByText('Copy this secret now. It is shown only once and cannot be read again.')).toBeTruthy();
    expect(JSON.parse(String(calls.find((c) => c.init?.method === 'POST')!.init?.body))).toEqual({ shortname: 'New router', tunnelIp: '10.200.1.9', wgPublicKey: KEY, apiUser: 'billing', apiPassword: 'router-password', apiPort: 8729 });
    fireEvent.click(screen.getByRole('button', { name: 'I have saved it' }));
    await waitFor(() => expect(screen.queryByTestId('radius-secret')).toBeNull()); // gone for good
  });

  it('needs only a name: the server makes the key and address', async () => {
    const created = { ...device({ id: 21, shortname: 'Easy' }), radiusSecret: 'SECRET123SECRET123SECRET1', routerosScript: script, missingSettings: [], note: 'Shown once' };
    const { calls } = stubApi(list(), on('POST', /\/api\/v1\/nas$/, { status: 201, body: created }));
    renderScreen(<DevicesScreen />);
    fireEvent.click((await screen.findAllByRole('button', { name: 'Add a device' }))[0]);
    const d = screen.getByRole('dialog');
    expect(within(d).queryByLabelText('Tunnel address')).toBeNull();
    expect(within(d).queryByLabelText('WireGuard public key')).toBeNull();
    fireEvent.change(within(d).getByLabelText('Name'), { target: { value: 'Easy' } });
    fireEvent.click(within(d).getByRole('button', { name: 'Save' }));
    await screen.findByTestId('radius-secret');
    const body = JSON.parse(String(calls.find((c) => c.init?.method === 'POST')!.init?.body));
    expect(body.tunnelIp).toBeUndefined();
    expect(body.wgPublicKey).toBeUndefined();
  });

  it('will not take a router password without a user name', async () => {
    stubApi(list());
    renderScreen(<DevicesScreen />);
    fireEvent.click((await screen.findAllByRole('button', { name: 'Add a device' }))[0]);
    const d = screen.getByRole('dialog');
    fireEvent.change(within(d).getByLabelText('Name'), { target: { value: 'R' } });
    fireEvent.click(within(d).getByLabelText('I already have a WireGuard key and address (advanced)'));
    fireEvent.change(within(d).getByLabelText('Tunnel address'), { target: { value: '10.200.1.9' } });
    fireEvent.change(within(d).getByLabelText('WireGuard public key'), { target: { value: KEY } });
    fireEvent.change(within(d).getByLabelText('Password'), { target: { value: 'x' } });
    expect((within(d).getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);
    expect(within(d).getByText('Enter the user name too.')).toBeTruthy();
  });

  it('says so when the tunnel address or key is already registered (409)', async () => {
    stubApi(list(), on('POST', /\/nas$/, { status: 409, body: { statusCode: 409, message: 'Conflict' } }));
    renderScreen(<DevicesScreen />);
    fireEvent.click((await screen.findAllByRole('button', { name: 'Add a device' }))[0]);
    const d = screen.getByRole('dialog');
    fireEvent.change(within(d).getByLabelText('Name'), { target: { value: 'R' } });
    fireEvent.click(within(d).getByLabelText('I already have a WireGuard key and address (advanced)'));
    fireEvent.change(within(d).getByLabelText('Tunnel address'), { target: { value: '10.200.1.9' } });
    fireEvent.change(within(d).getByLabelText('WireGuard public key'), { target: { value: KEY } });
    fireEvent.click(within(d).getByRole('button', { name: 'Save' }));
    expect(await within(d).findByText('A device with this tunnel address or this WireGuard key already exists.')).toBeTruthy();
  });
});

describe('editing, the script and the secret', () => {
  it('sends only what changed, never the tunnel address, and gets the same device shape back', async () => {
    const { calls } = stubApi(list(device()), on('PATCH', /\/nas\/7$/, { body: device({ shortname: 'Renamed' }) }));
    renderScreen(<DevicesScreen />);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    const d = screen.getByRole('dialog');
    expect((within(d).getByLabelText('Tunnel address') as HTMLInputElement).disabled).toBe(true);
    fireEvent.change(within(d).getByLabelText('Name'), { target: { value: 'Renamed' } });
    fireEvent.click(within(d).getByRole('checkbox', { name: 'Switched on' }));
    fireEvent.click(within(d).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'PATCH')).toBe(true));
    expect(JSON.parse(String(calls.find((c) => c.init?.method === 'PATCH')!.init?.body))).toEqual({ shortname: 'Renamed', isActive: false });
  });

  it('asks before deleting a device, then sends DELETE', async () => {
    const { calls } = stubApi(list(device()), on('DELETE', /\/api\/v1\/nas\/\d+$/, { status: 200, body: { deleted: true } }));
    renderScreen(<DevicesScreen />);
    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    const d = screen.getByRole('dialog');
    expect(calls.some((c) => c.init?.method === 'DELETE')).toBe(false);
    fireEvent.click(within(d).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'DELETE')).toBe(true));
  });

  it('removes the saved router password with null', async () => {
    const { calls } = stubApi(list(device()), on('PATCH', /\/nas\/7$/, { body: device() }));
    renderScreen(<DevicesScreen />);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    const d = screen.getByRole('dialog');
    fireEvent.click(within(d).getByRole('checkbox', { name: 'Remove the saved password' }));
    fireEvent.click(within(d).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'PATCH')).toBe(true));
    expect(JSON.parse(String(calls.find((c) => c.init?.method === 'PATCH')!.init?.body))).toEqual({ apiPassword: null });
  });

  it('shows the set-up script from GET /nas/:id/provision, with a warning for missing server settings', async () => {
    const { calls } = stubApi(list(device()), on('GET', /\/nas\/7\/provision$/, { body: { routerosScript: '/radius add secret=<RADIUS shared secret>', missingSettings: ['WG_HUB_PUBLIC_KEY'] } }));
    renderScreen(<DevicesScreen />);
    fireEvent.click(await screen.findByRole('button', { name: 'Set-up script' }));
    expect((await screen.findByTestId('script')).textContent).toContain('<RADIUS shared secret>');
    expect(screen.getByText(/WG_HUB_PUBLIC_KEY/)).toBeTruthy();
    expect(calls.some((c) => c.url.pathname === '/api/v1/nas/7/provision')).toBe(true);
  });

  it('shows an error state when the script cannot be loaded', async () => {
    stubApi(list(device()), on('GET', /provision$/, { status: 500, body: {} }));
    renderScreen(<DevicesScreen />);
    fireEvent.click(await screen.findByRole('button', { name: 'Set-up script' }));
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
  });

  it('asks before replacing the secret, then shows the new one once', async () => {
    const { calls } = stubApi(list(device()), on('POST', /\/nas\/7\/rotate-secret$/, { body: { id: 7, radiusSecret: 'NEWSECRETNEWSECRETNEWSEC', routerosScript: script, missingSettings: [] } }));
    renderScreen(<DevicesScreen />);
    fireEvent.click(await screen.findByRole('button', { name: 'New secret' }));
    expect(calls.some((c) => c.init?.method === 'POST')).toBe(false);
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'New secret' }));
    expect((await screen.findByTestId('radius-secret')).textContent).toBe('NEWSECRETNEWSECRETNEWSEC');
    expect(calls.some((c) => c.url.pathname === '/api/v1/nas/7/rotate-secret')).toBe(true);
  });
});
