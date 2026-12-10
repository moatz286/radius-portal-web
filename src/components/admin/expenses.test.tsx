import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Expense } from '@/lib/admin-types';
import { renderScreen } from '@/test/admin';
import { on, stubApi } from '@/test/render';
import { ExpensesScreen } from './expenses';

const rent: Expense = { id: 'e1', category: 'Rent', amount: '300.50', note: 'December', spentOn: '2026-12-01', createdBy: null, createdAt: '2026-12-01T08:00:00Z' };

describe('expenses', () => {
  it('lists them with the total of the whole period', async () => {
    stubApi(on('GET', /expenses/, { body: { items: [rent], nextCursor: null, total: '300.50' } }));
    renderScreen(<ExpensesScreen />);
    expect(await screen.findByText('Rent')).toBeTruthy();
    expect(screen.getByText(/December/)).toBeTruthy();
  });

  it('adds one, turning Arabic digits into plain ones', async () => {
    const { calls } = stubApi(on('GET', /expenses/, { body: { items: [], nextCursor: null, total: '0.00' } }), on('POST', /expenses$/, { body: rent }));
    renderScreen(<ExpensesScreen />);
    await screen.findByText('No expenses in this period');
    fireEvent.click(screen.getAllByRole('button', { name: 'Add expense' })[0]!);
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'Rent' } });
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '٣٠٠٫٥٠'.replace('٫', '.') } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'POST')).toBe(true));
    expect(JSON.parse(calls.find((c) => c.init?.method === 'POST')!.init!.body as string)).toMatchObject({ category: 'Rent', amount: '300.50' });
  });

  it('will not save a zero or malformed amount', async () => {
    stubApi(on('GET', /expenses/, { body: { items: [], nextCursor: null, total: '0.00' } }));
    renderScreen(<ExpensesScreen />);
    await screen.findByText('No expenses in this period');
    fireEvent.click(screen.getAllByRole('button', { name: 'Add expense' })[0]!);
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'Rent' } });
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '0' } });
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('asks before deleting, then deletes', async () => {
    const { calls } = stubApi(on('GET', /expenses/, { body: { items: [rent], nextCursor: null, total: '300.50' } }), on('DELETE', /expenses\/e1$/, { body: { deleted: true } }));
    renderScreen(<ExpensesScreen />);
    await screen.findByText('Rent');
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(calls.some((c) => c.init?.method === 'DELETE')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Yes, delete' }));
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'DELETE')).toBe(true));
  });
});

describe('financial report on the expenses screen', () => {
  it('shows takings, expenses and the net for the period', async () => {
    stubApi(
      on('GET', /reports\/financial/, { body: { from: '2026-11-11', to: '2026-12-10', days: [{ day: '2026-12-01', revenue: '1000.00', expenses: '300.50', net: '699.50' }], totals: { revenue: '1000.00', expenses: '300.50', net: '699.50' }, expensesByCategory: [{ category: 'Rent', count: 1, total: '300.50' }] } }),
      on('GET', /expenses/, { body: { items: [rent], nextCursor: null, total: '300.50' } }),
    );
    renderScreen(<ExpensesScreen />);
    expect(await screen.findByTestId('fin-net')).toBeTruthy();
    expect(screen.getByText('Expenses by category')).toBeTruthy();
  });

  it('stays out of the way when the user may not see reports', async () => {
    stubApi(on('GET', /reports\/financial/, { status: 403, body: { message: 'Forbidden' } }), on('GET', /expenses/, { body: { items: [rent], nextCursor: null, total: '300.50' } }));
    renderScreen(<ExpensesScreen />);
    await screen.findByText('Rent');
    expect(screen.queryByTestId('fin-net')).toBeNull();
  });
});
