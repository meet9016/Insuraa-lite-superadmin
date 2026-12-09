/**
 * One client's page for the super admin (GET /v1/platform/tenants/:id).
 *
 * Layout: a header (name, state, plan, assigned sales executive, actions), then tabs so only one
 * topic shows at a time (the tab is kept in the URL, ?tab=):
 *   Overview        sales & engagement, plan & usage, company, primary contact
 *   Notes           the interaction timeline and follow-ups (ActivityNotes)
 *   Users           members (with last activity / login in this client) and invitations
 *   Billing         subscriptions and payments
 *   Lifecycle       trial and retention dates, allowances, history, permanent deletion
 *   Infrastructure  workspace, Atlas resources and provisioning jobs
 * A red dot marks Lifecycle / Infrastructure when they need a decision.
 *
 * Shows the lifecycle (<LifecycleCard>: state, trial and retention dates, policy/AI allowances,
 * history, permanent deletion), plan and usage, company (address, verified GST) and owner,
 * subscriptions and payments. Actions are shown only when the client's state allows them:
 * extend the trial, suspend / reactivate, activate a plan with an offline payment (the same client
 * and database continue). Each action reloads the page data.
 * Infrastructure, provisioning jobs, members and invitations are in <TenantOperations>.
 * Sales: <EngagementCard> (last activity and login, assigned sales executive with Assign /
 * Change, last interaction, next follow-up, each user's activity) and <ActivityNotes> (the
 * interaction timeline with notes and follow-ups, components/crm).
 */
