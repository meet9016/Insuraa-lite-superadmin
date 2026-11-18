/**
 * Filters and sort for a client list (the backend's crm.validation.ts clientListFilters): search,
 * assigned staff (super admin only), account, billing, activity, follow-up and sort. The values
 * live in the page (and in the URL), so links like /tenants?activity=never open filtered.
 * useClientFilters() keeps them in step with the URL.
 */
'use client';

import React, { useEffect, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Search, X } from 'lucide-react';
import { Dropdown } from '@/components/ui/Dropdown';
import { LIFECYCLE_STATES, StaffRef } from '@/types';
import { stateLabel } from '@/lib/utils';

export interface ClientFilterValues {
  search: string;
  state: string;
  staffId: string;
  account: string;
  billing: string;
  activity: string;
  followUp: string;
  sort: string;
}

const KEYS: (keyof ClientFilterValues)[] = ['search', 'state', 'staffId', 'account', 'billing', 'activity', 'followUp', 'sort'];
export const EMPTY_FILTERS: ClientFilterValues = { search: '', state: '', staffId: '', account: '', billing: '', activity: '', followUp: '', sort: 'newest' };

/** Filters in the URL (?activity=never&sort=least_active ...); changing one resets the page. */
export function useClientFilters() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const fromUrl = (): ClientFilterValues => Object.fromEntries(KEYS.map((k) => [k, params.get(k) ?? EMPTY_FILTERS[k]])) as unknown as ClientFilterValues;
  const [filters, setFilters] = useState<ClientFilterValues>(fromUrl);
  const key = params.toString();
  useEffect(() => {
    setFilters(fromUrl());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const update = (patch: Partial<ClientFilterValues>) => {
    const next = { ...filters, ...patch };
    setFilters(next);
    const q = new URLSearchParams();
    for (const k of KEYS) if (next[k] && next[k] !== EMPTY_FILTERS[k]) q.set(k, next[k]);
    router.replace(q.toString() ? `${pathname}?${q}` : pathname, { scroll: false });
  };
  /** The query for the API (empty values left out). */
  const query = Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== '')) as Record<string, string>;
  return { filters, update, query, active: KEYS.some((k) => k !== 'sort' && filters[k] !== '') };
}

const box = 'rounded-xl border border-slate-900/[0.12] bg-white px-3 py-2 text-xs';

export function ClientFilters({ filters, update, active, staffOptions, showState = false }: { filters: ClientFilterValues; update: (p: Partial<ClientFilterValues>) => void; active: boolean; staffOptions?: StaffRef[]; showState?: boolean }) {
  const [text, setText] = useState(filters.search);
  useEffect(() => setText(filters.search), [filters.search]);
  // Search after a short pause in typing.
  useEffect(() => {
    if (text === filters.search) return;
    const t = setTimeout(() => update({ search: text }), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  return (
    <div className="space-y-3">
      <div className="flex flex-col lg:flex-row gap-3 lg:items-center">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            aria-label="Search clients"
            placeholder="Search by company, owner name or email, phone…"
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="w-full rounded-xl border border-slate-900/[0.12] bg-white pl-9 pr-4 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
          />
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-500 whitespace-nowrap">Sort</span>
          <Dropdown aria-label="Sort" value={filters.sort} onChange={(e) => update({ sort: e.target.value })} className={box}>
            <option value="newest">Newest clients</option>
            <option value="oldest">Oldest clients</option>
            <option value="recently_active">Most recently active</option>
            <option value="least_active">Least recently active</option>
            <option value="next_follow_up">Upcoming follow-ups</option>
          </Dropdown>
        </div>
      </div>
      <div className="flex flex-wrap gap-2 items-center">
        {staffOptions && (
          <Dropdown aria-label="Assigned staff" value={filters.staffId} onChange={(e) => update({ staffId: e.target.value })} className={box}>
            <option value="">All staff</option>
            <option value="unassigned">Unassigned</option>
            {staffOptions.map((s) => (
              <option key={s.id} value={s.id}>{s.name}{s.status !== 'active' ? ' (deactivated)' : ''}</option>
            ))}
          </Dropdown>
        )}
        <Dropdown aria-label="Account" value={filters.account} onChange={(e) => update({ account: e.target.value })} className={box}>
          <option value="">Active &amp; inactive</option>
          <option value="active">Active accounts</option>
          <option value="inactive">Inactive accounts</option>
        </Dropdown>
        <Dropdown aria-label="Billing" value={filters.billing} onChange={(e) => update({ billing: e.target.value })} className={box}>
          <option value="">Trial, paid &amp; expired</option>
          <option value="trial">On trial</option>
          <option value="paid">Paid</option>
          <option value="expired">Trial expired</option>
        </Dropdown>
        <Dropdown aria-label="Software usage" value={filters.activity} onChange={(e) => update({ activity: e.target.value })} className={box}>
          <option value="">Any usage</option>
          <option value="active">Active in last 7 days</option>
          <option value="never">Never logged in</option>
          <option value="inactive_7">Inactive 7+ days</option>
          <option value="inactive_15">Inactive 15+ days</option>
          <option value="inactive_30">Inactive 30+ days</option>
        </Dropdown>
        <Dropdown aria-label="Follow-up" value={filters.followUp} onChange={(e) => update({ followUp: e.target.value })} className={box}>
          <option value="">Any follow-up</option>
          <option value="due_today">Follow-up due today</option>
          <option value="overdue">Follow-up overdue</option>
          <option value="scheduled">Has a follow-up</option>
          <option value="none">No follow-up</option>
        </Dropdown>
        {showState && (
          <Dropdown aria-label="Lifecycle state" value={filters.state} onChange={(e) => update({ state: e.target.value })} className={box}>
            <option value="">All states</option>
            {LIFECYCLE_STATES.map((s) => (
              <option key={s} value={s}>{stateLabel(s)}</option>
            ))}
          </Dropdown>
        )}
        {active && (
          <button type="button" onClick={() => update({ ...EMPTY_FILTERS, sort: filters.sort })} className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-rose-600 px-2 py-1.5">
            <X className="w-3.5 h-3.5" /> Clear filters
          </button>
        )}
      </div>
    </div>
  );
}
