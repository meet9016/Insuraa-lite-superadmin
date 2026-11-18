/**
 * The sales executive's dashboard (GET /v1/platform/crm/dashboard): their assigned clients by
 * software usage (active in the last 7 days, inactive, never logged in), follow-ups due today and
 * overdue (with Complete right there), clients that need attention (not using Insuraa and not
 * contacted for 7+ days) and the clients contacted most recently. Every tile opens the matching
 * filtered list. All figures come from recorded activity, notes and follow-ups.
 */
'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, ArrowRight, Building2, CalendarClock, CircleSlash, Clock, PhoneCall, RefreshCw, Zap } from 'lucide-react';
import api, { getErrorMessage } from '@/lib/api';
import { ClientBrief, CrmDashboard } from '@/types';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { StatCard } from '@/components/ui/StatCard';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { useAuth } from '@/context/AuthContext';
import { FollowUpTable } from './FollowUpTable';
import { formatDateTime, formatNumber, stateLabel, tenantStatusVariant, timeAgo } from '@/lib/utils';

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

function ClientList({ clients, empty, detail }: { clients: ClientBrief[]; empty: string; detail: (c: ClientBrief) => React.ReactNode }) {
  if (clients.length === 0) return <p className="text-[13px] text-slate-500 py-6 text-center">{empty}</p>;
  return (
    <ul className="divide-y divide-slate-900/[0.06]">
      {clients.map((c) => (
        <li key={c.id}>
          <Link href={`/clients/${c.id}`} className="flex items-center justify-between gap-3 py-2.5 px-2 -mx-2 rounded-lg hover:bg-slate-100/60">
            <span className="min-w-0">
              <span className="block font-semibold text-[13.5px] text-slate-900 truncate">{c.name}</span>
              <span className="block text-[12px] text-slate-500">{detail(c)}</span>
            </span>
            <Badge variant={tenantStatusVariant(c.lifecycleState)}>{stateLabel(c.lifecycleState)}</Badge>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function StaffDashboard() {
  const { user } = useAuth();
  const [data, setData] = useState<CrmDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/v1/platform/crm/dashboard');
      setData(res.data.data);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load your dashboard.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const c = data?.clients;
  const v = (n?: number) => (data ? formatNumber(n ?? 0) : '—');
  const urgent = data ? [...data.overdueFollowUps, ...data.todayFollowUps] : [];

  return (
    <div className="space-y-5">
      <section className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4 ins-fade-in">
        <div>
          <p className="text-[13.5px] font-semibold text-slate-500">{greeting()}, {user?.name?.split(' ')[0] ?? 'there'}</p>
          <h1 className="text-[28px] sm:text-[34px] font-semibold tracking-tight text-slate-900 leading-tight mt-0.5">Your day</h1>
          <p className="text-[13px] text-slate-600 mt-2">Follow-ups to make and clients who need a nudge.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={load} isLoading={loading} className="rounded-full">{!loading && <RefreshCw className="w-4 h-4 mr-2" />} Refresh</Button>
          <Link href="/follow-ups" className="inline-flex items-center gap-2 h-10 rounded-full bg-primary-600 px-4 text-[13px] font-semibold text-white hover:bg-primary-700">
            <CalendarClock className="w-4 h-4" /> Follow-ups
          </Link>
        </div>
      </section>

      {error && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center justify-between gap-3">{error}<Button size="sm" variant="outline" onClick={load}>Retry</Button></div>}
      {notice && <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs" role="status">{notice}</div>}

      <section className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3 sm:gap-[18px]">
        <StatCard tone={1} icon={<Building2 />} title="Assigned clients" value={v(c?.total)} href="/clients" />
        <StatCard tone={2} icon={<Zap />} title="Active" value={v(c?.active)} subtitle={`Used in last ${data?.activeWindowDays ?? 7} days`} href="/clients?activity=active" />
        <StatCard tone={4} icon={<Clock />} title="Inactive" value={v(c?.inactive)} subtitle={`No use for ${data?.activeWindowDays ?? 7}+ days`} href="/clients?activity=inactive_7&sort=least_active" />
        <StatCard tone={4} icon={<CircleSlash />} title="Never logged in" value={v(c?.neverLoggedIn)} href="/clients?activity=never" />
        <StatCard tone={3} icon={<CalendarClock />} title="Due today" value={v(data?.followUps.dueToday)} href="/follow-ups?view=today" />
        <StatCard tone={1} icon={<AlertTriangle />} title="Overdue" value={v(data?.followUps.overdue)} subtitle={data?.followUps.overdue ? 'Call these first' : 'All caught up'} href="/follow-ups?view=overdue" />
      </section>

      <Card>
        <CardHeader>
          <span className="flex items-center gap-2"><PhoneCall className="w-4 h-4 text-primary-600" /> To do now</span>
          <Link href="/follow-ups" className="inline-flex items-center gap-1 text-[13px] font-semibold text-primary-700 hover:underline">All follow-ups <ArrowRight className="w-3.5 h-3.5" /></Link>
        </CardHeader>
        <FollowUpTable compact items={urgent} loading={loading} onChanged={(m) => { setNotice(m); load(); }} emptyText="Nothing overdue and nothing left for today." />
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card>
          <CardHeader>
            <span className="flex items-center gap-2"><AlertTriangle className="w-4 h-4 text-amber-600" /> Needs attention</span>
            <Link href="/clients?activity=inactive_7&sort=least_active" className="inline-flex items-center gap-1 text-[13px] font-semibold text-primary-700 hover:underline">Inactive clients <ArrowRight className="w-3.5 h-3.5" /></Link>
          </CardHeader>
          <CardContent className="py-3">
            {!data ? <p className="text-[13px] text-slate-400 py-6 text-center">Loading…</p> : (
              <ClientList
                clients={data.needsAttention}
                empty="Every client used Insuraa or was contacted in the last week."
                detail={(x) => (
                  <span title={x.lastActiveAt ? formatDateTime(x.lastActiveAt) : undefined}>
                    {x.lastActiveAt ? `last active ${timeAgo(x.lastActiveAt).toLowerCase()}` : 'never logged in'} · {x.lastInteractionAt ? `contacted ${timeAgo(x.lastInteractionAt).toLowerCase()}` : 'never contacted'}
                  </span>
                )}
              />
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><span className="flex items-center gap-2"><PhoneCall className="w-4 h-4 text-emerald-600" /> Recently contacted</span></CardHeader>
          <CardContent className="py-3">
            {!data ? <p className="text-[13px] text-slate-400 py-6 text-center">Loading…</p> : (
              <ClientList
                clients={data.recentlyContacted}
                empty="No interactions recorded yet. Open a client and add a note after each call."
                detail={(x) => <span title={x.lastInteractionAt ? formatDateTime(x.lastInteractionAt) : undefined}>contacted {timeAgo(x.lastInteractionAt).toLowerCase()}{x.nextFollowUpAt ? ` · next follow-up ${timeAgo(x.nextFollowUpAt).toLowerCase()}` : ''}</span>}
              />
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
