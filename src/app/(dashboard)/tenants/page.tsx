/**
 * Clients (tenants) list for the super admin: search (also from ?search=, the top bar's search),
 * lifecycle-state filter (also from ?state=, e.g. the dashboard's links) and paging over
 * GET /v1/platform/tenants, with each client's workspace (infrastructure) status, and an
 * "Add Client" form (POST /v1/platform/tenants). Creating a client invites its owner by email
 * (the owner chooses their own password; no password is set or shown here) and, when
 * provisioning is on, starts preparing the client's own database automatically.
 */
'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Building2, Plus, Search, RefreshCw, CheckCircle } from 'lucide-react';
import api, { getErrorMessage } from '@/lib/api';
import { LIFECYCLE_STATES, Tenant } from '@/types';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { formatDate, stateLabel, tenantStatusVariant, workspaceLabel, workspaceVariant } from '@/lib/utils';
import { Dropdown } from '@/components/ui/Dropdown';

const emptyForm = { companyName: '', phone: '', gstNumber: '', ownerName: '', ownerEmail: '', trialDays: '7' };

interface Created {
  tenantId: string;
  companyName: string;
  email: string;
  provisioning: { jobId: string; status: string } | null;
  emailStatus: string;
}

export default function TenantsPage() {
  return (
    <Suspense fallback={null}>
      <TenantsList />
    </Suspense>
  );
}

