/**
 * Left navigation for the super admin console (a drawer on small screens, sticky full-height on
 * desktop), styled like the client app's sidebar.
 *
 * Layout, top to bottom:
 *   brand · Menu (Dashboard, Clients, Follow-ups, Users, Plans, Insurance masters) ·
 *   Sales team (Staff) · Platform (Provisioning, Atlas organizations, System health, Settings) ·
 *   footer: the signed-in person's name and email, sign out, theme switch.
 * Insuraa staff (sales executives) see only: Dashboard, My clients, Follow-ups, Settings.
 */
'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LayoutDashboard, Users, Building2, Server, CreditCard, Settings, LogOut, Shield, Cog, Cloud, X, Library, CalendarClock, BadgeCheck } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { cn, STAFF_ROLE_LABELS } from '@/lib/utils';
import { isStaff } from '@/lib/roles';
import { ThemeSwitch } from './ThemeSwitch';

export interface SidebarProps {
  isOpen: boolean;
  onClose?: () => void;
}

type Item = { name: string; href: string; icon: typeof Users };

const MENU: Item[] = [
  { name: 'Dashboard', href: '/', icon: LayoutDashboard },
  { name: 'Clients', href: '/tenants', icon: Building2 },
  { name: 'Follow-ups', href: '/follow-ups', icon: CalendarClock },
  { name: 'Users', href: '/users', icon: Users },
  { name: 'Plans', href: '/plans', icon: CreditCard },
  { name: 'Insurance masters', href: '/masters', icon: Library },
];

const SALES_TEAM: Item[] = [{ name: 'Staff', href: '/staff', icon: BadgeCheck }];

const STAFF_MENU: Item[] = [
  { name: 'Dashboard', href: '/', icon: LayoutDashboard },
  { name: 'My clients', href: '/clients', icon: Building2 },
  { name: 'Follow-ups', href: '/follow-ups', icon: CalendarClock },
  { name: 'Settings', href: '/settings', icon: Settings },
];

const PLATFORM: Item[] = [
  { name: 'Provisioning', href: '/provisioning', icon: Cog },
  { name: 'Atlas organizations', href: '/atlas', icon: Cloud },
  { name: 'System health', href: '/system', icon: Server },
  { name: 'Settings', href: '/settings', icon: Settings },
];

const isActive = (href: string, pathname: string) => (href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`));

const SectionHead = ({ children }: { children: React.ReactNode }) => <p className="px-3.5 pb-2 text-xs font-semibold text-slate-500">{children}</p>;

export const Sidebar: React.FC<SidebarProps> = ({ isOpen, onClose }) => {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const staff = isStaff(user);

  const link = (item: Item) => {
    const Icon = item.icon;
    const active = isActive(item.href, pathname);
    return (
      <Link
        key={item.href}
        href={item.href}
        onClick={onClose}
        aria-current={active ? 'page' : undefined}
        className={cn(
          'group flex h-10 items-center gap-3 rounded-xl px-3.5 text-[13.5px] font-semibold transition-colors duration-150',
          active ? 'bg-white text-slate-900 shadow-card' : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
        )}
      >
        <Icon className={cn('w-[18px] h-[18px] shrink-0', active ? 'text-primary-600' : 'text-slate-500 group-hover:text-slate-700')} />
        <span className="truncate">{item.name}</span>
      </Link>
    );
  };

  return (
    <>
      {isOpen && <div onClick={onClose} className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[2px] lg:hidden" />}

      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-[264px] flex-col bg-slate-50 border-r border-slate-900/[0.08] transition-transform duration-300 ease-[cubic-bezier(.22,1,.36,1)]',
          'lg:sticky lg:top-0 lg:h-screen lg:translate-x-0',
          isOpen ? 'translate-x-0 shadow-lift lg:shadow-none' : '-translate-x-full'
        )}
        aria-label="Sidebar"
      >
        <div className="flex items-center justify-between px-5 pt-6 pb-2">
          <Link href="/" className="flex items-center gap-2.5 rounded-xl" onClick={onClose}>
            <span className="w-9 h-9 rounded-[11px] bg-primary-600 text-white flex items-center justify-center">
              <Shield className="w-[18px] h-[18px]" />
            </span>
            <span className="text-[19px] font-bold tracking-tight text-slate-900">
              Insuraa<span className="ml-1 align-middle text-[12px] font-bold text-primary-700 bg-primary-50 px-1.5 py-0.5 rounded-full">Admin</span>
            </span>
          </Link>
          <button type="button" onClick={onClose} aria-label="Close menu" className="lg:hidden rounded-lg p-1.5 text-slate-500 hover:bg-slate-100">
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 [scrollbar-width:none]" aria-label="Main">
          {staff ? (
            <div className="py-4 space-y-0.5">
              <SectionHead>Menu</SectionHead>
              {STAFF_MENU.map(link)}
            </div>
          ) : (
            <>
              <div className="py-4 border-b border-slate-900/[0.08] space-y-0.5">
                <SectionHead>Menu</SectionHead>
                {MENU.map(link)}
              </div>
              <div className="py-4 border-b border-slate-900/[0.08] space-y-0.5">
                <SectionHead>Sales team</SectionHead>
                {SALES_TEAM.map(link)}
              </div>
              <div className="py-4 space-y-0.5">
                <SectionHead>Platform</SectionHead>
                {PLATFORM.map(link)}
              </div>
            </>
          )}
        </nav>

        <div className="border-t border-slate-900/[0.08] p-3 space-y-2">
          <div className="flex items-center gap-3 rounded-xl px-2 py-1.5 min-w-0">
            <span className="w-9 h-9 rounded-full bg-tile-2 text-slate-900 font-bold text-[13px] flex items-center justify-center shrink-0">{user?.name ? user.name.charAt(0).toUpperCase() : 'S'}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-semibold text-slate-900 truncate">{user?.name || 'Super Admin'}</span>
              <span className="block text-[13px] text-slate-500 truncate">{user?.email}</span>
              {staff && <span className="block text-[12px] font-semibold text-primary-700 truncate">{STAFF_ROLE_LABELS[user?.platformRole ?? ''] ?? 'Staff'}</span>}
            </span>
            <button onClick={logout} title="Sign out" aria-label="Sign out" className="rounded-lg p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-700 transition-colors">
              <LogOut className="w-4 h-4" />
            </button>
          </div>
          <ThemeSwitch />
        </div>
      </aside>
    </>
  );
};
