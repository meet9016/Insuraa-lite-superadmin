/**
 * Staff Management (super admin, /v1/platform/staff): Insuraa's own sales executives.
 *
 * Lists every staff member with their workload (assigned clients, clients contacted and follow-ups
 * completed in the last 30 days, pending and overdue follow-ups) and lets the super admin add one
 * (name, email, phone and a temporary password they must change at first sign-in), edit details,
 * set a new temporary password, and deactivate / reactivate (with confirmation; deactivating signs
 * them out everywhere at once). "Clients" opens the Clients list filtered to that person, where
 * clients are assigned and reassigned. Staff sign in at this same panel and see only the CRM.
 */
'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { BadgeCheck, Copy, KeyRound, Pencil, Plus, Power, RefreshCw, Search, Wand2 } from 'lucide-react';
import api, { getErrorMessage } from '@/lib/api';
import { StaffMember } from '@/types';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { STAFF_ROLE_LABELS, cn, formatDate, formatDateTime, timeAgo } from '@/lib/utils';

type Dialog = { mode: 'create' } | { mode: 'edit'; staff: StaffMember } | { mode: 'password'; staff: StaffMember } | { mode: 'status'; staff: StaffMember } | null;

/** A readable random temporary password (no look-alike characters). */
const generatePassword = () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  const bytes = new Uint32Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
};

const Num = ({ value, tone }: { value: number; tone?: 'danger' }) => <span className={cn('tabular-nums font-semibold', value > 0 && tone === 'danger' ? 'text-rose-700' : value > 0 ? 'text-slate-900' : 'text-slate-400')}>{value}</span>;

