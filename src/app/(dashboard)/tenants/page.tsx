/**
 * Clients (tenants) list for the super admin, over GET /v1/platform/tenants: who each client is
 * (owner, email, phone), plan and status with trial / renewal date, the assigned sales executive,
 * last software activity (any user of the company) and last login, next follow-up and last contact,
 * and the workspace state. Filters (assigned staff, account, trial / paid / expired, usage incl.
 * never logged in and inactive 7 / 15 / 30 days, follow-up due / overdue, lifecycle state), search
 * (company, owner name or email, phone) and sorts live in the URL, so dashboard links open the list
 * filtered (components/crm/ClientFilters.tsx). Select rows to assign them to a sales executive in
 * one go (POST /v1/platform/staff/assignments).
 *
 * "Add Client" (POST /v1/platform/tenants) invites the owner by email (they choose their own
 * password) and, when provisioning is on, starts preparing the client's own database.
 */
'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Building2, Plus, CheckCircle, UserPlus, X } from 'lucide-react';
import api, { getErrorMessage } from '@/lib/api';
import { StaffRef, Tenant } from '@/types';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Tabs, TabItem } from '@/components/ui/Tabs';
import { ClientFilters, useClientFilters } from '@/components/crm/ClientFilters';
import { ClientsTable, ClientRowView, toRowFromTenant } from '@/components/crm/ClientsTable';
import { AssignStaffModal } from '@/components/crm/AssignStaffModal';
import { PaymentsList } from '@/components/tenants/PaymentsTable';
import { Pagination } from '@/components/ui/Pagination';

type TenantsTab = 'clients' | 'payments';

const emptyForm = { companyName: '', phone: '', gstNumber: '', ownerName: '', ownerEmail: '', trialDays: '7' };
const PAGE_SIZE = 20;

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
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const tab: TenantsTab = searchParams.get('tab') === 'payments' ? 'payments' : 'clients';
  const setTab = (next: TenantsTab) => {
    const params = new URLSearchParams(searchParams.toString());
    if (next === 'clients') params.delete('tab');
    else params.set('tab', next);
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };
  const [paymentsTotal, setPaymentsTotal] = useState<number | undefined>(undefined);

  const { filters, update, query, active } = useClientFilters();
  const [rows, setRows] = useState<ClientRowView[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [staffOptions, setStaffOptions] = useState<StaffRef[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [assignFor, setAssignFor] = useState<{ ids: string[]; label: string; current?: string | null } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<Created | null>(null);

  const queryKey = JSON.stringify(query);
  useEffect(() => {
    setPage(1);
    setSelected(new Set());
  }, [queryKey]);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await api.get('/v1/platform/tenants', { params: { ...JSON.parse(queryKey), page, limit: PAGE_SIZE } });
      setRows((res.data.data as Tenant[]).map(toRowFromTenant));
      setTotalPages(res.data.meta?.totalPages || 1);
      setTotal(res.data.meta?.total ?? 0);
    } catch (err) {
      setLoadError(getErrorMessage(err, 'Could not load clients.'));
    } finally {
      setLoading(false);
    }
  }, [page, queryKey]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    api.get('/v1/platform/staff/options').then((r) => setStaffOptions(r.data.data), () => setStaffOptions([]));
  }, []);

  const toggle = (id: string) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const toggleAll = () => setSelected((s) => (rows.every((r) => s.has(r.id)) ? new Set() : new Set(rows.map((r) => r.id))));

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

  const tabItems: TabItem<TenantsTab>[] = [
    { value: 'clients', label: 'Clients', count: total > 0 ? total : undefined },
    { value: 'payments', label: 'Payments', count: paymentsTotal },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-[26px] sm:text-[28px] font-semibold tracking-tight text-slate-900 flex items-center space-x-2">
            <Building2 className="w-6 h-6 text-primary-600" />
            <span>Clients</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            {tab === 'payments'
              ? 'Every payment made via Razorpay checkout or recorded manually for Insuraa clients.'
              : 'Every company using Insuraa: plan, who looks after it, and when it last used the software.'}
          </p>
        </div>
        {tab === 'clients' && (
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
        )}
      </div>

      <Tabs label="Clients sections" items={tabItems} value={tab} onChange={setTab} />

      {tab === 'payments' ? (
        <PaymentsList onTotalChange={setPaymentsTotal} />
      ) : (
        <>
          <Card className="p-4">
            <ClientFilters filters={filters} update={update} active={active} staffOptions={staffOptions} showState />
          </Card>

          {notice && (
            <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs" role="status">
              <span>{notice}</span>
              <button onClick={() => setNotice(null)} aria-label="Dismiss"><X className="w-4 h-4" /></button>
            </div>
          )}

          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-b border-slate-900/[0.06] text-xs text-slate-500">
              <span>{loading ? 'Loading…' : `${total} client${total === 1 ? '' : 's'}`}</span>
              {selected.size > 0 && (
                <span className="flex items-center gap-2">
                  <span className="font-semibold text-slate-700">{selected.size} selected</span>
                  <Button size="sm" onClick={() => setAssignFor({ ids: [...selected], label: `${selected.size} selected client${selected.size === 1 ? '' : 's'}`, current: null })}>
                    <UserPlus className="w-3.5 h-3.5 mr-1.5" /> Assign
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>Clear</Button>
                </span>
              )}
            </div>
            <ClientsTable
              variant="admin"
              rows={rows}
              loading={loading}
              error={loadError}
              onRetry={load}
              selected={selected}
              onToggle={toggle}
              onToggleAll={toggleAll}
              onAssign={(r) => setAssignFor({ ids: [r.id], label: r.name, current: r.assignedStaff?.id ?? null })}
              emptyText={active ? 'No clients match these filters.' : 'No clients yet.'}
            />
            <Pagination className="p-4 border-t border-slate-900/[0.06]" page={page} totalPages={totalPages} total={total} pageSize={PAGE_SIZE} onPageChange={setPage} itemLabel="clients" />
          </Card>
        </>
      )}

      <AssignStaffModal
        isOpen={!!assignFor}
        tenantIds={assignFor?.ids ?? []}
        clientLabel={assignFor?.label ?? ''}
        currentStaffId={assignFor?.current}
        staffOptions={staffOptions}
        onClose={() => setAssignFor(null)}
        onDone={(message) => {
          setAssignFor(null);
          setSelected(new Set());
          setNotice(message);
          load();
        }}
      />

      <Modal isOpen={isCreateOpen} onClose={() => setIsCreateOpen(false)} title="Add Client" description="Creates the company and invites its owner by email." maxWidth="lg">
        <form onSubmit={handleCreate} className="space-y-4">
          {error && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">{error}</div>}
          <p className="text-xs font-semibold text-slate-500">Company</p>
          <Input label="Company name" required minLength={2} value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} placeholder="e.g. Shah Insurance Brokers" />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input label="Company phone" type="tel" inputMode="numeric" maxLength={14} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="10-digit mobile (optional)" />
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
                <strong>{created.companyName}</strong> was created. An invitation was {created.emailStatus === 'SENT' ? 'emailed' : created.emailStatus === 'QUEUED' ? 'queued for email (it is sent within moments)' : 'prepared, but the email could not be sent (check the SMTP settings, then resend it from the client page)'} to <strong data-testid="created-email">{created.email}</strong>.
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
