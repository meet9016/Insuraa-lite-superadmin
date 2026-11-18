/**
 * Super admin settings: own account details, the theme, and which backend this panel talks to.
 */
'use client';

import React from 'react';
import { useAuth } from '@/context/AuthContext';
import { Settings } from 'lucide-react';
import { Card, CardHeader, CardContent } from '@/components/ui/Card';
import { ThemeSwitch } from '@/components/layout/ThemeSwitch';
import { formatDate, STAFF_ROLE_LABELS } from '@/lib/utils';

const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="flex items-center justify-between gap-4 py-3 text-[13.5px]">
    <span className="text-slate-500">{label}</span>
    <span className="font-semibold text-slate-900 text-right break-all">{children}</span>
  </div>
);

export default function SettingsPage() {
  const { user } = useAuth();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[26px] sm:text-[28px] font-semibold tracking-tight text-slate-900 flex items-center gap-2.5">
          <Settings className="w-6 h-6 text-primary-600" />
          <span>Settings</span>
        </h1>
        <p className="text-xs text-slate-500 mt-1">Your account and this panel.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card>
          <CardHeader>
            <span className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-full bg-tile-1 text-slate-900 font-bold text-[14px] flex items-center justify-center">{user?.name?.charAt(0).toUpperCase() || 'S'}</span>
              <span>Account</span>
            </span>
          </CardHeader>
          <CardContent className="py-1 divide-y divide-slate-900/[0.06]">
            <Row label="Name">{user?.name ?? '—'}</Row>
            <Row label="Email">{user?.email ?? '—'}</Row>
            <Row label="Role">{user?.isSuperAdmin ? 'Super admin' : STAFF_ROLE_LABELS[user?.platformRole ?? ''] ?? 'Staff'}</Row>
            <Row label="Member since">{formatDate(user?.createdAt)}</Row>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>Panel</CardHeader>
          <CardContent className="py-1 divide-y divide-slate-900/[0.06]">
            <div className="py-3 space-y-2">
              <p className="text-[13.5px] text-slate-500">Theme</p>
              <div className="max-w-sm">
                <ThemeSwitch />
              </div>
            </div>
            <Row label="Backend API">
              <code className="text-xs bg-slate-100 px-2 py-1 rounded-md text-slate-800 font-mono">{process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api'}</code>
            </Row>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
