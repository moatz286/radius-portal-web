'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState, type ReactNode } from 'react';
import { Link, usePathname } from '@/i18n/navigation';
import { GlobalSearch } from './global-search';
import { ImpersonationBanner } from './impersonation';
import { NoticeBanner } from './notices';
import { listTenants, signOut } from '@/lib/admin-api';
import type { Role } from '@/lib/admin-types';
import { BrandLogo } from '@/components/ui/brand-logo';
import { Button, cx } from '@/components/ui/ui';
import { useResetSession, useScope } from './auth';
import { useNavBadges } from './nav-badges';

interface NavItem {
  key: string;
  href: string;
  roles: Role[];
  /** A staff role must hold this to see the page. */
  permission?: string;
}

const ADMIN_ROLES: Role[] = ['SUPER_ADMIN', 'TENANT_ADMIN'];

export const ADMIN_NAV: NavItem[] = [
  { key: 'dashboard', href: '/dashboard', roles: ADMIN_ROLES },
  { key: 'payments', href: '/payments', roles: ['SUPER_ADMIN'] },
  { key: 'subscribers', href: '/subscribers', roles: ADMIN_ROLES },
  { key: 'vouchers', href: '/vouchers', roles: ADMIN_ROLES },
  { key: 'sell', href: '/pos/sell', roles: ADMIN_ROLES },
  { key: 'shifts', href: '/shifts', roles: ADMIN_ROLES },
  { key: 'sessions', href: '/sessions', roles: ADMIN_ROLES },
  { key: 'logins', href: '/logins', roles: ADMIN_ROLES },
  { key: 'plans', href: '/plans', roles: ADMIN_ROLES },
  { key: 'cards', href: '/card-designs', roles: ADMIN_ROLES, permission: 'cards.manage' },
  { key: 'addons', href: '/addons', roles: ADMIN_ROLES, permission: 'subscribers.setup' },
  { key: 'resellers', href: '/resellers', roles: ADMIN_ROLES },
  { key: 'outlets', href: '/outlets', roles: ADMIN_ROLES },
  { key: 'ledger', href: '/ledger', roles: ADMIN_ROLES },
  { key: 'expenses', href: '/expenses', roles: ADMIN_ROLES, permission: 'expenses.manage' },
  { key: 'support', href: '/support', roles: ADMIN_ROLES, permission: 'support.manage' },
  { key: 'hotspot', href: '/hotspot', roles: ADMIN_ROLES, permission: 'hotspot.manage' },
  { key: 'activity', href: '/activity', roles: ADMIN_ROLES, permission: 'audit.view' },
  { key: 'reports', href: '/reports', roles: ADMIN_ROLES, permission: 'reports.view' },
  { key: 'monitoring', href: '/monitoring', roles: ADMIN_ROLES, permission: 'devices.manage' },
  { key: 'devices', href: '/nas', roles: ADMIN_ROLES, permission: 'devices.manage' },
  { key: 'settings', href: '/settings', roles: ADMIN_ROLES },
  { key: 'billing', href: '/billing', roles: ['TENANT_ADMIN'], permission: 'owner-only' },
  { key: 'platform', href: '/system', roles: ['SUPER_ADMIN'] },
  { key: 'tenants', href: '/tenants', roles: ['SUPER_ADMIN'] },
  { key: 'invoices', href: '/provider-invoices', roles: ['SUPER_ADMIN'] },
  { key: 'tiers', href: '/packages', roles: ['SUPER_ADMIN'] },
  { key: 'news', href: '/news', roles: ['SUPER_ADMIN'] },
  { key: 'signups', href: '/signup-requests', roles: ['SUPER_ADMIN'] },
];

const SELLERS: Role[] = ['RESELLER', 'TENANT_ADMIN', 'SUPER_ADMIN'];

