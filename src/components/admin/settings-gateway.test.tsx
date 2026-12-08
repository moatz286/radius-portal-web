import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderScreen } from '@/test/admin';
import { on, stubApi } from '@/test/render';
import { GatewayCard } from './settings-gateway';

const off = { provider: null, configured: false, availableProviders: ['generic-hmac'], webhookPath: null };
const onState = { provider: 'generic-hmac', configured: true, availableProviders: ['generic-hmac'], webhookPath: '/webhooks/payments/generic-hmac/shop' };

describe('online payments setup', () => {
  it('turns a provider on and shows the secret once', async () => {
    const { calls } = stubApi(on('GET', /payments\/provider/, { body: off }), on('PUT', /payments\/provider$/, { body: { provider: 'generic-hmac', secret: 'S3CRET', webhookPath: '/webhooks/payments/generic-hmac/shop' } }));
    renderScreen(<GatewayCard />);
    fireEvent.click(await screen.findByRole('button', { name: 'Turn on' }));
    expect((await screen.findByTestId('gateway-secret')).textContent).toBe('S3CRET');
    expect(JSON.parse(calls.find((c) => c.init?.method === 'PUT')!.init!.body as string)).toMatchObject({ provider: 'generic-hmac' });
  });

  it('shows the callback address and refused callbacks, and asks before turning off', async () => {
    const rejected = { id: 'c1', provider: 'generic-hmac', eventId: 'evt_9', status: 'REJECTED', error: 'amount_mismatch', transactionId: null, receivedAt: '2026-12-08T10:00:00Z', processedAt: null, body: { amount: '1' } };
    const { calls } = stubApi(on('GET', /payments\/provider/, { body: onState }), on('GET', /payments\/callbacks/, { body: { items: [rejected], nextCursor: null } }), on('DELETE', /payments\/provider/, { body: off }));
    renderScreen(<GatewayCard />);
    expect(await screen.findByText('evt_9')).toBeTruthy();
    expect(screen.getByText('amount_mismatch')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Turn off' }));
    expect(calls.some((c) => c.init?.method === 'DELETE')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Yes, turn off' }));
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'DELETE')).toBe(true));
  });
});
