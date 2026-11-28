import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ar from '../../../messages/ar.json';
import en from '../../../messages/en.json';
import { push } from '@/test/mocks';
import { on, stubApi } from '@/test/render';
import { ADMIN, RESELLER } from '@/test/admin';
import { RequireRole } from './auth';
import { LoginForm } from './login-form';

vi.mock('@/i18n/navigation', async () => {
  const { push: p } = await import('@/test/mocks');
  return { Link: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a>, useRouter: () => ({ push: p, replace: p }), usePathname: () => '/login' };
});

function wrap(ui: React.ReactElement, locale: 'en' | 'ar' = 'en') {
  return wrapWithClient(ui, locale);
}

function wrapWithClient(ui: React.ReactElement, locale: 'en' | 'ar' = 'en') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return { client, ...render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale={locale} messages={locale === 'en' ? en : ar} onError={(e) => { throw e; }}>{ui}</NextIntlClientProvider>
    </QueryClientProvider>,
  ) };
}

beforeEach(() => {
  push.mockClear();
  sessionStorage.clear();
});

describe('sign-in', () => {
  const signedOut = on('GET', /\/api\/auth\/me$/, { status: 401, body: { message: 'Unauthorized' } });

  it('sends the credentials to this site (never to the API from the page) and goes to the overview', async () => {
    const { calls } = stubApi(signedOut, on('POST', /\/api\/auth\/login$/, { body: { user: ADMIN } }));
    wrap(<LoginForm />);
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'admin@shop.test' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'correct horse battery' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    await waitFor(() => expect(push).toHaveBeenCalledWith('/dashboard'));
    const login = calls.find((c) => c.url.pathname === '/api/auth/login')!;
    expect(login.url.origin).toBe('https://portal.test');
    expect(JSON.parse(String(login.init?.body))).toEqual({ email: 'admin@shop.test', password: 'correct horse battery' });
    expect((login.init?.headers as Record<string, string>)['x-portal-request']).toBe('1');
  });

  it('sends a reseller to the point of sale', async () => {
    stubApi(signedOut, on('POST', /\/api\/auth\/login$/, { body: { user: RESELLER } }));
    wrap(<LoginForm />);
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'c@shop.test' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'x' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    await waitFor(() => expect(push).toHaveBeenCalledWith('/pos/sell'));
  });

  it('says the email or password is wrong, in Arabic too, and stays on the form', async () => {
    stubApi(signedOut, on('POST', /\/api\/auth\/login$/, { status: 401, body: { message: 'Invalid email or password' } }));
    wrap(<LoginForm />, 'ar');
    fireEvent.change(screen.getByLabelText('البريد الإلكتروني'), { target: { value: 'a@b.co' } });
    fireEvent.change(screen.getByLabelText('كلمة المرور'), { target: { value: 'bad' } });
    fireEvent.click(screen.getByRole('button', { name: 'دخول' }));
    expect(await screen.findByText('البريد الإلكتروني أو كلمة المرور غير صحيحة.')).toBeTruthy();
    expect(push).not.toHaveBeenCalled();
  });

  it('forwards someone who is already signed in', async () => {
    stubApi(on('GET', /\/api\/auth\/me$/, { body: ADMIN }));
    wrap(<LoginForm />);
    await waitFor(() => expect(push).toHaveBeenCalledWith('/dashboard'));
  });

  it('shows the error state when the service is down', async () => {
    stubApi(signedOut, on('POST', /\/api\/auth\/login$/, { status: 503, body: { message: 'x' } }));
    wrap(<LoginForm />);
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.co' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'x' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('The service is not available right now. Please try again in a moment.')).toBeTruthy();
  });
});

