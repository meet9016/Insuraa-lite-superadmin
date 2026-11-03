/**
 * Plan catalogue for the super admin (/v1/platform/plans): list all plans, create a plan
 * (code, price in rupees stored as paise, interval, user and customer limits, features),
 * and switch a plan active/inactive or public/hidden. Price and interval can't be edited after
 * creation; create a new plan instead, so existing subscriptions keep what they bought.
 */
'use client';

import React, { useEffect, useState } from 'react';
import { CreditCard, Plus, RefreshCw } from 'lucide-react';
import api, { getErrorMessage } from '@/lib/api';
import { Plan } from '@/types';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { formatPaise } from '@/lib/utils';

const emptyForm = { code: '', name: '', description: '', priceRupees: '', interval: 'month', maxUsers: '', maxCustomers: '', features: '' };
const limitOrNull = (v: string) => (v.trim() === '' ? null : Number(v));

export default function PlansPage() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);
  const [isOpen, setIsOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await api.post('/v1/platform/plans', {
        code: form.code,
        name: form.name,
        description: form.description || undefined,
        priceInPaise: Math.round(Number(form.priceRupees) * 100),
        interval: form.interval,
        limits: { maxUsers: limitOrNull(form.maxUsers), maxCustomers: limitOrNull(form.maxCustomers) },
        features: form.features.split(',').map((f) => f.trim()).filter(Boolean),
      });
      setIsOpen(false);
      setForm(emptyForm);
      load();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to create plan.'));
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (plan: Plan, field: 'isActive' | 'isPublic') => {
    try {
      await api.patch(`/v1/platform/plans/${plan._id}`, { [field]: !plan[field] });
      load();
    } catch (err) {
      alert(getErrorMessage(err));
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
        <Button onClick={() => { setError(null); setIsOpen(true); }} className="space-x-1.5">
          <Plus className="w-4 h-4" />
          <span>Add Plan</span>
        </Button>
      </div>

      <Card>
        <div className="overflow-x-auto rounded-t-card">
          <table className="w-full text-left text-sm text-slate-600">
            <thead className="bg-slate-100/70 text-slate-500 font-semibold text-[13px] border-b border-slate-900/[0.06]">
              <tr>
                <th className="px-5 py-3.5">Plan</th>
                <th className="px-5 py-3.5">Price</th>
                <th className="px-5 py-3.5">Users</th>
                <th className="px-5 py-3.5">Customers</th>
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
                    <td className="px-5 py-3.5 text-xs">{p.limits.maxCustomers ?? 'Unlimited'}</td>
                    <td className="px-5 py-3.5 text-xs">{p.features.join(', ') || '—'}</td>
                    <td className="px-5 py-3.5 space-x-1">
                      <Badge variant={p.isActive ? 'success' : 'neutral'}>{p.isActive ? 'Active' : 'Inactive'}</Badge>
                      {!p.isPublic && <Badge variant="warning">Hidden</Badge>}
                    </td>
                    <td className="px-5 py-3.5 text-right space-x-2">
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

      <Modal isOpen={isOpen} onClose={() => setIsOpen(false)} title="Add Plan" description="Price and billing interval can't be changed later." maxWidth="lg">
        <form onSubmit={create} className="space-y-4">
          {error && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">{error}</div>}
          <div className="grid grid-cols-2 gap-3">
            <Input label="Name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Pro" />
            <Input label="Code" required pattern="[a-z0-9_]+" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="pro_monthly" helperText="lowercase, numbers, _" />
            <Input label="Price (₹)" type="number" min={0} step="0.01" required value={form.priceRupees} onChange={(e) => setForm({ ...form, priceRupees: e.target.value })} />
            <Select label="Billing interval" value={form.interval} onChange={(e) => setForm({ ...form, interval: e.target.value })} options={[{ value: 'month', label: 'Monthly' }, { value: 'year', label: 'Yearly' }]} />
            <Input label="Max users" type="number" min={1} value={form.maxUsers} onChange={(e) => setForm({ ...form, maxUsers: e.target.value })} helperText="Empty = unlimited" />
            <Input label="Max customers" type="number" min={1} value={form.maxCustomers} onChange={(e) => setForm({ ...form, maxCustomers: e.target.value })} helperText="Empty = unlimited" />
          </div>
          <Input label="Features" value={form.features} onChange={(e) => setForm({ ...form, features: e.target.value })} placeholder="customers, reports" helperText="Comma-separated" />
          <Input label="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-900/[0.06]">
            <Button type="button" variant="outline" onClick={() => setIsOpen(false)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Create Plan</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
