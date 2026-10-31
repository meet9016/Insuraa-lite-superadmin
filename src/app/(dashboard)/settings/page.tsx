/**
 * Super admin settings: own profile details and platform configuration (backend API URL).
 */
'use client';

import React from 'react';
import { useAuth } from '@/context/AuthContext';
import { User, Mail, Shield, Calendar, Globe } from 'lucide-react';
import { Card, CardHeader, CardContent } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { formatDate } from '@/lib/utils';

export default function SettingsPage() {
  const { user } = useAuth();

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Top Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center space-x-2">
          <Shield className="w-6 h-6 text-primary-600" />
          <span>Super Admin Settings</span>
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Super administrator account details and platform configuration.
        </p>
      </div>

      {/* Profile Card */}
      <Card>
        <CardHeader>
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-full bg-primary-600 text-white font-bold flex items-center justify-center">
              {user?.name?.charAt(0) || 'S'}
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h3 className="text-base font-semibold text-slate-900">{user?.name}</h3>
                <Badge variant="primary">SUPER_ADMIN</Badge>
              </div>
              <p className="text-xs text-slate-500">{user?.email}</p>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
              <div className="flex items-center space-x-2 text-xs font-semibold text-slate-500 mb-1">
                <User className="w-4 h-4 text-primary-600" />
                <span>Full Name</span>
              </div>
              <p className="font-semibold text-slate-900">{user?.name}</p>
            </div>

            <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
              <div className="flex items-center space-x-2 text-xs font-semibold text-slate-500 mb-1">
                <Mail className="w-4 h-4 text-primary-600" />
                <span>Email Address</span>
              </div>
              <p className="font-semibold text-slate-900">{user?.email}</p>
            </div>

            <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
              <div className="flex items-center space-x-2 text-xs font-semibold text-slate-500 mb-1">
                <Shield className="w-4 h-4 text-primary-600" />
                <span>Account Role</span>
              </div>
              <p className="font-semibold text-primary-700">Super admin</p>
            </div>

            <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
              <div className="flex items-center space-x-2 text-xs font-semibold text-slate-500 mb-1">
                <Calendar className="w-4 h-4 text-primary-600" />
                <span>Member Since</span>
              </div>
              <p className="font-semibold text-slate-900">{formatDate(user?.createdAt)}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Platform Info */}
      <Card>
        <CardHeader>
          <h3 className="text-base font-semibold text-slate-900">Platform Configuration</h3>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="flex items-center justify-between py-2 border-b border-slate-100">
            <div className="flex items-center space-x-2 text-slate-600">
              <Globe className="w-4 h-4 text-primary-600" />
              <span>Backend API URL</span>
            </div>
            <code className="text-xs bg-slate-100 px-2 py-1 rounded text-slate-800 font-mono">
              {process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api'}
            </code>
          </div>

          <div className="flex items-center justify-between py-2">
            <span className="text-slate-600">Application Stack</span>
            <span className="text-xs font-semibold text-slate-800">
              Next.js 15 • TypeScript • Tailwind CSS • MongoDB
            </span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
