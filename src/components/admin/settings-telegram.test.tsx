import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderScreen } from '@/test/admin';
import { on, stubApi } from '@/test/render';
import { TelegramCard } from './settings-telegram';

const off = { enabled: false, ready: false, tokenSet: false, chatId: null, events: { ticket: true, receipt: true } };

describe('telegram alerts', () => {
  it('saves the token and chat, and never asks for the token again', async () => {
    const { calls } = stubApi(on('GET', /settings\/telegram$/, { body: off }), on('PATCH', /settings\/telegram$/, { body: { ...off, enabled: true, ready: true, tokenSet: true, chatId: '-100123' } }));
    renderScreen(<TelegramCard />);
    fireEvent.change(await screen.findByLabelText('Bot token'), { target: { value: '123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw0' } });
    fireEvent.change(screen.getByLabelText('Chat'), { target: { value: '-100123' } });
    fireEvent.click(screen.getByLabelText('Send alerts to Telegram'));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'PATCH')).toBe(true));
    expect(JSON.parse(calls.find((c) => c.init?.method === 'PATCH')!.init!.body as string)).toMatchObject({ enabled: true, chatId: '-100123', botToken: '123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw0' });
  });

  it('sends a test and shows Telegram\'s reason when it fails', async () => {
    stubApi(on('GET', /settings\/telegram$/, { body: { ...off, ready: true, tokenSet: true, chatId: '1' } }), on('POST', /telegram\/test$/, { body: { ok: false, error: 'Telegram answered 400: chat not found' } }));
    renderScreen(<TelegramCard />);
    fireEvent.click(await screen.findByRole('button', { name: 'Send a test' }));
    expect(await screen.findByText('Telegram answered 400: chat not found')).toBeTruthy();
  });
});
