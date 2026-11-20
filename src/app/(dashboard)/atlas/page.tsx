/**
 * Atlas organizations used for client provisioning (GET /v1/platform/atlas/organizations).
 *
 * Shows each organization's project usage against its soft limit, capacity warnings, and the
 * provisioning mode (off / mock / atlas). Register a new organization with its service-account
 * client ID and secret: the secret is sent once, stored encrypted by the backend, and never shown
 * again (the form clears it). Organizations can be disabled or have their soft limit changed.
 * Provisioning uses ONLY the organization in the backend's ATLAS_ORG_ID (marked "Used for
 * provisioning"); any other registered organization is listed for reference and never used.
 */
'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Cloud, AlertTriangle, Plus } from 'lucide-react';
import api, { getErrorMessage } from '@/lib/api';
import { AtlasOrganizationView } from '@/types';
import { Card, CardContent } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { useToast } from '@/components/ui/Toast';
import { formatDate } from '@/lib/utils';

interface OrgList {
  organizations: AtlasOrganizationView[];
  capacity: { remainingSlots: number; waitingJobs: number };
  warnings: string[];
  provisioningMode: 'off' | 'mock' | 'atlas';
}

const emptyForm = { atlasOrgId: '', name: '', serviceAccountClientId: '', serviceAccountSecret: '', projectSoftLimit: '200' };