/** The till. A reseller sells from a wallet; a provider admin sells directly. A platform operator has no till of their own. */
export const POS_NAV: NavItem[] = [
  { key: 'sell', href: '/pos/sell', roles: SELLERS },
  { key: 'shift', href: '/pos/shift', roles: ['RESELLER', 'TENANT_ADMIN'] },
  { key: 'wallet', href: '/pos/wallet', roles: ['RESELLER'] },
  { key: 'printers', href: '/pos/printers', roles: SELLERS },
  { key: 'backOffice', href: '/dashboard', roles: ['TENANT_ADMIN', 'SUPER_ADMIN'] },
];

function TenantPicker() {
  const t = useTranslations('Admin');
  const { tenantId, setTenantId } = useScope();
  const tenants = useQuery({ queryKey: ['tenants'], queryFn: listTenants, staleTime: 60_000 });
  // Nobody should have to pick before seeing anything: until a provider is chosen, work in the newest one, which is
  // the one that has just signed up. The choice can still be changed here.
  useEffect(() => {
    const list = tenants.data;
    if (!list?.length || (tenantId && list.some((x) => x.id === tenantId))) return;
    setTenantId(list.reduce((a, b) => (b.createdAt > a.createdAt ? b : a)).id);
  }, [tenants.data, tenantId, setTenantId]);
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="sr-only sm:not-sr-only">{t('shell.tenant')}</span>
      <select
        value={tenantId ?? ''}
        onChange={(e) => setTenantId(e.target.value || undefined)}
        className="min-h-10 max-w-44 rounded-lg border border-zinc-300 bg-white px-2 dark:border-zinc-700 dark:bg-zinc-900"
        aria-label={t('shell.tenant')}
      >
        <option value="">{tenants.isPending ? t('state.loading') : t('shell.chooseTenant')}</option>
        {tenants.data?.map((x) => (
          <option key={x.id} value={x.id}>
            {x.name}
          </option>
        ))}
      </select>
    </label>
  );
}