function TenantsList() {
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  // A link like /tenants?state=CLEANUP_ELIGIBLE or the top bar's /tenants?search=shah opens the list
  // already filtered (also when the Clients page is already open).
  const params = useSearchParams();
  const urlState = params.get('state') ?? '';
  const urlSearch = params.get('search') ?? '';
  useEffect(() => {
    setStatus(urlState);
    setSearch(urlSearch);
    setPage(1);
  }, [urlState, urlSearch]);
  const [totalPages, setTotalPages] = useState(1);

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<Created | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, string | number> = { page, limit: 10 };
      if (search) params.search = search;
      if (status) params.state = status;
      const res = await api.get('/v1/platform/tenants', { params });
      setTenants(res.data.data);
      setTotalPages(res.data.meta?.totalPages || 1);
    } finally {
      setLoading(false);
    }
  }, [page, search, status]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const body = {
        companyName: form.companyName,
        phone: form.phone || undefined,
        gstNumber: form.gstNumber || undefined,
        trialDays: Number(form.trialDays),
        owner: { email: form.ownerEmail, ...(form.ownerName ? { name: form.ownerName } : {}) },
      };
      const res = await api.post('/v1/platform/tenants', body);
      const { tenant, invitation, provisioning } = res.data.data;
      setCreated({ tenantId: tenant.id, companyName: tenant.name, email: form.ownerEmail, provisioning, emailStatus: invitation?.emailStatus ?? 'SKIPPED' });
      setIsCreateOpen(false);
      setForm(emptyForm);
      load();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to create client.'));
    } finally {
      setSaving(false);
    }
  };

  const ownerOf = (t: Tenant) => (typeof t.ownerUserId === 'object' ? t.ownerUserId : null);
  const planOf = (t: Tenant) => (t.currentPlanId && typeof t.currentPlanId === 'object' ? t.currentPlanId.name : '—');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-[26px] sm:text-[28px] font-semibold tracking-tight text-slate-900 flex items-center space-x-2">
            <Building2 className="w-6 h-6 text-primary-600" />
            <span>Clients</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">Every company using Insuraa, with its trial and plan.</p>
        </div>
        <Button
          onClick={() => {
            setError(null);
            setIsCreateOpen(true);
          }}
          className="space-x-1.5 shadow-sm"
        >
          <Plus className="w-4 h-4" />
          <span>Add Client</span>
        </Button>
      </div>

      <Card className="p-4">
        <div className="flex flex-col sm:flex-row gap-3 items-center">
          <div className="relative flex-1 w-full">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search by company name..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-xl border border-slate-900/[0.12] bg-white pl-9 pr-4 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
            />
          </div>
          <Dropdown
            aria-label="Status filter"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-900/[0.12] bg-white px-3 py-2 text-xs text-slate-700 focus:border-primary-500 focus:outline-none"
          >
            <option value="">All states</option>
            {LIFECYCLE_STATES.map((s) => (
              <option key={s} value={s}>{stateLabel(s)}</option>
            ))}
          </Dropdown>
        </div>
      </Card>

      <Card>
        <div className="overflow-x-auto rounded-t-card">
          <table className="w-full text-left text-sm text-slate-600">
            <thead className="bg-slate-100/70 text-slate-500 font-semibold text-[13px] border-b border-slate-900/[0.06]">
              <tr>
                <th className="px-5 py-3.5">Company</th>
                <th className="px-5 py-3.5">Owner</th>
                <th className="px-5 py-3.5">Lifecycle</th>
                <th className="px-5 py-3.5">Workspace</th>
                <th className="px-5 py-3.5">Plan</th>
                <th className="px-5 py-3.5">Trial</th>
                <th className="px-5 py-3.5">Policies · AI</th>
                <th className="px-5 py-3.5">Users / Customers</th>
                <th className="px-5 py-3.5">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-900/[0.06]">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-5 py-12 text-center text-xs text-slate-400">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-primary-600" />
                    Loading clients...
                  </td>
                </tr>
              ) : tenants.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-5 py-12 text-center text-xs text-slate-500">No clients found.</td>
                </tr>
              ) : (
                tenants.map((t) => (
                  <tr key={t._id} className="hover:bg-slate-100/60 transition-colors">
                    <td className="px-5 py-3.5">
                      <Link href={`/tenants/${t._id}`} className="font-medium text-slate-900 hover:text-primary-600">
                        {t.name}
                      </Link>
                      <p className="text-[12px] text-slate-400">{t.slug}{t.origin === 'registration' ? ' · self-registered' : ''}</p>
                    </td>
                    <td className="px-5 py-3.5 text-xs">
                      {ownerOf(t) ? (
                        <>
                          {ownerOf(t)?.name}
                          <p className="text-slate-400">{ownerOf(t)?.email}</p>
                        </>
                      ) : (
                        <span className="text-slate-400">invitation pending</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      <Badge variant={tenantStatusVariant(t.lifecycleState)}>{stateLabel(t.lifecycleState)}</Badge>
                      {t.lifecycleState === 'TRIAL_EXPIRED' && t.retentionEndsAt && <p className="text-[12px] text-slate-400 mt-0.5">data kept until {formatDate(t.retentionEndsAt)}</p>}
                    </td>
                    <td className="px-5 py-3.5">
                      <Badge variant={workspaceVariant(t.workspaceStatus)}>{workspaceLabel(t.workspaceStatus)}</Badge>
                    </td>
                    <td className="px-5 py-3.5 text-xs">{planOf(t)}</td>
                    <td className="px-5 py-3.5 text-xs">
                      {t.trialEndsAt ? formatDate(t.trialEndsAt) : 'Starts when ready'}
                      {t.trialDaysLeft !== null && t.trialDaysLeft !== undefined && <p className="text-[12px] text-slate-400">{t.trialDaysLeft} day(s) left</p>}
                    </td>
                    <td className="px-5 py-3.5 text-xs">
                      {t.entitlements ? `${t.entitlements.policies.used}/${t.entitlements.policies.assigned ?? '∞'} · ${t.entitlements.aiCredits.used}/${t.entitlements.aiCredits.assigned ?? '∞'}` : '—'}
                    </td>
                    <td className="px-5 py-3.5 text-xs">
                      {t.usage.users}/{t.limits.maxUsers ?? '∞'} · {t.usage.customers}/{t.limits.maxCustomers ?? '∞'}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-500">{formatDate(t.createdAt)}</td>
                  </tr>
                ))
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

      <Modal isOpen={isCreateOpen} onClose={() => setIsCreateOpen(false)} title="Add Client" description="Creates the company and invites its owner by email." maxWidth="lg">
        <form onSubmit={handleCreate} className="space-y-4">
          {error && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">{error}</div>}
          <p className="text-xs font-semibold text-slate-500">Company</p>
          <Input label="Company name" required minLength={2} value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} placeholder="e.g. Shah Insurance Brokers" />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input label="Company phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="Optional" />
            <Input label="GST number" value={form.gstNumber} onChange={(e) => setForm({ ...form, gstNumber: e.target.value })} placeholder="Optional" />
            <Input label="Trial days (1-90, starts when the workspace is ready)" type="number" min={1} max={90} required value={form.trialDays} onChange={(e) => setForm({ ...form, trialDays: e.target.value })} />
          </div>
          <p className="text-xs font-semibold text-slate-500 pt-2">Owner</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Owner email" type="email" required value={form.ownerEmail} onChange={(e) => setForm({ ...form, ownerEmail: e.target.value })} />
            <Input label="Owner name" value={form.ownerName} onChange={(e) => setForm({ ...form, ownerName: e.target.value })} placeholder="Optional" />
          </div>
          <p className="text-[12px] text-slate-500">The owner receives an invitation email and sets their own password (or uses their existing Insuraa login). No password is set here.</p>
          <div className="flex items-center justify-end space-x-2 pt-3 border-t border-slate-900/[0.06]">
            <Button type="button" variant="outline" onClick={() => setIsCreateOpen(false)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Create Client</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={!!created} onClose={() => setCreated(null)} title="Client created" description="The owner has been invited.">
        {created && (
          <div className="space-y-4 text-sm">
            <div className="flex items-start gap-2 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs">
              <CheckCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                <strong>{created.companyName}</strong> was created. An invitation was {created.emailStatus === 'SENT' ? 'emailed' : 'prepared (email delivery is not configured or failed: resend it from the client page)'} to <strong data-testid="created-email">{created.email}</strong>.
              </span>
            </div>
            <p className="text-xs text-slate-600">
              {created.provisioning
                ? 'Its own database is being prepared now. Track progress on the client page or the Provisioning page; the free trial starts when the workspace is ready.'
                : 'Provisioning is turned off: the client uses the shared database and its trial has started.'}
            </p>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-900/[0.06]">
              <Link href={`/tenants/${created.tenantId}`}><Button variant="outline">Open client</Button></Link>
              <Button onClick={() => setCreated(null)}>Done</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
