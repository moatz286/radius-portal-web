import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderScreen } from '@/test/admin';
import { on, stubApi } from '@/test/render';
import { SignupForm } from './signup-form';

describe('provider request form', () => {
  it('refuses an incomplete form without calling the API', async () => {
    const { calls } = stubApi(on('POST', /signup-requests$/, { status: 201, body: { received: true } }));
    renderScreen(<SignupForm />);
    fireEvent.click(screen.getByRole('button', { name: 'Send request' }));
    expect(await screen.findByText(/Check the fields/)).toBeTruthy();
    expect(calls.length).toBe(0);
  });

  it('sends the request with the chosen package and says thanks', async () => {
    const { calls } = stubApi(on('POST', /signup-requests$/, { status: 201, body: { received: true } }));
    renderScreen(<SignupForm tier="T250" />);
    fireEvent.change(screen.getByLabelText('Company name'), { target: { value: 'Net Co' } });
    fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'Sara' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'sara@example.com' } });
    fireEvent.change(screen.getByLabelText('Phone'), { target: { value: '+249912345678' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send request' }));
    expect(await screen.findByText(/received your request/)).toBeTruthy();
    await waitFor(() => expect(calls.length).toBe(1));
    expect(JSON.parse(calls[0].init!.body as string)).toMatchObject({ companyName: 'Net Co', email: 'sara@example.com', tier: 'T250' });
  });
});