/** The frame around the admin and point-of-sale screens: title bar, menu, language, sign-out. */
export function Shell({ nav, namespace, children }: { nav: NavItem[]; namespace: 'Admin.nav' | 'Pos.nav'; children: ReactNode }) {
  const t = useTranslations('Admin');
  const tn = useTranslations(namespace);
  const locale = useLocale();
  const other = locale === 'ar' ? 'en' : 'ar';
  const pathname = usePathname();
  const { user } = useScope();
  const reset = useResetSession();
  const [open, setOpen] = useState(false);
  const out = useMutation({
    mutationFn: signOut,
    onSettled: () => {
      reset();
      // A full page load, so nothing from this session is left in memory and no screen reacts to being signed out.
      window.location.replace(`/${locale}/login`);
    },
  });
  // On a phone the menu is a drawer over the page: it closes on a tap outside, on Escape and when a page is chosen (the links close it), and the page behind does not scroll.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [open]);
  const badges = useNavBadges(user);
  const items = nav.filter((n) => n.roles.includes(user.role) && (!n.permission || !user.permissions || user.permissions.includes(n.permission)));

  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-zinc-200 bg-white px-3 py-2 md:hidden dark:border-zinc-800 dark:bg-zinc-900">
        <button type="button" aria-expanded={open} aria-controls="main-nav" onClick={() => setOpen((o) => !o)} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-zinc-300 bg-white px-3 text-sm font-semibold shadow-sm dark:border-zinc-700 dark:bg-zinc-900">
          <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
          {t('shell.menu')}
        </button>
        {user.role === 'SUPER_ADMIN' && <TenantPicker />}
      </header>
      <div aria-hidden="true" onClick={() => setOpen(false)} className={cx('fixed inset-0 z-40 bg-black/50 transition-opacity md:hidden', open ? 'opacity-100' : 'pointer-events-none opacity-0')} />
      <nav
        id="main-nav"
        aria-label={t('shell.navigation')}
        className={cx(
          'fixed inset-y-0 start-0 z-50 w-72 max-w-[85vw] overflow-y-auto overscroll-contain border-sidebar-border bg-gradient-to-b from-sidebar to-[#071620] p-3 text-sidebar-foreground shadow-xl transition-transform duration-200',
          'md:sticky md:top-0 md:z-auto md:h-dvh md:w-60 md:max-w-none md:shrink-0 md:translate-x-0 md:border-e md:shadow-none md:visible',
          open ? 'translate-x-0' : 'max-md:invisible max-md:ltr:-translate-x-full max-md:rtl:translate-x-full',
        )}
      >
        <div className="mb-3 flex items-center justify-between px-2">
          <BrandLogo locale={locale} name={t('shell.brand')} onDark className="h-9 w-auto" />
          <button type="button" onClick={() => setOpen(false)} aria-label={t('actions.close')} className="inline-flex h-11 w-11 items-center justify-center rounded-xl hover:bg-sidebar-accent md:hidden">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>
        <ul className="flex flex-col gap-1">
          {items.map((n) => {
            const active = pathname === n.href || pathname.startsWith(`${n.href}/`);
            return (
              <li key={n.key}>
                <Link
                  href={n.href}
                  onClick={() => setOpen(false)}
                  aria-current={active ? 'page' : undefined}
                  className={cx('flex min-h-11 items-center rounded-xl px-3 text-sm font-medium', active ? 'bg-sidebar-primary/15 text-sidebar-primary shadow-[inset_3px_0_0_0_var(--accent)] rtl:shadow-[inset_-3px_0_0_0_var(--accent)]' : 'text-sidebar-foreground/85 hover:bg-sidebar-accent hover:text-sidebar-foreground')}
                >
                  {tn(n.key as 'dashboard')}
                  {(badges[n.key] ?? 0) > 0 && <span className="ms-auto min-w-6 rounded-full bg-red-600 px-2 py-0.5 text-center text-xs font-bold text-white" aria-label={t('shell.badge', { count: badges[n.key]! })}>{badges[n.key]}</span>}
                </Link>
              </li>
            );
          })}
        </ul>
        <div className="mt-4 flex flex-col gap-2 border-t border-sidebar-border pt-3">
          <p dir="ltr" className="truncate px-2 text-start text-xs text-sidebar-foreground/70" title={user.email}>
            {user.email}
          </p>
          <p className="px-2 text-xs text-sidebar-foreground/70">{t(`roles.${user.role}` as 'roles.TENANT_ADMIN')}</p>
          <Link href={pathname} locale={other} lang={other} className="flex min-h-11 items-center rounded-xl border border-sidebar-border px-3 text-sm hover:bg-sidebar-accent">
            {t('shell.language')}
          </Link>
          <Button variant="secondary" className="border-sidebar-border bg-sidebar-accent text-sidebar-foreground hover:bg-sidebar-border dark:border-sidebar-border dark:bg-sidebar-accent dark:text-sidebar-foreground dark:hover:bg-sidebar-border" onClick={() => out.mutate()} disabled={out.isPending}>
            {t('shell.signOut')}
          </Button>
        </div>
      </nav>
      <div className="flex min-w-0 flex-1 flex-col">
        {user.role === 'SUPER_ADMIN' && (
          <div className="hidden justify-end border-b border-zinc-200 bg-white px-6 py-2 md:flex dark:border-zinc-800 dark:bg-zinc-900">
            <TenantPicker />
          </div>
        )}
        <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-5 px-4 py-5 md:px-6">
          <ImpersonationBanner user={user} />
          <NoticeBanner userId={user.id} />
          {namespace === 'Admin.nav' && <GlobalSearch />}
          {children}
        </main>
      </div>
    </div>
  );
}

/** Admin screens that act on a tenant wait for a super admin to choose one. */
export function NeedsTenant({ children }: { children: ReactNode }) {
  const t = useTranslations('Admin.shell');
  const { ready } = useScope();
  if (!ready) {
    return (
      <div className="rounded-2xl border border-dashed border-zinc-300 p-8 text-center dark:border-zinc-700">
        <p className="font-semibold">{t('chooseTenantTitle')}</p>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{t('chooseTenantHint')}</p>
      </div>
    );
  }
  return <>{children}</>;
}
