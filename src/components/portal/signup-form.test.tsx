import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderScreen } from '@/test/admin';
import { on, stubApi } from '@/test/render';
import { SignupForm } from './signup-form';

const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe('provider sign-up form', () => {
  it('refuses an incomplete form, or passwords that differ, without calling the API', async () => {
    const { calls } = stubApi(on('POST', /\/signup$/, { status: 201, body: { slug: 'x', email: 'a@b.co' } }));
    renderScreen(<SignupForm tier="P100" />);
    fireEvent.click(screen.getByRole('button', { name: 'Create my account' }));
    expect(await screen.findByText(/Check the fields/)).toBeTruthy();
    fill('Network name', 'Net Co'); fill('Manager name', 'Sara'); fill('Email (your sign-in)', 'sara@example.com'); fill('Phone', '+249912345678');
    fill('Password', 'a-long-password-1'); fill('Confirm password', 'different-password');
    fireEvent.click(screen.getByRole('button', { name: 'Create my account' }));
    expect(calls.length).toBe(0);
  });

  it('creates the account with the chosen package and offers sign-in', async () => {
    const { calls } = stubApi(on('POST', /\/signup$/, { status: 201, body: { slug: 'net-co', email: 'sara@example.com' } }));
    renderScreen(<SignupForm tier="P250" />);
    fill('Network name', 'Net Co'); fill('Manager name', 'Sara'); fill('Email (your sign-in)', 'sara@example.com'); fill('Phone', '+249912345678');
    fill('Password', 'a-long-password-1'); fill('Confirm password', 'a-long-password-1');
    fireEvent.click(screen.getByRole('button', { name: 'Create my account' }));
    expect(await screen.findByText(/Your account is ready/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Sign in' })).toBeTruthy();
    await waitFor(() => expect(calls.length).toBe(1));
    expect(JSON.parse(calls[0].init!.body as string)).toMatchObject({ companyName: 'Net Co', email: 'sara@example.com', tier: 'P250', password: 'a-long-password-1' });
  });
});
