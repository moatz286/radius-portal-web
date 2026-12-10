import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderScreen } from '@/test/admin';
import { on, stubApi } from '@/test/render';
import { SendCard } from './send-card';

const row = (status: string) => ({ id: 'm1', subscriberId: null, username: '•••••123', phone: '+249912345678', kind: 'CARD', status, body: '', provider: 'webhook', error: null, attempts: 1, nextAttemptAt: null, createdAt: '2026-12-10T10:00:00Z', sentAt: null });

describe('send a card', () => {
  it('sends the codes to the phone, turning Arabic digits into plain ones', async () => {
    const { calls } = stubApi(on('POST', /vouchers\/send$/, { body: row('SENT') }));
    renderScreen(<SendCard codes={['AB-123', 'AB-124']} />);
    fireEvent.click(screen.getByRole('button', { name: 'Send by SMS / WhatsApp' }));
    fireEvent.change(screen.getByLabelText('Customer phone'), { target: { value: '٠٩١٢٣٤٥٦٧٨' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText('Sent to +249912345678.')).toBeTruthy();
    expect(JSON.parse(calls.find((c) => c.init?.method === 'POST')!.init!.body as string)).toMatchObject({ codes: ['AB-123', 'AB-124'], phone: '0912345678' });
  });

  it('says so when the gateway did not answer and the card is waiting', async () => {
    stubApi(on('POST', /vouchers\/send$/, { body: row('PENDING') }));
    renderScreen(<SendCard codes={['AB-123']} />);
    fireEvent.click(screen.getByRole('button', { name: 'Send by SMS / WhatsApp' }));
    fireEvent.change(screen.getByLabelText('Customer phone'), { target: { value: '0912345678' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(screen.getByText(/tried again automatically/)).toBeTruthy());
  });
});
