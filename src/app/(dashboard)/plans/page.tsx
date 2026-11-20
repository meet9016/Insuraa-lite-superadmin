/**
 * Plan catalogue for the super admin (/v1/platform/plans): list all plans, create a plan
 * (code, price in rupees stored as paise, interval, user limit, policy credits per period,
 * features), edit a plan's name, limits and features, and switch it active/inactive or
 * public/hidden. Price and interval can't be edited after creation; create a new plan instead.
 *
 * Policy credits are copied to a client when a plan is activated, so editing them changes only
 * later purchases and renewals, never what a client already has. A plan without credits (older
 * plans, created before credits existed) gives unlimited uploads: it is flagged so it can be set.
 * "Apply to clients" (POST /plans/:id/apply-credits) gives the plan's current credits to the clients
 * already on it, after a preview of each client's before / after; it is offered after credits change.
 */
'use client';

import React, { useEffect, useState } from 'react';
import { AlertTriangle, CreditCard, Pencil, Plus, RefreshCw, Users } from 'lucide-react';
import api, { getErrorMessage } from '@/lib/api';
import { Plan } from '@/types';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { formatPaise } from '@/lib/utils';
import { useToast } from '@/components/ui/Toast';

const emptyForm = { code: '', name: '', description: '', priceRupees: '', interval: 'year', maxUsers: '', policyCredits: '', features: '' };
const limitOrNull = (v: string) => (v.trim() === '' ? null : Number(v));
const credits = (n: number | null) => (n === null ? 'Unlimited' : n.toLocaleString('en-IN'));

interface ApplyResult {
  plan: { id: string; name: string; policyCredits: number | null };
  applied: boolean;
  clients: { tenantId: string; name: string; before: number | null; after: number | null; used: number }[];
}

