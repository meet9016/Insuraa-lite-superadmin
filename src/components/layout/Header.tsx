/**
 * Top bar for the super admin console (sticky, on the canvas colour), styled like the client app's.
 *
 * Left: mobile menu toggle, then breadcrumbs — "Super Admin" / the current page.
 * Right: a search pill that opens Clients filtered by the text, the theme button and the admin's avatar.
 */
'use client';

import React, { useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Menu, Search, ChevronRight } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { ThemeSwitch } from './ThemeSwitch';
import { isStaff } from '@/lib/roles';
import { STAFF_ROLE_LABELS } from '@/lib/utils';

interface HeaderProps {
  onToggleSidebar: () => void;
}

const PAGES: [RegExp, string][] = [
  [/^\/$/, 'Overview'],
  [/^\/tenants\/[^/]+/, 'Client'],
  [/^\/tenants/, 'Clients'],
  [/^\/clients\/[^/]+/, 'Client'],
  [/^\/clients/, 'My clients'],
  [/^\/follow-ups/, 'Follow-ups'],
  [/^\/staff/, 'Staff'],
  [/^\/users/, 'Users'],
  [/^\/plans/, 'Plans'],
  [/^\/masters/, 'Insurance masters'],
  [/^\/provisioning/, 'Provisioning'],
  [/^\/atlas/, 'Atlas organizations'],
  [/^\/system/, 'System health'],
  [/^\/settings/, 'Settings'],
];
const pageTitle = (path: string) => PAGES.find(([rx]) => rx.test(path))?.[1] ?? '';

export const Header: React.FC<HeaderProps> = ({ onToggleSidebar }) => {
  const { user } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [query, setQuery] = useState('');
  const title = pageTitle(pathname);
  const staff = isStaff(user);
  const listPath = staff ? '/clients' : '/tenants';

  const search = (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    router.push(q ? `${listPath}?search=${encodeURIComponent(q)}` : listPath);
  };

  return (
    <header className="sticky top-0 z-30 bg-slate-50/85 backdrop-blur-md supports-[backdrop-filter]:bg-slate-50/75">
      <div className="flex min-h-[64px] lg:min-h-[76px] items-center gap-3 px-3 sm:px-5 lg:px-8">
        <button onClick={onToggleSidebar} aria-label="Toggle Sidebar" className="rounded-xl p-2 text-slate-600 hover:bg-slate-100 lg:hidden">
          <Menu className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-1.5 min-w-0 text-[13px] font-semibold text-slate-500">
          <span className="px-2 py-1.5 truncate">{staff ? 'Insuraa' : 'Super Admin'}</span>
          {title && (
            <>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="text-slate-900 truncate">{title}</span>
            </>
          )}
        </div>

        <div className="flex-1" />

        <form onSubmit={search} role="search" className="hidden md:flex items-center gap-2.5 h-11 w-[min(380px,30vw)] rounded-full bg-white shadow-card pl-4 pr-2 text-slate-500 focus-within:ring-2 focus-within:ring-primary-500/30">
          <Search className="w-4 h-4 shrink-0" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={staff ? 'Search my clients…' : 'Search clients by company, owner or phone…'}
            aria-label="Search clients"
            className="flex-1 min-w-0 bg-transparent text-[13.5px] font-medium text-slate-900 placeholder:text-slate-500 outline-none"
          />
          <kbd className="hidden lg:inline rounded-md bg-slate-100 px-1.5 py-0.5 text-[12px] font-semibold text-slate-500">Enter</kbd>
        </form>

        <ThemeSwitch compact />

        <div className="flex items-center gap-2.5 pl-1" title={user?.email ?? ''}>
          <span className="w-10 h-10 rounded-full bg-tile-1 text-slate-900 font-bold text-[13px] flex items-center justify-center">{user?.name ? user.name.charAt(0).toUpperCase() : 'S'}</span>
          <span className="hidden xl:block leading-tight">
            <span className="block text-[13px] font-semibold text-slate-900">{user?.name || 'Super Admin'}</span>
            <span className="block text-[13px] text-slate-500">{staff ? STAFF_ROLE_LABELS[user?.platformRole ?? ''] ?? 'Staff' : 'Super admin'}</span>
          </span>
        </div>
      </div>
    </header>
  );
};
