import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderScreen } from '@/test/admin';
import { on, stubApi } from '@/test/render';
import { SupportScreen } from './support';

const summary = { id: 't1', subject: 'Slow internet', status: 'OPEN', createdAt: '2026-12-10T08:00:00Z', lastMessageAt: '2026-12-10T08:00:00Z', closedAt: null, subscriberId: 's1', subscriber: { id: 's1', username: 'ali', fullName: 'Ali Hassan', phone: '0912345678' } };
const detail = { ...summary, messages: [{ id: 'm1', author: 'SUBSCRIBER', body: 'Since yesterday', createdAt: '2026-12-10T08:00:00Z' }] };

describe('support', () => {
  it('opens a ticket, reads it and answers', async () => {
    const { calls } = stubApi(
      on('GET', /support\/tickets\/t1$/, { body: detail }),
      on('GET', /support\/tickets/, { body: { items: [summary], nextCursor: null, openCount: 1 } }),
      on('POST', /support\/tickets\/t1\/reply$/, { body: { ...detail, status: 'ANSWERED', messages: [...detail.messages, { id: 'm2', author: 'STAFF', body: 'Checking now', createdAt: '2026-12-10T09:00:00Z' }] } }),
    );
    renderScreen(<SupportScreen />);
    fireEvent.click(await screen.findByText('Slow internet'));
    expect(await screen.findByText('Since yesterday')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Your reply'), { target: { value: 'Checking now' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findAllByText('Checking now')).toBeTruthy();
    expect(JSON.parse(calls.find((c) => c.init?.method === 'POST')!.init!.body as string)).toEqual({ body: 'Checking now' });
  });

  it('keeps a closed ticket closed until it is reopened', async () => {
    stubApi(
      on('GET', /support\/tickets\/t1$/, { body: { ...detail, status: 'CLOSED' } }),
      on('GET', /support\/tickets/, { body: { items: [{ ...summary, status: 'CLOSED' }], nextCursor: null, openCount: 0 } }),
    );
    renderScreen(<SupportScreen />);
    fireEvent.click(await screen.findByText('Slow internet'));
    await screen.findByText('Since yesterday');
    expect(screen.queryByLabelText('Your reply')).toBeNull();
    expect(screen.getByRole('button', { name: 'Reopen' })).toBeTruthy();
  });

  it('adds a FAQ entry', async () => {
    const { calls } = stubApi(on('GET', /support\/tickets/, { body: { items: [], nextCursor: null, openCount: 0 } }), on('GET', /\/faq$/, { body: [] }), on('POST', /\/faq$/, { body: { id: 'f1', question: 'Q', answer: 'A', sortOrder: 0, isActive: true } }));
    renderScreen(<SupportScreen />);
    fireEvent.click(await screen.findByRole('tab', { name: 'FAQ' }));
    await screen.findByText('No questions yet');
    fireEvent.click(screen.getAllByRole('button', { name: 'New question' })[0]!);
    fireEvent.change(screen.getByLabelText('Question'), { target: { value: 'How do I renew?' } });
    fireEvent.change(screen.getByLabelText('Answer'), { target: { value: 'Pay at the shop' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'POST')).toBe(true));
    expect(JSON.parse(calls.find((c) => c.init?.method === 'POST')!.init!.body as string)).toMatchObject({ question: 'How do I renew?', answer: 'Pay at the shop' });
  });
});
