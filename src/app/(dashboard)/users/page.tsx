/**
 * Platform-wide users for the super admin (/v1/platform/users).
 *
 * A user is one person across all clients. Lists users with search and paging, how many
 * workspaces (client memberships) each has, and lets the super admin block/unblock a user
 * (ends all their sessions) or email them a one-time password-reset link (the super admin never
 * chooses or sees a password). Other super admins can't be blocked or reset here. People join
 * through invitations (Clients page, or a client's Team page), so there is no "create user" here.
 */
'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Users, Search, KeyRound, CheckCircle, XCircle, RefreshCw } from 'lucide-react';
import api, { getErrorMessage } from '@/lib/api';
import { User } from '@/types';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { formatDate, formatDateTime } from '@/lib/utils';
import { useAuth } from '@/context/AuthContext';

export default function UsersPage() {
  const { user: me } = useAuth();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [resetFor, setResetFor] = useState<User | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, string | number> = { page, limit: 10 };
      if (search) params.search = search;
      const res = await api.get('/v1/platform/users', { params });
      setUsers(res.data.data);
      setTotalPages(res.data.meta?.totalPages || 1);
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => {
    load();
  }, [load]);

  const toggleBlock = async (u: User) => {
    const next = u.status === 'active' ? 'blocked' : 'active';
    if (next === 'blocked' && !window.confirm(`Block ${u.name}? They will be signed out everywhere.`)) return;
    try {
      await api.patch(`/v1/platform/users/${u._id}/status`, { status: next });
      load();
    } catch (err) {
      alert(getErrorMessage(err, 'Failed to update user.'));
    }
  };

  const resetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetFor) return;
    setSaving(true);
    setError(null);
    try {
      await api.post(`/v1/platform/users/${resetFor._id}/reset-password`, {});
      setResetFor(null);
      alert('A password-reset link has been emailed to the user. It works once and expires in 1 hour.');
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to reset password.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[26px] sm:text-[28px] font-semibold tracking-tight text-slate-900 flex items-center space-x-2">
          <Users className="w-6 h-6 text-primary-600" />
          <span>Users</span>
        </h1>
        <p className="text-xs text-slate-500 mt-1">Everyone who can sign in, across all clients.</p>
      </div>

      <Card className="p-4">
        <div className="relative w-full">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search by name, email, phone..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-xl border border-slate-900/[0.12] bg-white pl-9 pr-4 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
          />
        </div>
      </Card>

      <Card>
        <div className="overflow-x-auto rounded-t-card">
          <table className="w-full text-left text-sm text-slate-600">
            <thead className="bg-slate-100/70 text-slate-500 font-semibold text-[13px] border-b border-slate-900/[0.06]">
              <tr>
                <th className="px-5 py-3.5">Name</th>
                <th className="px-5 py-3.5">Email</th>
                <th className="px-5 py-3.5">Type</th>
                <th className="px-5 py-3.5">Workspaces</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5">Last login</th>
                <th className="px-5 py-3.5">Created</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-900/[0.06]">
              {loading ? (
                <tr><td colSpan={8} className="px-5 py-12 text-center text-xs text-slate-400"><RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-primary-600" />Loading users...</td></tr>
              ) : users.length === 0 ? (
                <tr><td colSpan={8} className="px-5 py-12 text-center text-xs text-slate-500">No users found.</td></tr>
              ) : (
                users.map((u) => {
                  const isSelf = u._id === me?._id;
                  return (
                    <tr key={u._id} className="hover:bg-slate-100/60 transition-colors">
                      <td className="px-5 py-3.5 font-medium text-slate-900">
                        {u.name}
                        {isSelf && <span className="ml-1.5 text-[12px] font-bold text-primary-700 bg-primary-50 px-1.5 py-0.5 rounded">You</span>}
                      </td>
                      <td className="px-5 py-3.5 text-xs text-slate-500">{u.email}</td>
                      <td className="px-5 py-3.5"><Badge variant={u.isSuperAdmin ? 'primary' : u.platformRole ? 'info' : 'neutral'}>{u.isSuperAdmin ? 'Super admin' : u.platformRole ? 'Insuraa staff' : 'Client user'}</Badge></td>
                      <td className="px-5 py-3.5 text-xs">{u.isSuperAdmin || u.platformRole ? '—' : u.workspaceCount ?? 0}</td>
                      <td className="px-5 py-3.5"><Badge variant={u.status === 'active' ? 'success' : 'danger'}>{u.status === 'active' ? 'Active' : 'Blocked'}</Badge></td>
                      <td className="px-5 py-3.5 text-xs text-slate-500">{u.lastLoginAt ? formatDateTime(u.lastLoginAt) : 'Never'}</td>
                      <td className="px-5 py-3.5 text-xs text-slate-500">{formatDate(u.createdAt)}</td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="flex items-center justify-end space-x-1">
                          <button
                            title={u.status === 'active' ? 'Block user' : 'Unblock user'}
                            disabled={isSelf}
                            onClick={() => toggleBlock(u)}
                            className="p-1.5 rounded-lg hover:bg-slate-100 disabled:opacity-30 disabled:pointer-events-none"
                          >
                            {u.status === 'active' ? <XCircle className="w-4 h-4 text-amber-500" /> : <CheckCircle className="w-4 h-4 text-emerald-600" />}
                          </button>
                          <button
                            title="Send password-reset link"
                            onClick={() => { setResetFor(u); setError(null); }}
                            className="p-1.5 text-slate-400 hover:text-primary-600 hover:bg-primary-50 rounded-lg"
                          >
                            <KeyRound className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {totalPages > 1 && (
          <div className="p-4 border-t border-slate-900/[0.06] flex items-center justify-between text-xs text-slate-500">
            <span>Page {page} of {totalPages}</span>
            <div className="flex items-center space-x-2">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
              <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
            </div>
          </div>
        )}
      </Card>

      <Modal isOpen={!!resetFor} onClose={() => setResetFor(null)} title={`Reset password for ${resetFor?.name ?? 'user'}`} description="Sends a one-time reset link to the user's email.">
        <form onSubmit={resetPassword} className="space-y-4">
          {error && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">{error}</div>}
          <p className="text-xs text-slate-600">{resetFor?.email} will receive a link to choose a new password. When they use it, they are signed out of every device.</p>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-900/[0.06]">
            <Button type="button" variant="outline" onClick={() => setResetFor(null)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Send reset link</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