describe('a session that ends', () => {
  it('stores when the token runs out after sign-in', async () => {
    stubApi(on('GET', /\/api\/auth\/me$/, { status: 401, body: {} }), on('POST', /\/api\/auth\/login$/, { body: { user: ADMIN, expiresAt: '2026-11-28T06:00:00.000Z' } }));
    wrap(<LoginForm />);
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.co' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'x' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    await waitFor(() => expect(push).toHaveBeenCalledWith('/dashboard'));
    expect(sessionStorage.getItem('rb_expires')).toBe('2026-11-28T06:00:00.000Z');
  });

  it('sends the user to sign-in the moment the token runs out, without waiting for a click, and revokes it', async () => {
    sessionStorage.setItem('rb_expires', new Date(Date.now() + 400).toISOString());
    const { calls } = stubApi(on('GET', /\/api\/auth\/me$/, { body: ADMIN }), on('POST', /\/api\/auth\/logout$/, { status: 204 }));
    wrap(<RequireRole roles={['TENANT_ADMIN']}><p>the page</p></RequireRole>);
    expect(await screen.findByText('the page')).toBeTruthy();
    await waitFor(() => expect(push).toHaveBeenCalledWith('/login'), { timeout: 3000 });
    expect(calls.some((c) => c.url.pathname === '/api/auth/logout')).toBe(true);
    expect(sessionStorage.getItem('rb_expired')).toBe('1');
  });

  it('sends the user to sign-in when a request answers 401 after they were signed in, and says why', async () => {
    let signedIn = true;
    stubApi((url) => (url.pathname === '/api/auth/me' ? (signedIn ? { body: ADMIN } : { status: 401, body: { message: 'Unauthorized' } }) : undefined));
    const { client } = wrapWithClient(<RequireRole roles={['TENANT_ADMIN']}><p>the page</p></RequireRole>);
    await screen.findByText('the page');
    signedIn = false;
    await client.invalidateQueries({ queryKey: ['me'] });
    await waitFor(() => expect(push).toHaveBeenCalledWith('/login'));
    expect(sessionStorage.getItem('rb_expired')).toBe('1');
  });

  it('tells the user on the sign-in page why they are there, once', async () => {
    sessionStorage.setItem('rb_expired', '1');
    stubApi(on('GET', /\/api\/auth\/me$/, { status: 401, body: {} }));
    const first = wrap(<LoginForm />);
    expect(screen.getByTestId('expired-notice').textContent).toBe('Your session has ended. Please sign in again.');
    first.unmount();
    wrap(<LoginForm />);
    expect(screen.queryByTestId('expired-notice')).toBeNull();
  });

  it('does not say the session ended to someone who simply was never signed in', async () => {
    stubApi(on('GET', /\/api\/auth\/me$/, { status: 401, body: {} }));
    wrap(<RequireRole roles={['TENANT_ADMIN']}><p>the page</p></RequireRole>);
    await waitFor(() => expect(push).toHaveBeenCalledWith('/login'));
    expect(sessionStorage.getItem('rb_expired')).toBeNull();
  });
});

describe('the role guard', () => {
  it('sends a signed-out visitor to sign in and shows nothing of the page', async () => {
    stubApi(on('GET', /\/api\/auth\/me$/, { status: 401, body: {} }));
    wrap(<RequireRole roles={['TENANT_ADMIN']}><p>secret page</p></RequireRole>);
    await waitFor(() => expect(push).toHaveBeenCalledWith('/login'));
    expect(screen.queryByText('secret page')).toBeNull();
  });
  it('sends a reseller away from the back office to the point of sale', async () => {
    stubApi(on('GET', /\/api\/auth\/me$/, { body: RESELLER }));
    wrap(<RequireRole roles={['SUPER_ADMIN', 'TENANT_ADMIN']}><p>secret page</p></RequireRole>);
    await waitFor(() => expect(push).toHaveBeenCalledWith('/pos/sell'));
    expect(screen.queryByText('secret page')).toBeNull();
  });
  it('shows the page to the right role', async () => {
    stubApi(on('GET', /\/api\/auth\/me$/, { body: ADMIN }));
    wrap(<RequireRole roles={['TENANT_ADMIN']}><p>the page</p></RequireRole>);
    expect(await screen.findByText('the page')).toBeTruthy();
  });
  it('offers a retry when the account cannot be loaded', async () => {
    stubApi(on('GET', /\/api\/auth\/me$/, { status: 502, body: {} }));
    wrap(<RequireRole roles={['TENANT_ADMIN']}><p>the page</p></RequireRole>);
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
  });
});
