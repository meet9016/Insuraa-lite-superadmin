/**
 * Platform dashboard (GET /v1/platform/dashboard), laid out like the client app's overview:
 * a greeting, four pastel KPI tiles (clients, monthly recurring revenue, trial conversions in the
 * last 30 days, users and customers), clients by lifecycle state (only states that have clients;
 * each opens the filtered Clients list) and trials ending in the next 3 days, then Sales &
 * engagement (components/crm/SalesOverviewSection.tsx: client usage, follow-ups, staff performance).
 * Insuraa staff (sales executives) get their own dashboard here instead (StaffDashboard).
 */
'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Building2, IndianRupee, TrendingUp, Users, RefreshCw, Clock, ArrowRight } from 'lucide-react';
import api from '@/lib/api';
import { DashboardData, LIFECYCLE_STATES } from '@/types';
import { Card, CardHeader, CardContent } from '@/components/ui/Card';
import { StatCard } from '@/components/ui/StatCard';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/context/AuthContext';
import { isStaff } from '@/lib/roles';
import { StaffDashboard } from '@/components/crm/StaffDashboard';
import { SalesOverviewSection } from '@/components/crm/SalesOverviewSection';
import { formatDate, formatNumber, formatPaise, stateLabel, tenantStatusVariant } from '@/lib/utils';
import { LoadingBlock } from '@/components/ui/States';

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

export default function DashboardPage() {
  const { user } = useAuth();
  return isStaff(user) ? <StaffDashboard /> : <SuperAdminDashboard />;
}

function SuperAdminDashboard() {
  const { user } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/v1/platform/dashboard');
      setData(res.data.data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const byState = data?.tenantsByStatus;
  const totalClients = byState ? Object.values(byState).reduce((a, b) => a + (b ?? 0), 0) : 0;
  const onTrial = (byState?.ACTIVE_TRIAL ?? 0) + (byState?.TRIAL_EXPIRING ?? 0);
  const cleanup = byState?.CLEANUP_ELIGIBLE ?? 0;
  const states = LIFECYCLE_STATES.filter((s) => (byState?.[s] ?? 0) > 0);
  const firstName = user?.name?.split(' ')[0] ?? 'there';

  return (
    <div className="space-y-5">
      <section className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4 ins-fade-in">
        <div className="min-w-0">
          <p className="text-[13.5px] font-semibold text-slate-500">
            {greeting()}, {firstName}
          </p>
          <h1 className="text-[28px] sm:text-[34px] font-semibold tracking-tight text-slate-900 leading-tight mt-0.5">Overview</h1>
          <p className="text-[13px] text-slate-600 mt-2">Clients, trials and revenue across Insuraa.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={load} isLoading={loading} className="rounded-full">
            {!loading && <RefreshCw className="w-4 h-4 mr-2" />} Refresh
          </Button>
          <Link href="/tenants" className="inline-flex items-center gap-2 h-10 rounded-full bg-primary-600 px-4 text-[13px] font-semibold text-white hover:bg-primary-700">
            <Building2 className="w-4 h-4" /> Clients
          </Link>
        </div>
      </section>

      <section className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-[18px]">
        <StatCard tone={1} icon={<Building2 />} title="Clients" value={data ? formatNumber(totalClients) : '—'} subtitle={data ? `${onTrial} on trial${cleanup ? ` · ${cleanup} awaiting cleanup review` : ''}` : 'Loading…'} href="/tenants" />
        <StatCard tone={2} icon={<IndianRupee />} title="Monthly revenue" value={data ? formatPaise(data.mrrInPaise) : '—'} subtitle="Active subscriptions" />
        <StatCard tone={3} icon={<TrendingUp />} title="Trial conversions" value={data ? formatNumber(data.convertedLast30Days) : '—'} subtitle="Last 30 days" />
        <StatCard tone={4} icon={<Users />} title="Users" value={data ? formatNumber(data.totalUsers) : '—'} subtitle={data ? `${formatNumber(data.totalCustomers)} customers` : undefined} href="/users" />
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card>
          <CardHeader>
            <span>Clients by status</span>
            <Link href="/tenants" className="inline-flex items-center gap-1 text-[13px] font-semibold text-primary-700 hover:underline">
              View all <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="py-3">
            {!data ? (
              <LoadingBlock lines={4} />
            ) : states.length === 0 ? (
              <p className="text-[13px] text-slate-500 py-6 text-center">No clients yet.</p>
            ) : (
              <ul className="divide-y divide-slate-900/[0.06]">
                {states.map((s) => (
                  <li key={s}>
                    <Link href={`/tenants?state=${s}`} className="flex items-center justify-between py-2.5 px-2 -mx-2 rounded-lg hover:bg-slate-100/60">
                      <Badge variant={tenantStatusVariant(s)}>{stateLabel(s)}</Badge>
                      <span className="text-[14px] font-semibold tabular-nums text-slate-900">{byState?.[s] ?? 0}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <span className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-600" /> Trials ending in 3 days
            </span>
            {data && data.trialsEndingSoon.length > 0 && <span className="ins-pill bg-amber-50 text-amber-800">{data.trialsEndingSoon.length}</span>}
          </CardHeader>
          <CardContent className="py-3">
            {data?.trialsEndingSoon.length ? (
              <ul className="divide-y divide-slate-900/[0.06]">
                {data.trialsEndingSoon.map((t) => (
                  <li key={t._id} className="py-2.5 flex items-center justify-between gap-3 text-[13.5px]">
                    <Link href={`/tenants/${t._id}`} className="font-semibold text-slate-900 hover:text-primary-700 truncate">
                      {t.name}
                    </Link>
                    <span className="text-xs text-slate-500 whitespace-nowrap">ends {formatDate(t.trialEndsAt ?? undefined)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[13px] text-slate-500 py-6 text-center">No trials ending soon.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <SalesOverviewSection />
    </div>
  );
}