'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Building2, CalendarPlus, CreditCard, PauseCircle, PlayCircle, RefreshCw } from 'lucide-react';
import api, { getErrorMessage } from '@/lib/api';
import { Plan, StaffRef, TenantDetail } from '@/types';
import { Card, CardHeader, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { TenantOperations } from '@/components/tenants/TenantOperations';
import { LifecycleCard } from '@/components/tenants/LifecycleCard';
import { EngagementCard } from '@/components/crm/EngagementCard';
import { ActivityNotes } from '@/components/crm/ActivityNotes';
import { AssignStaffModal } from '@/components/crm/AssignStaffModal';
import { Tabs, TabItem } from '@/components/ui/Tabs';
import { formatDate, formatDateTime, formatPaise, stateLabel, tenantStatusVariant } from '@/lib/utils';

type Dialog = 'extend' | 'plan' | 'suspend' | 'assign' | null;
type Tab = 'overview' | 'notes' | 'users' | 'billing' | 'lifecycle' | 'infrastructure';
const TABS: Tab[] = ['overview', 'notes', 'users', 'billing', 'lifecycle', 'infrastructure'];
/** States where the Lifecycle tab holds a decision (extend, convert, or delete). */
const LIFECYCLE_ATTENTION = ['TRIAL_EXPIRING', 'TRIAL_EXPIRED', 'CLEANUP_ELIGIBLE', 'DELETION_IN_PROGRESS', 'PROVISIONING_FAILED'];

export default function TenantDetailPage() {
  return (
    <Suspense fallback={null}>
      <TenantDetailView />
    </Suspense>
  );
}

function TenantDetailView() {
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const tab = (TABS.find((t) => t === params.get('tab')) ?? 'overview') as Tab;
  const setTab = (t: Tab) => router.replace(t === 'overview' ? pathname : `${pathname}?tab=${t}`, { scroll: false });
  const [notesCount, setNotesCount] = useState<number | undefined>(undefined);
  const [detail, setDetail] = useState<TenantDetail | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [staffOptions, setStaffOptions] = useState<StaffRef[]>([]);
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
      const [d, p, s] = await Promise.all([api.get(`/v1/platform/tenants/${id}`), api.get('/v1/platform/plans'), api.get('/v1/platform/staff/options').catch(() => null)]);
      setDetail(d.data.data);
      setPlans((p.data.data as Plan[]).filter((x) => x.isActive));
      setStaffOptions(s?.data.data ?? []);
      api.get(`/v1/platform/crm/clients/${id}/notes`, { params: { limit: 1 } }).then((r) => setNotesCount(r.data.meta?.total ?? 0), () => undefined);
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
    return <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">{loadError}</div>;
  }

  const { tenant, owner, lifecycle, trialSummary, subscriptions, payments } = detail;
  const state = lifecycle.storedState;
  // Which actions the backend allows in this state (it re-checks every one).
  const canExtend = ['ACTIVE_TRIAL', 'TRIAL_EXPIRING', 'TRIAL_EXPIRED', 'CLEANUP_ELIGIBLE'].includes(state) && !!lifecycle.trialStartedAt;
  const canActivatePlan = ['ACTIVE_TRIAL', 'TRIAL_EXPIRING', 'TRIAL_EXPIRED', 'CLEANUP_ELIGIBLE', 'SUSPENDED', 'ACTIVE_PAID'].includes(state);
  const canSuspend = !['SUSPENDED', 'DELETION_IN_PROGRESS', 'DELETED'].includes(state);
  const address = tenant.contact?.address;
  const selectedPlan = plans.find((p) => p._id === planForm.planId);

  const planName = tenant.currentPlanId && typeof tenant.currentPlanId === 'object' ? tenant.currentPlanId.name : subscriptions.find((s) => s.status === 'active')?.planSnapshot.name ?? null;
  const workspace = (tenant as { infra?: { status?: string } }).infra?.status ?? 'LEGACY_SHARED';
  const tabs: TabItem<Tab>[] = [
    { value: 'overview', label: 'Overview' },
    { value: 'notes', label: 'Notes', count: notesCount },
    { value: 'users', label: 'Users', count: detail.members.filter((m) => m.status === 'active').length },
    { value: 'billing', label: 'Billing' },
    { value: 'lifecycle', label: 'Lifecycle', alert: LIFECYCLE_ATTENTION.includes(lifecycle.state) },
    { value: 'infrastructure', label: 'Infrastructure', alert: workspace === 'FAILED_NEEDS_REVIEW' },
  ];

  return (
    <div className="space-y-5">
      <Link href="/tenants" className="inline-flex items-center text-xs font-semibold text-slate-500 hover:text-primary-600">
        <ArrowLeft className="w-3.5 h-3.5 mr-1" /> All clients
      </Link>

      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[26px] sm:text-[28px] font-semibold tracking-tight text-slate-900 flex flex-wrap items-center gap-2">
            <Building2 className="w-6 h-6 text-primary-600" />
            <span className="min-w-0 break-words">{tenant.name}</span>
            <Badge variant={tenantStatusVariant(lifecycle.state)}>{stateLabel(lifecycle.state)}</Badge>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            {planName ? `${planName} plan` : 'No paid plan'}
            {' · '}
            {detail.crm.assignedStaff ? `looked after by ${detail.crm.assignedStaff.name}` : 'no sales executive'}
            {' · '}client since {formatDate(tenant.createdAt)}
            {lifecycle.suspendedReason && <> · suspended: {lifecycle.suspendedReason}</>}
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
              <CreditCard className="w-4 h-4 mr-1.5" /> {state === 'ACTIVE_PAID' ? 'Renew / change plan' : 'Activate plan'}
            </Button>
          )}
          {state === 'SUSPENDED' && (
            <Button variant="secondary" size="sm" isLoading={saving} onClick={() => setStatus('active')}>
              <PlayCircle className="w-4 h-4 mr-1.5" /> Reactivate
            </Button>
          )}
          {canSuspend && (
            <Button variant="outline" size="sm" className="text-rose-700" onClick={() => { setError(null); setReason(''); setDialog('suspend'); }}>
              <PauseCircle className="w-4 h-4 mr-1.5" /> Suspend
            </Button>
          )}
        </div>
      </div>

      {notice && <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs" role="status">{notice}</div>}
      {error && !dialog && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">{error}</div>}

      <Tabs label="Client sections" items={tabs} value={tab} onChange={setTab} />

      {tab === 'overview' && (
        <div className="space-y-5">
          <EngagementCard activity={detail.activity} crm={detail.crm} assignedStaff={detail.crm.assignedStaff} deleted={state === 'DELETED'} onAssign={state === 'DELETED' ? undefined : () => { setError(null); setDialog('assign'); }} />
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <Card>
              <CardHeader><h3>Plan &amp; usage</h3></CardHeader>
              <CardContent className="space-y-2 text-xs">
                <Row label="Plan" value={planName ?? 'None (trial)'} />
                {lifecycle.trialEndsAt && ['ACTIVE_TRIAL', 'TRIAL_EXPIRING', 'TRIAL_EXPIRED', 'CLEANUP_ELIGIBLE'].includes(lifecycle.state) && <Row label="Trial ends" value={formatDateTime(lifecycle.trialEndsAt)} />}
                {subscriptions.find((x) => x.status === 'active') && <Row label="Paid until" value={formatDate(subscriptions.find((x) => x.status === 'active')!.currentPeriodEnd)} />}
                <Row label="Users" value={`${tenant.usage.users} of ${tenant.limits.maxUsers ?? 'unlimited'}`} />
                <Row label="Customers" value={`${tenant.usage.customers} of ${tenant.limits.maxCustomers ?? 'unlimited'}`} />
                <Row label="Policies" value={`${tenant.entitlements.policies.used} of ${tenant.entitlements.policies.assigned ?? 'unlimited'}`} />
              </CardContent>
            </Card>
            <Card>
              <CardHeader><h3>Primary contact</h3></CardHeader>
              <CardContent className="space-y-2 text-xs">
                <Row label="Name" value={owner?.name ?? (state === 'DELETED' ? 'Removed (client deleted)' : 'Invitation pending')} />
                <Row label="Email" value={owner?.email} />
                <Row label="Phone" value={owner?.phone || tenant.contact?.phone || '—'} />
              </CardContent>
            </Card>
            <Card>
              <CardHeader><h3>Company</h3></CardHeader>
              <CardContent className="space-y-2 text-xs">
                <Row label="Phone" value={tenant.contact?.phone || '—'} />
                <Row label="GST" value={tenant.contact?.gstNumber ? `${tenant.contact.gstNumber}${tenant.contact.gstVerifiedAt ? ' (verified)' : ''}` : '—'} />
                <Row label="Address" value={address ? `${address.line1}${address.line2 ? `, ${address.line2}` : ''}, ${address.city}, ${address.state} ${address.pincode}, ${address.country}` : '—'} />
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {tab === 'notes' && <ActivityNotes clientId={id} clientName={tenant.name} onChanged={() => { load(); }} />}

      {tab === 'users' && <TenantOperations tenantId={id} section="people" lifecycleState={state} />}

      {tab === 'billing' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <Card>
            <CardHeader><h3>Subscriptions</h3></CardHeader>
            <SimpleTable
              head={['Plan', 'Status', 'Period', 'Via']}
              rows={subscriptions.map((s) => [s.planSnapshot.name, s.status, `${formatDate(s.currentPeriodStart)} – ${formatDate(s.currentPeriodEnd)}`, s.gateway])}
              empty="No subscriptions yet."
            />
          </Card>
          <Card>
            <CardHeader><h3>Payments</h3></CardHeader>
            <SimpleTable
              head={['Amount', 'Status', 'Date', 'Note']}
              rows={payments.map((p) => [formatPaise(p.amountInPaise), p.status, formatDate(p.paidAt ?? p.createdAt), p.note || '—'])}
              empty="No payments yet."
            />
          </Card>
        </div>
      )}

      {tab === 'lifecycle' && (
        <div className="space-y-5">
          <LifecycleCard detail={detail} onChanged={load} />
          <p className="text-[12px] text-slate-500">Customers added during the trial: {trialSummary.customersCreatedDuringTrial === null ? '—' : trialSummary.customersCreatedDuringTrial}</p>
        </div>
      )}

      {tab === 'infrastructure' && <TenantOperations tenantId={id} section="infrastructure" lifecycleState={state} />}

      <AssignStaffModal
        isOpen={dialog === 'assign'}
        tenantIds={[id]}
        clientLabel={tenant.name}
        currentStaffId={detail.crm.assignedStaff?.id ?? null}
        staffOptions={staffOptions}
        onClose={() => setDialog(null)}
        onDone={(message) => { setDialog(null); setNotice(message); load(); }}
      />

      <Modal isOpen={dialog === 'extend'} onClose={() => setDialog(null)} title="Extend trial" description="Adds days from today or from the current end date, whichever is later.">
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); run(() => api.post(`/v1/platform/tenants/${id}/extend-trial`, { days: Number(days) }), `Trial extended by ${days} days.`); }}>
          {error && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">{error}</div>}
          <Input label="Days to add" type="number" min={1} max={90} required value={days} onChange={(e) => setDays(e.target.value)} />
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-900/[0.06]">
            <Button type="button" variant="outline" onClick={() => setDialog(null)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Extend</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={dialog === 'suspend'} onClose={() => setDialog(null)} title="Suspend client" description="Everyone in this client is blocked until you reactivate it. No data is deleted.">
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); setStatus('suspended', reason); }}>
          {error && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">{error}</div>}
          <Input label="Reason" optional value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Unpaid invoice" />
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-900/[0.06]">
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
          {error && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">{error}</div>}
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
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-900/[0.06]">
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
    <table className="ins-table w-full text-left text-xs text-slate-600">
      <thead className="bg-slate-100/70 text-slate-500 font-semibold text-[13px] border-b border-slate-900/[0.06]">
        <tr>{head.map((h) => <th key={h} className="px-5 py-2.5">{h}</th>)}</tr>
      </thead>
      <tbody className="divide-y divide-slate-900/[0.06]">
        {rows.length === 0 ? (
          <tr><td colSpan={head.length} className="px-5 py-6 text-center text-slate-400">{empty}</td></tr>
        ) : (
          rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className="px-5 py-2.5">{c ?? '—'}</td>)}</tr>)
        )}
      </tbody>
    </table>
  </div>
);
