/**
 * One client's page for the super admin (GET /v1/platform/tenants/:id).
 *
 * Shows the lifecycle (<LifecycleCard>: state, trial and retention dates, policy/AI allowances,
 * history, permanent deletion), plan and usage, company (address, verified GST) and owner,
 * subscriptions and payments. Actions are shown only when the client's state allows them:
 * extend the trial, suspend / reactivate, activate a plan with an offline payment (the same client
 * and database continue). Each action reloads the page data.
 * Infrastructure, provisioning jobs, members and invitations are in <TenantOperations>.
 */
'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Building2, CalendarPlus, CreditCard, PauseCircle, PlayCircle, RefreshCw } from 'lucide-react';
import api, { getErrorMessage } from '@/lib/api';
import { Plan, TenantDetail } from '@/types';
import { Card, CardHeader, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { TenantOperations } from '@/components/tenants/TenantOperations';
import { LifecycleCard } from '@/components/tenants/LifecycleCard';
import { formatDate, formatDateTime, formatPaise, stateLabel, tenantStatusVariant } from '@/lib/utils';

type Dialog = 'extend' | 'plan' | 'suspend' | null;

export default function TenantDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [detail, setDetail] = useState<TenantDetail | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [dialog, setDialog] = useState<Dialog>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [days, setDays] = useState('7');
  const [reason, setReason] = useState('');
  const [planForm, setPlanForm] = useState({ planId: '', periods: '1', amountRupees: '', note: '' });

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [d, p] = await Promise.all([api.get(`/v1/platform/tenants/${id}`), api.get('/v1/platform/plans')]);
      setDetail(d.data.data);
      setPlans((p.data.data as Plan[]).filter((x) => x.isActive));
    } catch (err) {
      setLoadError(getErrorMessage(err, 'Failed to load client.'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (action: () => Promise<unknown>, success: string) => {
    setSaving(true);
    setError(null);
    try {
      await action();
      setDialog(null);
      setNotice(success);
      await load();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const setStatus = (status: 'active' | 'suspended', why?: string) =>
    run(() => api.patch(`/v1/platform/tenants/${id}/status`, { status, reason: why || undefined }), `Client ${status === 'active' ? 'reactivated' : 'suspended'}.`);

  if (loading && !detail) {
    return (
      <div className="py-20 text-center text-xs text-slate-400">
        <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-primary-600" /> Loading client...
      </div>
    );
  }
  if (loadError || !detail) {
    return <div className="p-4 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm">{loadError}</div>;
  }

  const { tenant, owner, lifecycle, trialSummary, subscriptions, payments } = detail;
  const state = lifecycle.storedState;
  // Which actions the backend allows in this state (it re-checks every one).
  const canExtend = ['ACTIVE_TRIAL', 'TRIAL_EXPIRING', 'TRIAL_EXPIRED', 'CLEANUP_ELIGIBLE'].includes(state) && !!lifecycle.trialStartedAt;
  const canActivatePlan = ['ACTIVE_TRIAL', 'TRIAL_EXPIRING', 'TRIAL_EXPIRED', 'CLEANUP_ELIGIBLE', 'SUSPENDED', 'ACTIVE_PAID'].includes(state);
  const canSuspend = !['SUSPENDED', 'DELETION_IN_PROGRESS', 'DELETED'].includes(state);
  const address = tenant.contact?.address;
  const selectedPlan = plans.find((p) => p._id === planForm.planId);

  return (
    <div className="space-y-6">
      <Link href="/tenants" className="inline-flex items-center text-xs font-semibold text-slate-500 hover:text-primary-600">
        <ArrowLeft className="w-3.5 h-3.5 mr-1" /> All clients
      </Link>

      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <Building2 className="w-6 h-6 text-primary-600" />
            <span>{tenant.name}</span>
            <Badge variant={tenantStatusVariant(lifecycle.state)}>{stateLabel(lifecycle.state)}</Badge>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            {tenant.slug} · created {formatDate(tenant.createdAt)}
            {lifecycle.suspendedReason && <> · reason: {lifecycle.suspendedReason}</>}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canExtend && (
            <Button variant="outline" size="sm" onClick={() => { setError(null); setDialog('extend'); }}>
              <CalendarPlus className="w-4 h-4 mr-1.5" /> Extend trial
            </Button>
          )}
          {canActivatePlan && (
            <Button size="sm" onClick={() => { setError(null); setPlanForm({ planId: plans[0]?._id ?? '', periods: '1', amountRupees: plans[0] ? String(plans[0].priceInPaise / 100) : '', note: '' }); setDialog('plan'); }}>
              <CreditCard className="w-4 h-4 mr-1.5" /> Activate plan
            </Button>
          )}
          {state === 'SUSPENDED' && (
            <Button variant="secondary" size="sm" isLoading={saving} onClick={() => setStatus('active')}>
              <PlayCircle className="w-4 h-4 mr-1.5" /> Reactivate
            </Button>
          )}
          {canSuspend && (
            <Button variant="danger" size="sm" onClick={() => { setError(null); setReason(''); setDialog('suspend'); }}>
              <PauseCircle className="w-4 h-4 mr-1.5" /> Suspend
            </Button>
          )}
        </div>
      </div>

      {notice && <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs" role="status">{notice}</div>}
      {error && !dialog && <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">{error}</div>}

      <LifecycleCard detail={detail} onChanged={load} />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card>
          <CardHeader><h3 className="text-sm font-semibold">Plan & usage</h3></CardHeader>
          <CardContent className="space-y-2 text-xs">
            <Row label="Plan" value={tenant.currentPlanId && typeof tenant.currentPlanId === 'object' ? tenant.currentPlanId.name : subscriptions.find((s) => s.status === 'active')?.planSnapshot.name ?? 'None (trial)'} />
            <Row label="Users" value={`${tenant.usage.users} of ${tenant.limits.maxUsers ?? 'unlimited'}`} />
            <Row label="Customers" value={`${tenant.usage.customers} of ${tenant.limits.maxCustomers ?? 'unlimited'}`} />
            <Row label="Customers added in trial" value={trialSummary.customersCreatedDuringTrial === null ? '—' : String(trialSummary.customersCreatedDuringTrial)} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader><h3 className="text-sm font-semibold">Company</h3></CardHeader>
          <CardContent className="space-y-2 text-xs">
            <Row label="Phone" value={tenant.contact?.phone || '—'} />
            <Row label="GST" value={tenant.contact?.gstNumber ? `${tenant.contact.gstNumber}${tenant.contact.gstVerifiedAt ? ' (verified)' : ''}` : '—'} />
            <Row label="Address" value={address ? `${address.line1}${address.line2 ? `, ${address.line2}` : ''}, ${address.city}, ${address.state} ${address.pincode}, ${address.country}` : '—'} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader><h3 className="text-sm font-semibold">Owner</h3></CardHeader>
          <CardContent className="space-y-2 text-xs">
            <Row label="Name" value={owner?.name ?? 'Invitation pending'} />
            <Row label="Email" value={owner?.email} />
            <Row label="Phone" value={owner?.phone || '—'} />
            <Row label="Last login" value={owner?.lastLoginAt ? formatDateTime(owner.lastLoginAt) : 'Never'} />
          </CardContent>
        </Card>
      </div>

      <TenantOperations tenantId={id} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader><h3 className="text-sm font-semibold">Subscriptions</h3></CardHeader>
          <SimpleTable
            head={['Plan', 'Status', 'Period', 'Via']}
            rows={subscriptions.map((s) => [s.planSnapshot.name, s.status, `${formatDate(s.currentPeriodStart)} – ${formatDate(s.currentPeriodEnd)}`, s.gateway])}
            empty="No subscriptions yet."
          />
        </Card>
        <Card>
          <CardHeader><h3 className="text-sm font-semibold">Payments</h3></CardHeader>
          <SimpleTable
            head={['Amount', 'Status', 'Date', 'Note']}
            rows={payments.map((p) => [formatPaise(p.amountInPaise), p.status, formatDate(p.paidAt ?? p.createdAt), p.note || '—'])}
            empty="No payments yet."
          />
        </Card>
      </div>

      <Modal isOpen={dialog === 'extend'} onClose={() => setDialog(null)} title="Extend trial" description="Adds days from today or from the current end date, whichever is later.">
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); run(() => api.post(`/v1/platform/tenants/${id}/extend-trial`, { days: Number(days) }), `Trial extended by ${days} days.`); }}>
          {error && <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">{error}</div>}
          <Input label="Days to add" type="number" min={1} max={90} required value={days} onChange={(e) => setDays(e.target.value)} />
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <Button type="button" variant="outline" onClick={() => setDialog(null)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Extend</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={dialog === 'suspend'} onClose={() => setDialog(null)} title="Suspend client" description="Everyone in this client is blocked until you reactivate it. No data is deleted.">
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); setStatus('suspended', reason); }}>
          {error && <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">{error}</div>}
          <Input label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Unpaid invoice" />
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <Button type="button" variant="outline" onClick={() => setDialog(null)}>Back</Button>
            <Button type="submit" variant="danger" isLoading={saving}>Suspend</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={dialog === 'plan'} onClose={() => setDialog(null)} title="Activate plan" description="Use this when the client has paid offline (bank transfer, UPI, cash). The same client, project and data continue.">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const amount = planForm.amountRupees === '' ? undefined : Math.round(Number(planForm.amountRupees) * 100);
            run(
              () => api.post(`/v1/platform/tenants/${id}/assign-plan`, { planId: planForm.planId, periods: Number(planForm.periods), amountInPaise: amount, note: planForm.note || undefined }),
              'Plan activated.'
            );
          }}
        >
          {error && <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">{error}</div>}
          <Select
            label="Plan"
            required
            value={planForm.planId}
            onChange={(e) => {
              const p = plans.find((x) => x._id === e.target.value);
              setPlanForm({ ...planForm, planId: e.target.value, amountRupees: p ? String((p.priceInPaise / 100) * Number(planForm.periods || 1)) : '' });
            }}
            options={plans.map((p) => ({ value: p._id, label: `${p.name} — ${formatPaise(p.priceInPaise)}/${p.interval}` }))}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Billing periods paid"
              type="number"
              min={1}
              max={36}
              required
              value={planForm.periods}
              onChange={(e) => setPlanForm({ ...planForm, periods: e.target.value, amountRupees: selectedPlan ? String((selectedPlan.priceInPaise / 100) * Number(e.target.value || 1)) : planForm.amountRupees })}
            />
            <Input label="Amount received (₹)" type="number" min={0} step="0.01" value={planForm.amountRupees} onChange={(e) => setPlanForm({ ...planForm, amountRupees: e.target.value })} helperText="Empty = complimentary" />
          </div>
          <Input label="Note" value={planForm.note} onChange={(e) => setPlanForm({ ...planForm, note: e.target.value })} placeholder="e.g. UPI ref 1234" />
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <Button type="button" variant="outline" onClick={() => setDialog(null)}>Cancel</Button>
            <Button type="submit" isLoading={saving} disabled={!planForm.planId}>Activate</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

const Row = ({ label, value }: { label: string; value?: string }) => (
  <div className="flex justify-between gap-4">
    <span className="text-slate-500">{label}</span>
    <span className="font-medium text-slate-900 text-right">{value ?? '—'}</span>
  </div>
);

const SimpleTable = ({ head, rows, empty }: { head: string[]; rows: (string | undefined)[][]; empty: string }) => (
  <div className="overflow-x-auto">
    <table className="w-full text-left text-xs text-slate-600">
      <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 font-semibold border-b border-slate-200">
        <tr>{head.map((h) => <th key={h} className="px-5 py-2.5">{h}</th>)}</tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {rows.length === 0 ? (
          <tr><td colSpan={head.length} className="px-5 py-6 text-center text-slate-400">{empty}</td></tr>
        ) : (
          rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className="px-5 py-2.5">{c ?? '—'}</td>)}</tr>)
        )}
      </tbody>
    </table>
  </div>
);