export default function PlansPage() {
  const toast = useToast();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);
  const [isOpen, setIsOpen] = useState(false);
  /** The plan being edited (null: creating a new one). */
  const [editing, setEditing] = useState<Plan | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** "Apply to clients": the plan, its preview / result, and state. */
  const [applyFor, setApplyFor] = useState<Plan | null>(null);
  const [preview, setPreview] = useState<ApplyResult | null>(null);
  const [applyBusy, setApplyBusy] = useState(false);
  const [applyError, setApplyError] = useState<string | null>(null);

  const openApply = async (plan: Plan) => {
    setApplyFor(plan);
    setPreview(null);
    setApplyError(null);
    try {
      setPreview((await api.post(`/v1/platform/plans/${plan._id}/apply-credits`, { apply: false })).data.data);
    } catch (err) {
      setApplyError(getErrorMessage(err, 'Could not load the clients on this plan.'));
    }
  };
  const runApply = async () => {
    if (!applyFor) return;
    setApplyBusy(true);
    setApplyError(null);
    try {
      setPreview((await api.post(`/v1/platform/plans/${applyFor._id}/apply-credits`, { apply: true })).data.data);
    } catch (err) {
      setApplyError(getErrorMessage(err, 'Could not apply the credits.'));
    } finally {
      setApplyBusy(false);
    }
  };

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/v1/platform/plans');
      setPlans(res.data.data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setError(null);
    setIsOpen(true);
  };
  const openEdit = (p: Plan) => {
    setEditing(p);
    setForm({
      code: p.code,
      name: p.name,
      description: p.description ?? '',
      priceRupees: String(p.priceInPaise / 100),
      interval: p.interval,
      maxUsers: p.limits.maxUsers ? String(p.limits.maxUsers) : '',
      policyCredits: p.limits.policyCredits ? String(p.limits.policyCredits) : '',
      features: p.features.join(', '),
    });
    setError(null);
    setIsOpen(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const common = {
      name: form.name,
      description: form.description || undefined,
      limits: { maxUsers: limitOrNull(form.maxUsers), policyCredits: limitOrNull(form.policyCredits) },
      features: form.features.split(',').map((f) => f.trim()).filter(Boolean),
    };
    try {
      if (editing) await api.patch(`/v1/platform/plans/${editing._id}`, common);
      else await api.post('/v1/platform/plans', { ...common, code: form.code, priceInPaise: Math.round(Number(form.priceRupees) * 100), interval: form.interval });
      const creditsChanged = editing && (editing.limits.policyCredits ?? null) !== common.limits.policyCredits;
      setIsOpen(false);
      setForm(emptyForm);
      load();
      // Clients already on this plan keep their old credits until applied: offer it now.
      if (creditsChanged) void openApply({ ...editing, limits: { ...editing.limits, policyCredits: common.limits.policyCredits } });
    } catch (err) {
      setError(getErrorMessage(err, editing ? 'Failed to save the plan.' : 'Failed to create plan.'));
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (plan: Plan, field: 'isActive' | 'isPublic') => {
    try {
      await api.patch(`/v1/platform/plans/${plan._id}`, { [field]: !plan[field] });
      toast.success(field === 'isActive' ? `${plan.name} is now ${plan.isActive ? 'inactive' : 'active'}.` : `${plan.name} is now ${plan.isPublic ? 'hidden from' : 'shown on'} the pricing page.`);
      load();
    } catch (err) {
      toast.apiError(err, 'Could not update the plan.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-[26px] sm:text-[28px] font-semibold tracking-tight text-slate-900 flex items-center space-x-2">
            <CreditCard className="w-6 h-6 text-primary-600" />
            <span>Plans</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">What clients can buy. Limits are copied to a client when a plan is activated.</p>
        </div>
        <Button onClick={openCreate} className="space-x-1.5">
          <Plus className="w-4 h-4" />
          <span>Add Plan</span>
        </Button>
      </div>

      {plans.some((p) => p.isActive && !p.limits.policyCredits) && (
        <div className="flex items-start gap-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 px-4 py-3 text-[13px]" role="status">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          <p>
            <strong>{plans.filter((p) => p.isActive && !p.limits.policyCredits).length} active {plans.filter((p) => p.isActive && !p.limits.policyCredits).length === 1 ? 'plan has' : 'plans have'} no policy credit limit</strong>, so a client who buys {plans.filter((p) => p.isActive && !p.limits.policyCredits).length === 1 ? 'it' : 'one'} gets unlimited uploads. Use <strong>Edit</strong> to set the credits per billing period (e.g. 1,000 / 5,000 / 10,000 a year), or deactivate plans you no longer sell. Then use <strong>Apply to clients</strong> to give the credits to clients already on the plan.
          </p>
        </div>
      )}

      <Card>
        <div className="overflow-x-auto rounded-t-card">
          <table className="ins-table w-full text-left text-sm text-slate-600">
            <thead className="bg-slate-100/70 text-slate-500 font-semibold text-[13px] border-b border-slate-900/[0.06]">
              <tr>
                <th className="px-5 py-3.5">Plan</th>
                <th className="px-5 py-3.5">Price</th>
                <th className="px-5 py-3.5">Users</th>
                <th className="px-5 py-3.5">Policy credits</th>
                <th className="px-5 py-3.5">Features</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-900/[0.06]">
              {loading ? (
                <tr><td colSpan={7} className="px-5 py-12 text-center text-xs text-slate-400"><RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-primary-600" />Loading plans...</td></tr>
              ) : plans.length === 0 ? (
                <tr><td colSpan={7} className="px-5 py-12 text-center text-xs text-slate-500">No plans yet.</td></tr>
              ) : (
                plans.map((p) => (
                  <tr key={p._id} className="hover:bg-slate-100/60 transition-colors">
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-slate-900">{p.name}</p>
                      <p className="text-[12px] text-slate-400">{p.code}</p>
                    </td>
                    <td className="px-5 py-3.5 text-xs">{formatPaise(p.priceInPaise)} / {p.interval}</td>
                    <td className="px-5 py-3.5 text-xs">{p.limits.maxUsers ?? 'Unlimited'}</td>
                    <td className="px-5 py-3.5 text-xs">
                      {p.limits.policyCredits ? (
                        <span className="font-semibold text-slate-900">{p.limits.policyCredits.toLocaleString('en-IN')} / {p.interval}</span>
                      ) : (
                        <button type="button" onClick={() => openEdit(p)} className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 font-semibold text-amber-800 hover:bg-amber-100" title="No credit limit set: clients get unlimited uploads. Click to set it.">
                          <AlertTriangle className="w-3 h-3" />Not set · unlimited
                        </button>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-xs">{p.features.join(', ') || '—'}</td>
                    <td className="px-5 py-3.5 space-x-1">
                      <Badge variant={p.isActive ? 'success' : 'neutral'}>{p.isActive ? 'Active' : 'Inactive'}</Badge>
                      {!p.isPublic && <Badge variant="warning">Hidden</Badge>}
                    </td>
                    <td className="px-5 py-3.5 text-right space-x-2 whitespace-nowrap">
                      <Button variant="outline" size="sm" onClick={() => openEdit(p)}><Pencil className="w-3.5 h-3.5 mr-1" />Edit</Button>
                      <Button variant="outline" size="sm" onClick={() => openApply(p)} title="Give this plan's credits to the clients already on it"><Users className="w-3.5 h-3.5 mr-1" />Apply to clients</Button>
                      <Button variant="outline" size="sm" onClick={() => toggle(p, 'isActive')}>{p.isActive ? 'Deactivate' : 'Activate'}</Button>
                      <Button variant="ghost" size="sm" onClick={() => toggle(p, 'isPublic')}>{p.isPublic ? 'Hide' : 'Show'}</Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal
        isOpen={!!applyFor}
        onClose={() => !applyBusy && setApplyFor(null)}
        title={preview?.applied ? 'Credits applied' : `Apply ${applyFor?.name ?? ''} credits to its clients`}
        description={
          preview?.applied
            ? 'These clients now have the plan’s credits for their current period.'
            : `Clients already on this plan get ${credits(applyFor?.limits.policyCredits ?? null)} credits per ${applyFor?.interval ?? 'period'} for the period they paid for. What they used is kept.`
        }
        maxWidth="lg"
      >
        <div className="space-y-4">
          {applyError && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">{applyError}</div>}
          {!preview && !applyError && <div className="h-24 rounded-xl bg-slate-100 animate-pulse" />}
          {preview && preview.clients.length === 0 && <p className="rounded-xl bg-slate-100 px-4 py-6 text-center text-xs text-slate-500">No client is on this plan right now.</p>}
          {preview && preview.clients.length > 0 && (
            <div className="rounded-xl border border-slate-900/[0.08] overflow-hidden">
              <table className="ins-table w-full text-left text-xs">
                <thead className="bg-slate-100/70 text-slate-500 font-semibold">
                  <tr>
                    <th className="px-3 py-2">Client</th>
                    <th className="px-3 py-2 text-right">Used</th>
                    <th className="px-3 py-2 text-right">{preview.applied ? 'Before' : 'Now'}</th>
                    <th className="px-3 py-2 text-right">{preview.applied ? 'After' : 'Will be'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-900/[0.06]">
                  {preview.clients.map((c) => (
                    <tr key={c.tenantId}>
                      <td className="px-3 py-2 font-medium text-slate-900">{c.name}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{c.used.toLocaleString('en-IN')}</td>
                      <td className="px-3 py-2 text-right tabular-nums text-slate-500">{credits(c.before)}</td>
                      <td className={`px-3 py-2 text-right tabular-nums font-semibold ${c.before === c.after ? 'text-slate-500' : 'text-primary-700'}`}>{credits(c.after)}{c.before === c.after && ' (same)'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {preview && !preview.applied && preview.clients.some((c) => c.after !== null && c.used > c.after) && (
            <p className="flex items-start gap-2 rounded-xl bg-amber-50 text-amber-800 px-3 py-2.5 text-xs"><AlertTriangle className="w-4 h-4 shrink-0" />Some clients already used more than the new total: they can’t upload again until their next period.</p>
          )}
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-900/[0.06]">
            <Button type="button" variant="outline" onClick={() => setApplyFor(null)} disabled={applyBusy}>{preview?.applied ? 'Close' : 'Not now'}</Button>
            {preview && !preview.applied && preview.clients.some((c) => c.before !== c.after) && (
              <Button type="button" isLoading={applyBusy} onClick={runApply}>Apply to {preview.clients.filter((c) => c.before !== c.after).length} client(s)</Button>
            )}
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        title={editing ? `Edit ${editing.name}` : 'Add Plan'}
        description={editing ? 'Changes apply to new purchases and renewals; clients keep what they already bought. Price and billing interval are fixed.' : "Price and billing interval can't be changed later."}
        maxWidth="lg"
      >
        <form onSubmit={save} className="space-y-4">
          {error && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">{error}</div>}
          <div className="grid grid-cols-2 gap-3">
            <Input label="Name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Gold" />
            <Input label="Code" required disabled={!!editing} pattern="[a-z0-9_]+" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="gold_yearly" helperText="lowercase, numbers, _" />
            <Input label="Price (₹)" type="number" min={0} step="0.01" required disabled={!!editing} value={form.priceRupees} onChange={(e) => setForm({ ...form, priceRupees: e.target.value })} />
            <Select label="Billing interval" disabled={!!editing} value={form.interval} onChange={(e) => setForm({ ...form, interval: e.target.value })} options={[{ value: 'month', label: 'Monthly' }, { value: 'year', label: 'Yearly' }]} />
            <Input label="Max users" type="number" min={1} value={form.maxUsers} onChange={(e) => setForm({ ...form, maxUsers: e.target.value })} helperText="Empty = unlimited" />
            <Input label="Policy credits per period" type="number" min={1} value={form.policyCredits} onChange={(e) => setForm({ ...form, policyCredits: e.target.value })} helperText={`Policy uploads a client can process per ${form.interval === 'year' ? 'year' : 'month'} (e.g. 1000). Empty = unlimited`} />
          </div>
          <Input label="Features" value={form.features} onChange={(e) => setForm({ ...form, features: e.target.value })} placeholder="customers, reports" helperText="Comma-separated" />
          <Input label="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-900/[0.06]">
            <Button type="button" variant="outline" onClick={() => setIsOpen(false)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>{editing ? 'Save changes' : 'Create Plan'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
