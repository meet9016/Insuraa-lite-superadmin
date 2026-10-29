'use client';

import React, { useEffect, useState } from 'react';
import {
  Server,
  Database,
  Cpu,
  HardDrive,
  RefreshCw,
  Layers,
} from 'lucide-react';
import api from '@/lib/api';
import { SystemInfo } from '@/types';
import { Card, CardHeader, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';

export default function SystemPage() {
  const [systemInfo, setSystemInfo] = useState<SystemInfo | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchSystemInfo = async () => {
    try {
      setLoading(true);
      const res = await api.get('/v1/super-admin/system/info');
      if (res.data.success) {
        setSystemInfo(res.data.data);
      }
    } catch (err) {
      console.error('Failed to load system info:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSystemInfo();
  }, []);

  const formatUptime = (seconds?: number) => {
    if (!seconds) return '0m';
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    return `${hours}h ${minutes}m`;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center space-x-2">
            <Server className="w-6 h-6 text-primary-600" />
            <span>System Health</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Server runtime information and database collections status.
          </p>
        </div>

        <Button
          variant="outline"
          size="md"
          onClick={fetchSystemInfo}
          isLoading={loading}
          className="space-x-1"
        >
          <RefreshCw className="w-4 h-4" />
          <span>Refresh</span>
        </Button>
      </div>

      {/* Grid of 3 Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Server */}
        <Card>
          <CardHeader>
            <div className="flex items-center space-x-2">
              <Cpu className="w-5 h-5 text-primary-600" />
              <h3 className="text-base font-semibold text-slate-900">Node Server</h3>
            </div>
            <Badge variant="success">Running</Badge>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex justify-between py-1 border-b border-slate-100">
              <span className="text-slate-500">Node Version</span>
              <span className="font-semibold text-slate-900">{systemInfo?.server.nodeVersion || '—'}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100">
              <span className="text-slate-500">Platform</span>
              <span className="font-semibold text-slate-900">{systemInfo?.server.platform}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100">
              <span className="text-slate-500">PID</span>
              <span className="font-semibold text-slate-900">{systemInfo?.server.pid}</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-slate-500">Uptime</span>
              <span className="font-semibold text-slate-900">{formatUptime(systemInfo?.server.uptimeSeconds)}</span>
            </div>
          </CardContent>
        </Card>

        {/* Database */}
        <Card>
          <CardHeader>
            <div className="flex items-center space-x-2">
              <Database className="w-5 h-5 text-emerald-600" />
              <h3 className="text-base font-semibold text-slate-900">MongoDB</h3>
            </div>
            <Badge variant="success">Connected</Badge>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex justify-between py-1 border-b border-slate-100">
              <span className="text-slate-500">Database Name</span>
              <span className="font-semibold text-slate-900">{systemInfo?.database.name || 'insuraa-lite'}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100">
              <span className="text-slate-500">Host</span>
              <span className="font-semibold text-slate-900">{systemInfo?.database.host || 'localhost'}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100">
              <span className="text-slate-500">Port</span>
              <span className="font-semibold text-slate-900">{systemInfo?.database.port || 27017}</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-slate-500">Status</span>
              <span className="font-semibold text-emerald-600">Online</span>
            </div>
          </CardContent>
        </Card>

        {/* Memory */}
        <Card>
          <CardHeader>
            <div className="flex items-center space-x-2">
              <HardDrive className="w-5 h-5 text-blue-600" />
              <h3 className="text-base font-semibold text-slate-900">Memory Usage</h3>
            </div>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex justify-between py-1 border-b border-slate-100">
              <span className="text-slate-500">Heap Used</span>
              <span className="font-semibold text-primary-600">{systemInfo?.memory.heapUsedMb ?? 0} MB</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100">
              <span className="text-slate-500">Heap Total</span>
              <span className="font-semibold text-slate-900">{systemInfo?.memory.heapTotalMb ?? 0} MB</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-slate-500">RSS</span>
              <span className="font-semibold text-slate-900">{systemInfo?.memory.rssMb ?? 0} MB</span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Database Collections Table */}
      <Card>
        <CardHeader>
          <div className="flex items-center space-x-2">
            <Layers className="w-5 h-5 text-slate-600" />
            <h3 className="text-base font-semibold text-slate-900">Database Collections</h3>
          </div>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-600">
            <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 font-semibold border-b border-slate-200">
              <tr>
                <th className="px-5 py-3.5">Collection Name</th>
                <th className="px-5 py-3.5">Document Count</th>
                <th className="px-5 py-3.5 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {systemInfo?.database.collections && systemInfo.database.collections.length > 0 ? (
                systemInfo.database.collections.map((col) => (
                  <tr key={col.name} className="hover:bg-slate-50 transition-colors">
                    <td className="px-5 py-3.5 font-medium text-slate-900">
                      {col.name}
                    </td>
                    <td className="px-5 py-3.5 font-semibold text-primary-600">
                      {col.count} documents
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <Badge variant="success">Active</Badge>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={3} className="px-5 py-8 text-center text-xs text-slate-400">
                    No collection metrics available.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