export default function StaffPage() {
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [periodDays, setPeriodDays] = useState(30);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [shownPassword, setShownPassword] = useState<{ email: string; password: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await api.get('/v1/platform/staff', { params: { page, limit: 20, ...(search ? { search } : {}) } });
      setStaff(res.data.data);
      setTotalPages(res.data.meta?.totalPages || 1);
      setPeriodDays(res.data.meta?.periodDays ?? 30);
    } catch (err) {
      setLoadError(getErrorMessage(err, 'Could not load staff.'));
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => {
    load();
  }, [load]);

  const open = (d: Dialog) => {
    setError(null);
    if (d?.mode === 'create') setForm({ name: '', email: '', phone: '', password: generatePassword() });
    if (d?.mode === 'edit') setForm({ name: d.staff.name, email: d.staff.email, phone: d.staff.phone ?? '', password: '' });
    if (d?.mode === 'password') setForm((f) => ({ ...f, password: generatePassword() }));
    setDialog(d);
  };

  const run = async (request: () => Promise<unknown>, message: string, after?: () => void) => {
    setSaving(true);
    setError(null);
    try {
      await request();
      setDialog(null);
      setNotice(message);
      after?.();
      await load();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const errorBox = error && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs" role="alert">{error}</div>;
  const passwordField = (
    <div className="flex items-end gap-2">
      <div className="flex-1">
        <Input label="Temporary password" required minLength={8} maxLength={128} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} helperText="At least 8 characters. They must choose their own at first sign-in." />
      </div>
      <Button type="button" variant="outline" className="mb-6" title="Generate" onClick={() => setForm({ ...form, password: generatePassword() })}>
        <Wand2 className="w-4 h-4" />
      </Button>
    </div>
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-[26px] sm:text-[28px] font-semibold tracking-tight text-slate-900 flex items-center gap-2">
            <BadgeCheck className="w-6 h-6 text-primary-600" /> Staff
          </h1>
          <p className="text-xs text-slate-500 mt-1">Your sales executives. They sign in to this panel and see only their assigned clients, notes and follow-ups.</p>
        </div>
        <Button onClick={() => open({ mode: 'create' })}>
          <Plus className="w-4 h-4 mr-1.5" /> Add staff member
        </Button>
      </div>

      {notice && <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs" role="status">{notice}</div>}
      {shownPassword && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex flex-wrap items-center gap-2" role="status">
          <span>
            Share these sign-in details with the staff member privately: <strong>{shownPassword.email}</strong> / <code className="font-mono bg-white/70 px-1.5 py-0.5 rounded">{shownPassword.password}</code>. They will be asked to change the password. It is not shown again.
          </span>
          <Button size="sm" variant="outline" onClick={() => navigator.clipboard?.writeText(`${shownPassword.email} / ${shownPassword.password}`)}>
            <Copy className="w-3.5 h-3.5 mr-1" /> Copy
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setShownPassword(null)}>Done</Button>
        </div>
      )}

      <Card className="p-4">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            aria-label="Search staff"
            placeholder="Search by name, email or phone…"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            className="w-full rounded-xl border border-slate-900/[0.12] bg-white pl-9 pr-4 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
          />
        </div>
      </Card>

      <Card>
        <div className="overflow-x-auto rounded-t-card">
          <table className="w-full text-left text-sm text-slate-600">
            <thead className="bg-slate-100/70 text-slate-500 font-semibold text-[13px] border-b border-slate-900/[0.06]">
              <tr>
                <th className="px-5 py-3.5">Staff member</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Clients</th>
                <th className="px-5 py-3.5 text-right" title={`Distinct clients with a recorded interaction in the last ${periodDays} days`}>Contacted ({periodDays}d)</th>
                <th className="px-5 py-3.5 text-right" title={`Follow-ups completed in the last ${periodDays} days`}>Completed ({periodDays}d)</th>
                <th className="px-5 py-3.5 text-right">Pending</th>
                <th className="px-5 py-3.5 text-right">Overdue</th>
                <th className="px-5 py-3.5">Last sign-in</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-900/[0.06]">
              {loading && staff.length === 0 ? (
                <tr><td colSpan={9} className="px-5 py-12 text-center text-xs text-slate-400"><RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-primary-600" /> Loading staff…</td></tr>
              ) : loadError ? (
                <tr><td colSpan={9} className="px-5 py-10 text-center text-xs text-rose-700">{loadError} <button className="ml-2 underline font-semibold" onClick={load}>Retry</button></td></tr>
              ) : staff.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-5 py-12 text-center">
                    <p className="text-[13.5px] font-semibold text-slate-700">{search ? 'No staff match this search.' : 'No staff members yet'}</p>
                    {!search && <p className="text-xs text-slate-500 mt-1">Add your first sales executive, then assign clients to them from the Clients page.</p>}
                  </td>
                </tr>
              ) : (
                staff.map((s) => (
                  <tr key={s.id} className={cn('hover:bg-slate-100/60', s.status !== 'active' && 'opacity-70')}>
                    <td className="px-5 py-3.5 min-w-[220px]">
                      <span className="font-semibold text-slate-900">{s.name}</span>
                      <p className="text-[12px] text-slate-500">{s.email}{s.phone ? ` · ${s.phone}` : ''}</p>
                      <p className="text-[12px] text-slate-400">{STAFF_ROLE_LABELS[s.role ?? ''] ?? 'Staff'} · added {formatDate(s.createdAt)}</p>
                    </td>
                    <td className="px-5 py-3.5">
                      {s.status === 'active' ? <Badge variant="success">Active</Badge> : <Badge variant="danger">Deactivated</Badge>}
                      {s.mustChangePassword && s.status === 'active' && <p className="text-[12px] text-amber-700 mt-1">first sign-in pending</p>}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <Link href={`/tenants?staffId=${s.id}`} className="font-semibold text-primary-700 hover:underline tabular-nums">{s.workload.assignedClients}</Link>
                    </td>
                    <td className="px-5 py-3.5 text-right"><Num value={s.workload.clientsContacted} /></td>
                    <td className="px-5 py-3.5 text-right"><Num value={s.workload.completedFollowUps} /></td>
                    <td className="px-5 py-3.5 text-right"><Num value={s.workload.pendingFollowUps} /></td>
                    <td className="px-5 py-3.5 text-right"><Num value={s.workload.overdueFollowUps} tone="danger" /></td>
                    <td className="px-5 py-3.5 text-xs whitespace-nowrap" title={s.lastLoginAt ? formatDateTime(s.lastLoginAt) : undefined}>{s.lastLoginAt ? timeAgo(s.lastLoginAt) : <span className="text-slate-400">Never</span>}</td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <span className="inline-flex gap-1">
                        <Button size="sm" variant="ghost" title="Edit details" aria-label={`Edit ${s.name}`} onClick={() => open({ mode: 'edit', staff: s })}><Pencil className="w-4 h-4" /></Button>
                        <Button size="sm" variant="ghost" title="Set a temporary password" aria-label={`Set a temporary password for ${s.name}`} disabled={s.status !== 'active'} onClick={() => open({ mode: 'password', staff: s })}><KeyRound className="w-4 h-4" /></Button>
                        <Button size="sm" variant="ghost" title={s.status === 'active' ? 'Deactivate' : 'Reactivate'} aria-label={`${s.status === 'active' ? 'Deactivate' : 'Reactivate'} ${s.name}`} onClick={() => open({ mode: 'status', staff: s })} className={s.status === 'active' ? 'hover:text-rose-700' : 'hover:text-emerald-700'}><Power className="w-4 h-4" /></Button>
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {totalPages > 1 && (
          <div className="p-4 border-t border-slate-900/[0.06] flex items-center justify-between text-xs text-slate-500">
            <span>Page {page} of {totalPages}</span>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
              <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
            </div>
          </div>
        )}
      </Card>

      <Modal isOpen={dialog?.mode === 'create'} onClose={() => setDialog(null)} title="Add staff member" description="A sales executive who signs in to this panel and sees only the clients you assign." maxWidth="lg">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const creds = { email: form.email.trim().toLowerCase(), password: form.password };
            run(() => api.post('/v1/platform/staff', { name: form.name, email: form.email, phone: form.phone || undefined, role: 'sales_executive', password: form.password }), `${form.name} was added.`, () => setShownPassword(creds));
          }}
        >
          {errorBox}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Full name" required minLength={2} maxLength={100} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <Input label="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="Optional" />
          </div>
          <Input label="Work email (sign-in)" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} helperText="Must not already be used by a client user." />
          {passwordField}
          <div className="rounded-xl bg-slate-50 border border-slate-900/[0.06] p-3 text-[12.5px] text-slate-600 space-y-1">
            <p className="font-semibold text-slate-700">Sales executive can</p>
            <p>View their assigned clients (company, subscription, software usage), add notes, and schedule and complete follow-ups.</p>
            <p className="font-semibold text-slate-700 pt-1">Cannot</p>
            <p>Open Super Admin settings, manage staff, see other clients, delete clients or change plans and payments.</p>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-900/[0.06]">
            <Button type="button" variant="outline" onClick={() => setDialog(null)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Add staff member</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={dialog?.mode === 'edit'} onClose={() => setDialog(null)} title="Edit staff member">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (dialog?.mode !== 'edit') return;
            run(() => api.patch(`/v1/platform/staff/${dialog.staff.id}`, { name: form.name, phone: form.phone }), 'Details saved.');
          }}
        >
          {errorBox}
          <Input label="Full name" required minLength={2} maxLength={100} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <Input label="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="Optional" />
          <Input label="Email (sign-in)" value={form.email} disabled helperText="The sign-in email cannot be changed." />
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-900/[0.06]">
            <Button type="button" variant="outline" onClick={() => setDialog(null)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Save</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={dialog?.mode === 'password'} onClose={() => setDialog(null)} title="Set a temporary password" description={dialog?.mode === 'password' ? `${dialog.staff.name} is signed out everywhere and must choose a new password at the next sign-in.` : undefined}>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (dialog?.mode !== 'password') return;
            const creds = { email: dialog.staff.email, password: form.password };
            run(() => api.post(`/v1/platform/staff/${dialog.staff.id}/password`, { password: form.password }), 'Temporary password set.', () => setShownPassword(creds));
          }}
        >
          {errorBox}
          {passwordField}
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-900/[0.06]">
            <Button type="button" variant="outline" onClick={() => setDialog(null)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Set password</Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={dialog?.mode === 'status'}
        onClose={() => setDialog(null)}
        title={dialog?.mode === 'status' && dialog.staff.status === 'active' ? `Deactivate ${dialog.staff.name}?` : 'Reactivate staff member?'}
        description={
          dialog?.mode === 'status' && dialog.staff.status === 'active'
            ? `They are signed out at once and cannot sign in. Their ${dialog.staff.workload.assignedClients} client(s) stay assigned to them until you reassign them; notes they wrote are kept.`
            : 'They can sign in again and see their assigned clients.'
        }
      >
        {errorBox}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => setDialog(null)}>Cancel</Button>
          {dialog?.mode === 'status' && (
            <Button
              variant={dialog.staff.status === 'active' ? 'danger' : 'primary'}
              isLoading={saving}
              onClick={() => run(() => api.patch(`/v1/platform/staff/${dialog.staff.id}/status`, { status: dialog.staff.status === 'active' ? 'blocked' : 'active' }), dialog.staff.status === 'active' ? `${dialog.staff.name} was deactivated.` : `${dialog.staff.name} was reactivated.`)}
            >
              {dialog.staff.status === 'active' ? 'Deactivate' : 'Reactivate'}
            </Button>
          )}
        </div>
      </Modal>
    </div>
  );
}
