'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Users,
  Shield,
  UserCheck,
  Building2,
  Plus,
  RefreshCw,
} from 'lucide-react';
import api from '@/lib/api';
import { DashboardStats } from '@/types';
import { StatCard } from '@/components/ui/StatCard';
import { Card, CardHeader, CardContent } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { formatDate } from '@/lib/utils';

export default function SuperAdminDashboard() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const fetchStats = async () => {
    try {
      setIsLoading(true);
      const res = await api.get('/v1/super-admin/dashboard/stats');
      if (res.data.success) {
        setStats(res.data.data);
      }
    } catch (err) {
      console.error('Failed to fetch dashboard stats:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, []);

  const getRoleBadgeVariant = (role: string) => {
    switch (role) {
      case 'SUPER_ADMIN':
        return 'primary';
      case 'ADMIN':
        return 'info';
      case 'AGENT':
        return 'success';
      default:
        return 'neutral';
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Super Admin Dashboard
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Overview of users, customers, and system statistics across the platform.
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <Button
            variant="outline"
            size="md"
            onClick={fetchStats}
            isLoading={isLoading}
            className="space-x-1"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Refresh</span>
          </Button>

          <Link href="/users">
            <Button variant="primary" size="md" className="space-x-1 shadow-sm">
              <Plus className="w-4 h-4" />
              <span>Add New User</span>
            </Button>
          </Link>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Users"
          value={stats?.users.total ?? 0}
          subtitle={`${stats?.users.active ?? 0} active accounts`}
          icon={<Users className="w-6 h-6" />}
          iconBgColor="bg-blue-50 text-blue-600"
        />
        <StatCard
          title="Platform Admins"
          value={(stats?.users.admins ?? 0) + (stats?.users.superAdmins ?? 0)}
          subtitle={`${stats?.users.superAdmins ?? 0} super admins`}
          icon={<Shield className="w-6 h-6" />}
          iconBgColor="bg-purple-50 text-purple-600"
        />
        <StatCard
          title="Insurance Agents"
          value={stats?.users.agents ?? 0}
          subtitle={`${stats?.users.staff ?? 0} staff members`}
          icon={<UserCheck className="w-6 h-6" />}
          iconBgColor="bg-emerald-50 text-emerald-600"
        />
        <StatCard
          title="Total Customers"
          value={stats?.customers.total ?? 0}
          subtitle={`${stats?.customers.byStatus.Active ?? 0} active customers`}
          icon={<Building2 className="w-6 h-6" />}
          iconBgColor="bg-amber-50 text-amber-600"
        />
      </div>

      {/* Two Column Layout: Recent Users & Recent Customers */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Users */}
        <Card>
          <CardHeader>
            <div>
              <h3 className="text-base font-semibold text-slate-900">Recent Users</h3>
              <p className="text-xs text-slate-500">Newly registered platform accounts</p>
            </div>
            <Link
              href="/users"
              className="text-xs font-semibold text-primary-600 hover:text-primary-700"
            >
              View All
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            <div className="divide-y divide-slate-100">
              {stats?.recentUsers && stats.recentUsers.length > 0 ? (
                stats.recentUsers.map((u) => (
                  <div key={u._id} className="p-4 flex items-center justify-between hover:bg-slate-50 transition-colors">
                    <div className="flex items-center space-x-3">
                      <div className="w-9 h-9 rounded-full bg-slate-100 text-slate-700 font-semibold text-xs flex items-center justify-center">
                        {u.name.charAt(0)}
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-slate-900">{u.name}</p>
                        <p className="text-xs text-slate-500">{u.email}</p>
                      </div>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Badge variant={getRoleBadgeVariant(u.role)}>
                        {u.role}
                      </Badge>
                      <Badge variant={u.isActive ? 'success' : 'danger'}>
                        {u.isActive ? 'Active' : 'Suspended'}
                      </Badge>
                    </div>
                  </div>
                ))
              ) : (
                <div className="p-6 text-center text-xs text-slate-500">No users found</div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Recent Customers */}
        <Card>
          <CardHeader>
            <div>
              <h3 className="text-base font-semibold text-slate-900">Recent Customers</h3>
              <p className="text-xs text-slate-500">Latest customers added by agents</p>
            </div>
            <Link
              href="/customers"
              className="text-xs font-semibold text-primary-600 hover:text-primary-700"
            >
              View All
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            <div className="divide-y divide-slate-100">
              {stats?.recentCustomers && stats.recentCustomers.length > 0 ? (
                stats.recentCustomers.map((c) => (
                  <div key={c._id} className="p-4 flex items-center justify-between hover:bg-slate-50 transition-colors">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{c.name}</p>
                      <p className="text-xs text-slate-500">
                        {c.email} • {c.phone}
                      </p>
                    </div>
                    <div className="text-right">
                      <Badge
                        variant={c.status === 'Active' ? 'success' : c.status === 'Lead' ? 'warning' : 'neutral'}
                      >
                        {c.status}
                      </Badge>
                      <p className="text-[11px] text-slate-400 mt-1">
                        Agent: {c.createdBy?.name || 'Platform'}
                      </p>
                    </div>
                  </div>
                ))
              ) : (
                <div className="p-6 text-center text-xs text-slate-500">No customers found</div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