export default function AtlasPage() {
  const confirm = useConfirm();
  const toast = useToast();
  const [limitFor, setLimitFor] = useState<AtlasOrganizationView | null>(null);
  const [limitValue, setLimitValue] = useState('');
  const [limitSaving, setLimitSaving] = useState(false);
  const [data, setData] = useState<OrgList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api.get('/v1/platform/atlas/organizations');
      setData(res.data.data);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load organizations.'));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const closeForm = () => {
    setOpen(false);
    setForm(emptyForm); // never keep the secret in memory longer than needed
  };

  const register = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      await api.post('/v1/platform/atlas/organizations', {
        atlasOrgId: form.atlasOrgId.trim(),
        name: form.name.trim(),
        serviceAccountClientId: form.serviceAccountClientId.trim(),
        serviceAccountSecret: form.serviceAccountSecret,
        projectSoftLimit: Number(form.projectSoftLimit),
      });
      closeForm();
      await load();
    } catch (err) {
      setFormError(getErrorMessage(err, 'Could not register the organization.'));
      setForm((f) => ({ ...f, serviceAccountSecret: '' }));
    } finally {
      setSaving(false);
    }
  };

  const update = async (org: AtlasOrganizationView, body: { status?: 'ACTIVE' | 'DISABLED'; projectSoftLimit?: number }) => {
    setError(null);
    try {
      await api.patch(`/v1/platform/atlas/organizations/${org.id}`, body);
      await load();
    } catch (err) {
      setError(getErrorMessage(err, 'Could not update the organization.'));
    }
  };

  const changeLimit = (org: AtlasOrganizationView) => {
    setLimitValue(String(org.projectSoftLimit));
    setLimitFor(org);
  };
  const limitNumber = Number(limitValue);
  const limitProblem = limitValue.trim() === '' ? 'Enter the soft limit.' : !Number.isInteger(limitNumber) || limitNumber < 1 || limitNumber > 250 ? 'Enter a whole number from 1 to 250.' : null;
  const saveLimit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!limitFor || limitProblem) return;
    setLimitSaving(true);
    try {
      await api.patch(`/v1/platform/atlas/organizations/${limitFor.id}`, { projectSoftLimit: limitNumber });
      toast.success(`Soft limit for ${limitFor.name} is now ${limitNumber}.`);
      setLimitFor(null);
      await load();
    } catch (err) {
      toast.apiError(err, 'Could not change the soft limit.');
    } finally {
      setLimitSaving(false);
    }
  };
  const disable = async (org: AtlasOrganizationView) => {
    const ok = await confirm({
      title: `Disable ${org.name}?`,
      message: 'New clients are no longer placed in this organization. Clients already there keep working.',
      confirmLabel: 'Disable',
      action: () => api.patch(`/v1/platform/atlas/organizations/${org.id}`, { status: 'DISABLED' }),
    });
    if (ok) {
      toast.success(`${org.name} is disabled for new clients.`);
      await load();
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-[26px] sm:text-[28px] font-semibold tracking-tight text-slate-900 flex items-center gap-2"><Cloud className="w-6 h-6 text-primary-600" />Atlas organizations</h1>
          <p className="text-xs text-slate-500 mt-1">
            Provisioning mode: <strong>{data?.provisioningMode ?? '…'}</strong>
            {data && <> · {data.capacity.remainingSlots} project slot(s) left in the configured organization · {data.capacity.waitingJobs} client(s) waiting</>}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            New client databases are created only in the organization marked <strong>Used for provisioning</strong> (the backend’s ATLAS_ORG_ID). Organizations marked <strong>Not used</strong> are listed for reference; to use one, change ATLAS_ORG_ID in the backend’s .env and restart it.
          </p>
        </div>
        <Button size="sm" onClick={() => { setFormError(null); setForm(emptyForm); setOpen(true); }}><Plus className="w-4 h-4 mr-1.5" />Register organization</Button>
      </div>

      {data?.warnings.map((w) => (
        <div key={w} className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-center gap-2"><AlertTriangle className="w-4 h-4 shrink-0" />{w}</div>
      ))}
      {error && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">{error}</div>}

      <Card>
        <CardContent className="p-0 overflow-x-auto rounded-card">
          <table className="ins-table w-full text-left text-[13px] [&_th]:py-3 [&_th]:pr-4 [&_td]:py-3 [&_td]:pr-4">
            <thead className="bg-slate-100/70 text-slate-500 font-semibold text-[13px] border-b border-slate-900/[0.06]">
              <tr><th className="px-5 py-2.5">Organization</th><th>Status</th><th>Projects</th><th>Service account</th><th>Registered</th><th /></tr>
            </thead>
            <tbody className="divide-y divide-slate-900/[0.06]">
              {!data || data.organizations.length === 0 ? (
                <tr><td colSpan={6} className="px-5 py-8 text-center text-slate-400">{data ? 'No organizations registered for this environment.' : 'Loading...'}</td></tr>
              ) : (
                data.organizations.map((o) => (
                  <tr key={o.id}>
                    <td className="px-5 py-2.5">
                      <p className="font-medium text-slate-900">{o.name} {o.usedForProvisioning ? <Badge variant="success">Used for provisioning</Badge> : <Badge>Not used</Badge>}</p>
                      <p className="text-slate-500">{o.atlasOrgId} · {o.environment}</p>
                    </td>
                    <td><Badge variant={o.status === 'ACTIVE' ? 'success' : o.status === 'FULL' ? 'warning' : 'neutral'}>{o.status}</Badge></td>
                    <td>{o.projectCount} / {o.projectSoftLimit} <span className="text-slate-400">({o.remainingSlots} left)</span></td>
                    <td>{o.serviceAccountClientId ?? '—'} {o.hasServiceAccountSecret ? <Badge variant="success">secret stored</Badge> : <Badge variant="danger">no secret</Badge>}</td>
                    <td>{formatDate(o.createdAt)}</td>
                    <td className="px-5 text-right space-x-2 whitespace-nowrap">
                      <button className="text-primary-600 hover:underline" onClick={() => changeLimit(o)}>Soft limit</button>
                      {o.status === 'DISABLED' ? (
                        <button className="text-primary-600 hover:underline" onClick={() => update(o, { status: 'ACTIVE' })}>Enable</button>
                      ) : (
                        <button className="text-rose-600 hover:underline" onClick={() => disable(o)}>Disable</button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Modal isOpen={open} onClose={closeForm} title="Register Atlas organization" description="For reference only: provisioning always uses the backend's ATLAS_ORG_ID (registered automatically from its environment). Its service account needs Organization Project Creator only.">
        <form className="space-y-4" onSubmit={register} autoComplete="off">
          {formError && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">{formError}</div>}
          <Input label="Name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Insuraa dev tenants 1" />
          <Input label="Atlas organization ID" required value={form.atlasOrgId} onChange={(e) => setForm({ ...form, atlasOrgId: e.target.value })} placeholder="24 hexadecimal characters" />
          <Input label="Service account client ID" required value={form.serviceAccountClientId} onChange={(e) => setForm({ ...form, serviceAccountClientId: e.target.value })} placeholder="mdb_sa_id_..." />
          <Input label="Service account secret" type="password" required autoComplete="new-password" value={form.serviceAccountSecret} onChange={(e) => setForm({ ...form, serviceAccountSecret: e.target.value })} placeholder="Stored encrypted; never shown again" />
          <Input label="Project soft limit" type="number" min={1} max={250} required value={form.projectSoftLimit} onChange={(e) => setForm({ ...form, projectSoftLimit: e.target.value })} />
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-900/[0.06]">
            <Button type="button" variant="outline" onClick={closeForm}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Register</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={!!limitFor} onClose={() => setLimitFor(null)} busy={limitSaving} size="sm" title="Project soft limit" description={limitFor ? `How many client projects ${limitFor.name} may hold before new clients go elsewhere.` : undefined}
        footer={<><Button variant="outline" onClick={() => setLimitFor(null)} disabled={limitSaving}>Cancel</Button><Button type="submit" form="atlas-limit" isLoading={limitSaving} disabled={!!limitProblem}>Save</Button></>}>
        <form id="atlas-limit" onSubmit={saveLimit} noValidate>
          <Input label="Soft limit" type="number" inputMode="numeric" min={1} max={250} step={1} required autoFocus value={limitValue} onChange={(e) => setLimitValue(e.target.value)} error={limitValue.trim() ? limitProblem ?? undefined : undefined} helperText="A whole number from 1 to 250." />
        </form>
      </Modal>
    </div>
  );
}
