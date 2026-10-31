/**
 * Platform dashboard (GET /v1/platform/dashboard): clients by status, monthly recurring revenue,
 * trial conversions in the last 30 days, user and customer totals, and trials ending in the
 * next 3 days with links to each client.
 */
'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { LayoutDashboard, Building2, IndianRupee, TrendingUp, Users, RefreshCw, Clock } from 'lucide-react';
import api from '@/lib/api';
import { DashboardData, LIFECYCLE_STATES } from '@/types';
import { Card, CardHeader, CardContent } from '@/components/ui/Card';
import { StatCard } from '@/components/ui/StatCard';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { formatDate, formatNumber, formatPaise, stateLabel, tenantStatusVariant } from '@/lib/utils';


export default function SuperAdminDashboard() {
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

  const totalClients = data ? Object.values(data.tenantsByStatus).reduce((a, b) => a + (b ?? 0), 0) : 0;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center space-x-2">
            <LayoutDashboard className="w-6 h-6 text-primary-600" />
            <span>Platform Dashboard</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">Clients, trials and revenue across Insuraa.</p>
        </div>
        <Button variant="outline" size="sm" onClick={load} isLoading={loading}>
          <RefreshCw className="w-4 h-4 mr-1.5" /> Refresh
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Clients" value={formatNumber(totalClients)} subtitle={`${(data?.tenantsByStatus.ACTIVE_TRIAL ?? 0) + (data?.tenantsByStatus.TRIAL_EXPIRING ?? 0)} on trial · ${data?.tenantsByStatus.CLEANUP_ELIGIBLE ?? 0} awaiting cleanup review`} icon={<Building2 className="w-5 h-5" />} />
        <StatCard title="MRR" value={formatPaise(data?.mrrInPaise ?? 0)} subtitle="Active subscriptions" icon={<IndianRupee className="w-5 h-5" />} iconBgColor="bg-emerald-50 text-emerald-600" />
        <StatCard title="Trial conversions" value={formatNumber(data?.convertedLast30Days ?? 0)} subtitle="Last 30 days" icon={<TrendingUp className="w-5 h-5" />} iconBgColor="bg-amber-50 text-amber-600" />
        <StatCard title="Users" value={formatNumber(data?.totalUsers ?? 0)} subtitle={`${formatNumber(data?.totalCustomers ?? 0)} customers`} icon={<Users className="w-5 h-5" />} iconBgColor="bg-sky-50 text-sky-600" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <h3 className="text-sm font-semibold text-slate-900">Clients by status</h3>
            <Link href="/tenants" className="text-xs font-semibold text-primary-600 hover:underline">View all</Link>
          </CardHeader>
          <CardContent className="space-y-2">
            {LIFECYCLE_STATES.map((s) => (
              <Link key={s} href={`/tenants?state=${s}`} className="flex items-center justify-between text-sm hover:bg-slate-50 rounded px-1">
                <Badge variant={tenantStatusVariant(s)}>{stateLabel(s)}</Badge>
                <span className="font-semibold text-slate-900">{data?.tenantsByStatus[s] ?? 0}</span>
              </Link>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-amber-500" /> Trials ending in 3 days
            </h3>
          </CardHeader>
          <CardContent>
            {data?.trialsEndingSoon.length ? (
              <ul className="divide-y divide-slate-100">
                {data.trialsEndingSoon.map((t) => (
                  <li key={t._id} className="py-2 flex items-center justify-between text-sm">
                    <Link href={`/tenants/${t._id}`} className="font-medium text-slate-900 hover:text-primary-600">{t.name}</Link>
                    <span className="text-xs text-slate-500">ends {formatDate(t.trialEndsAt ?? undefined)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-slate-500 py-4 text-center">No trials ending soon.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
