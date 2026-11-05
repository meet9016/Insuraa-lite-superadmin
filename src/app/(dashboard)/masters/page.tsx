/**
 * Platform masters (/v1/platform/masters), shared by every client company:
 *
 * Insurers   legal insurers with display name, legal name, category, group (brand) and aliases
 *            (other printed names). Filter by group / status, search. A name or alias can belong to
 *            only ONE legal insurer (the backend refuses a clash and names the other insurer).
 *            "Test a printed name" shows how a name read from a PDF resolves.
 * Groups     brands such as HDFC (HDFC Life and HDFC ERGO stay separate legal insurers).
 * Types      insurance types with the policy form they use, the category that identifies types on
 *            the Other form (e.g. Personal Accident), aliases and sub-types (codes are what policies
 *            store; a code in use can only be deactivated).
 * Nothing is deleted: deactivate instead. Built-in records (source: system) can be edited too.
 */
'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Building2, Layers, Plus, Search, Tags } from 'lucide-react';
import api, { getErrorMessage } from '@/lib/api';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { cn } from '@/lib/utils';
import { Dropdown } from '@/components/ui/Dropdown';

interface Group { _id: string; code: string; name: string; active: boolean; source: string; insurerCount: number }
interface Insurer { id: string; code: string; displayName: string; legalName: string; category: string; group: { id: string; name: string } | null; aliases: string[]; active: boolean; source: string }
interface SubType { code: string; name: string; aliases: string[]; active: boolean }
interface IType { _id: string; code: string; name: string; description: string | null; formType: string; category: string | null; subTypeField: string | null; aliases: string[]; active: boolean; sortOrder: number; subTypes: SubType[]; source: string }

const control = 'h-10 rounded-xl border border-slate-900/[0.12] bg-white px-3 text-[13.5px] text-slate-800';
const CATEGORIES = ['Life', 'General', 'Health', 'Reinsurance'];
const FORMS = ['Health', 'Life', 'Motor', 'Home', 'Travel', 'Commercial', 'Other'];
const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);

export default function MastersPage() {
  const [tab, setTab] = useState<'insurers' | 'groups' | 'types'>('insurers');
  const [groups, setGroups] = useState<Group[]>([]);
  const [insurers, setInsurers] = useState<Insurer[]>([]);
  const [types, setTypes] = useState<IType[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [g, i, t] = await Promise.all([api.get('/v1/platform/masters/groups'), api.get('/v1/platform/masters/insurers'), api.get('/v1/platform/masters/insurance-types')]);
      setGroups(g.data.data);
      setInsurers(i.data.data);
      setTypes(t.data.data);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load the masters.'));
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[26px] font-semibold tracking-tight text-slate-900">Insurance masters</h1>
        <p className="text-[13px] text-slate-500 mt-1">Legal insurers, insurer groups and insurance types used by every client to recognise policy PDFs.</p>
      </div>
      <div role="tablist" className="inline-flex rounded-xl bg-slate-100 p-1">
        {([['insurers', 'Insurers', Building2], ['groups', 'Groups', Layers], ['types', 'Insurance types', Tags]] as const).map(([k, label, Icon]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cn('inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-[13px] font-semibold', tab === k ? 'bg-white shadow-card text-slate-900' : 'text-slate-600')}><Icon className="w-4 h-4" />{label}</button>
        ))}
      </div>
      {error && <p role="alert" className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[13px]">{error}</p>}
      {tab === 'insurers' && <InsurersTab insurers={insurers} groups={groups} reload={load} />}
      {tab === 'groups' && <GroupsTab groups={groups} reload={load} />}
      {tab === 'types' && <TypesTab types={types} reload={load} />}
    </div>
  );
}

function InsurersTab({ insurers, groups, reload }: { insurers: Insurer[]; groups: Group[]; reload: () => void }) {
  const [search, setSearch] = useState('');
  const [group, setGroup] = useState('');
  const [status, setStatus] = useState('');
  const [editing, setEditing] = useState<Insurer | 'new' | null>(null);
  const [test, setTest] = useState('');
  const [result, setResult] = useState<{ insurer: Insurer | null; candidates: (Insurer & { confidence: string; reasons: string[] })[] } | null>(null);
  const shown = useMemo(() => {
    const s = search.trim().toLowerCase();
    return insurers.filter((i) => (!group || (group === 'none' ? !i.group : i.group?.id === group)) && (!status || String(i.active) === status) && (!s || [i.displayName, i.legalName, i.code, ...i.aliases].some((v) => v.toLowerCase().includes(s))));
  }, [insurers, search, group, status]);
  const runTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!test.trim()) return;
    setResult((await api.post('/v1/platform/masters/insurers/match', { name: test.trim() })).data.data);
  };
  return (
    <div className="space-y-4">
      <Card className="p-4 flex flex-col lg:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input aria-label="Search insurers" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name, legal name, code or alias" className={`${control} w-full pl-9`} />
        </div>
        <Dropdown aria-label="Group" value={group} onChange={(e) => setGroup(e.target.value)} className={control}><option value="">All groups</option><option value="none">No group</option>{groups.map((g) => <option key={g._id} value={g._id}>{g.name}</option>)}</Dropdown>
        <Dropdown aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} className={control}><option value="">Active and inactive</option><option value="true">Active</option><option value="false">Inactive</option></Dropdown>
        <Button onClick={() => setEditing('new')}><Plus className="w-4 h-4 mr-1.5" />Add insurer</Button>
      </Card>
      <Card className="p-4 space-y-2">
        <form onSubmit={runTest} className="flex gap-2">
          <input aria-label="Printed insurer name" value={test} onChange={(e) => setTest(e.target.value)} placeholder="Test a printed name, e.g. HDFC Life Insurance Co. Ltd." className={`${control} flex-1`} />
          <Button type="submit" variant="outline">Test</Button>
        </form>
        {result && (
          <div className="text-[13px] text-slate-700">
            {result.insurer ? <p>Resolves to <strong>{result.insurer.legalName}</strong> (High confidence, chosen automatically).</p> : result.candidates.length ? <p>Not chosen automatically. Possible: {result.candidates.map((c) => `${c.legalName} (${c.confidence})`).join('; ')}.</p> : <p>No match: a client would be offered to add it as a new company.</p>}
          </div>
        )}
      </Card>
      <Card className="p-0 overflow-x-auto">
        <table className="w-full text-left text-[13px] whitespace-nowrap">
          <thead className="bg-slate-100/70 text-slate-500 font-semibold border-b border-slate-900/[0.06]">
            <tr><th className="py-3 px-4">Insurer</th><th className="py-3 px-4">Legal name</th><th className="py-3 px-4">Group</th><th className="py-3 px-4">Category</th><th className="py-3 px-4">Aliases</th><th className="py-3 px-4">Status</th><th className="py-3 px-4" /></tr>
          </thead>
          <tbody className="divide-y divide-slate-900/[0.06]">
            {shown.map((i) => (
              <tr key={i.id} className={cn(!i.active && 'opacity-60')}>
                <td className="py-3 px-4"><span className="font-semibold text-slate-900">{i.displayName}</span><span className="block font-mono text-[12px] text-slate-500">{i.code}</span></td>
                <td className="py-3 px-4">{i.legalName}</td>
                <td className="py-3 px-4">{i.group?.name ?? '—'}</td>
                <td className="py-3 px-4">{i.category}</td>
                <td className="py-3 px-4 max-w-[260px] truncate" title={i.aliases.join(', ')}>{i.aliases.join(', ') || '—'}</td>
                <td className="py-3 px-4"><Badge variant={i.active ? 'success' : 'neutral'}>{i.active ? 'Active' : 'Inactive'}</Badge></td>
                <td className="py-3 px-4"><Button size="sm" variant="outline" onClick={() => setEditing(i)}>Edit</Button></td>
              </tr>
            ))}
            {!shown.length && <tr><td colSpan={7} className="py-10 text-center text-slate-500">No insurers match.</td></tr>}
          </tbody>
        </table>
      </Card>
      <InsurerModal insurer={editing} groups={groups} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />
    </div>
  );
}

function InsurerModal({ insurer, groups, onClose, onSaved }: { insurer: Insurer | 'new' | null; groups: Group[]; onClose: () => void; onSaved: () => void }) {
  const isNew = insurer === 'new';
  const [v, setV] = useState({ code: '', displayName: '', legalName: '', category: 'General', groupId: '', aliases: '', active: true });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    const i = insurer && insurer !== 'new' ? insurer : null;
    setV({ code: i?.code ?? '', displayName: i?.displayName ?? '', legalName: i?.legalName ?? '', category: i?.category ?? 'General', groupId: i?.group?.id ?? '', aliases: (i?.aliases ?? []).join('\n'), active: i?.active ?? true });
    setError(null);
  }, [insurer]);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const body = { displayName: v.displayName.trim(), legalName: v.legalName.trim(), category: v.category, groupId: v.groupId || null, aliases: lines(v.aliases), active: v.active };
    try {
      if (isNew) await api.post('/v1/platform/masters/insurers', { code: v.code.trim(), ...body });
      else await api.patch(`/v1/platform/masters/insurers/${(insurer as Insurer).id}`, body);
      onSaved();
    } catch (err) {
      setError(getErrorMessage(err, 'Could not save the insurer.'));
    } finally {
      setSaving(false);
    }
  };
  return (
    <Modal isOpen={!!insurer} onClose={onClose} title={isNew ? 'Add legal insurer' : `Edit ${(insurer as Insurer | null)?.displayName ?? ''}`} maxWidth="xl">
      <form onSubmit={save} className="space-y-3">
        {isNew && <Input label="Code" value={v.code} onChange={(e) => setV({ ...v, code: e.target.value })} placeholder="e.g. HDFC_LIFE" helperText="Letters, digits, _ or -; can't be changed later." />}
        <Input label="Display name" value={v.displayName} onChange={(e) => setV({ ...v, displayName: e.target.value })} placeholder="HDFC Life" />
        <Input label="Legal name" value={v.legalName} onChange={(e) => setV({ ...v, legalName: e.target.value })} placeholder="HDFC Life Insurance Company Limited" />
        <div className="grid grid-cols-2 gap-3">
          <label className="text-[13px] font-semibold text-slate-600">Category<Dropdown value={v.category} onChange={(e) => setV({ ...v, category: e.target.value })} className={`${control} mt-1.5 w-full`}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</Dropdown></label>
          <label className="text-[13px] font-semibold text-slate-600">Group<Dropdown value={v.groupId} onChange={(e) => setV({ ...v, groupId: e.target.value })} className={`${control} mt-1.5 w-full`}><option value="">No group</option>{groups.map((g) => <option key={g._id} value={g._id}>{g.name}</option>)}</Dropdown></label>
        </div>
        <label className="block text-[13px] font-semibold text-slate-600">Other printed names (one per line)<textarea rows={4} value={v.aliases} onChange={(e) => setV({ ...v, aliases: e.target.value })} className="mt-1.5 w-full rounded-xl border border-slate-900/[0.12] px-3 py-2 text-[13.5px] font-normal" /></label>
        <label className="flex items-center gap-2 text-[13px] text-slate-700"><input type="checkbox" checked={v.active} onChange={(e) => setV({ ...v, active: e.target.checked })} />Active (inactive insurers are not matched)</label>
        {error && <p role="alert" className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[13px]">{error}</p>}
        <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" isLoading={saving}>Save</Button></div>
      </form>
    </Modal>
  );
}

function GroupsTab({ groups, reload }: { groups: Group[]; reload: () => void }) {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api.post('/v1/platform/masters/groups', { code: code.trim(), name: name.trim() });
      setCode('');
      setName('');
      reload();
    } catch (err) {
      setError(getErrorMessage(err, 'Could not add the group.'));
    }
  };
  const toggle = async (g: Group) => {
    await api.patch(`/v1/platform/masters/groups/${g._id}`, { active: !g.active });
    reload();
  };
  return (
    <div className="space-y-4">
      <Card className="p-4">
        <form onSubmit={add} className="flex flex-col sm:flex-row gap-2">
          <input aria-label="Group code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Code, e.g. HDFC" className={control} />
          <input aria-label="Group name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Name, e.g. HDFC" className={`${control} flex-1`} />
          <Button type="submit"><Plus className="w-4 h-4 mr-1.5" />Add group</Button>
        </form>
        {error && <p role="alert" className="mt-2 text-[13px] text-rose-700">{error}</p>}
      </Card>
      <Card className="p-0 overflow-x-auto">
        <table className="w-full text-left text-[13px]">
          <thead className="bg-slate-100/70 text-slate-500 font-semibold border-b border-slate-900/[0.06]"><tr><th className="py-3 px-4">Group</th><th className="py-3 px-4">Code</th><th className="py-3 px-4 text-right">Legal insurers</th><th className="py-3 px-4">Status</th><th className="py-3 px-4" /></tr></thead>
          <tbody className="divide-y divide-slate-900/[0.06]">
            {groups.map((g) => (
              <tr key={g._id}><td className="py-3 px-4 font-semibold">{g.name}</td><td className="py-3 px-4 font-mono">{g.code}</td><td className="py-3 px-4 text-right">{g.insurerCount}</td><td className="py-3 px-4"><Badge variant={g.active ? 'success' : 'neutral'}>{g.active ? 'Active' : 'Inactive'}</Badge></td><td className="py-3 px-4"><Button size="sm" variant="outline" onClick={() => toggle(g)}>{g.active ? 'Deactivate' : 'Activate'}</Button></td></tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

function TypesTab({ types, reload }: { types: IType[]; reload: () => void }) {
  const [editing, setEditing] = useState<IType | 'new' | null>(null);
  return (
    <div className="space-y-4">
      <div className="flex justify-end"><Button onClick={() => setEditing('new')}><Plus className="w-4 h-4 mr-1.5" />Add insurance type</Button></div>
      <Card className="p-0 overflow-x-auto">
        <table className="w-full text-left text-[13px]">
          <thead className="bg-slate-100/70 text-slate-500 font-semibold border-b border-slate-900/[0.06]"><tr><th className="py-3 px-4">Type</th><th className="py-3 px-4">Form</th><th className="py-3 px-4">Sub-types</th><th className="py-3 px-4">Aliases</th><th className="py-3 px-4">Status</th><th className="py-3 px-4" /></tr></thead>
          <tbody className="divide-y divide-slate-900/[0.06]">
            {types.map((t) => (
              <tr key={t._id} className={cn(!t.active && 'opacity-60')}>
                <td className="py-3 px-4"><span className="font-semibold text-slate-900">{t.name}</span><span className="block font-mono text-[12px] text-slate-500">{t.code}</span></td>
                <td className="py-3 px-4">{t.formType}{t.category ? ` · category “${t.category}”` : ''}</td>
                <td className="py-3 px-4">{t.subTypes.map((s) => <span key={s.code} className={cn('mr-1.5 inline-block', !s.active && 'line-through text-slate-400')}>{s.name}</span>) }{!t.subTypes.length && '—'}</td>
                <td className="py-3 px-4">{t.aliases.join(', ') || '—'}</td>
                <td className="py-3 px-4"><Badge variant={t.active ? 'success' : 'neutral'}>{t.active ? 'Active' : 'Inactive'}</Badge></td>
                <td className="py-3 px-4"><Button size="sm" variant="outline" onClick={() => setEditing(t)}>Edit</Button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <TypeModal type={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />
    </div>
  );
}

function TypeModal({ type, onClose, onSaved }: { type: IType | 'new' | null; onClose: () => void; onSaved: () => void }) {
  const isNew = type === 'new';
  const [v, setV] = useState({ code: '', name: '', description: '', formType: 'Other', category: '', subTypeField: '', aliases: '', active: true, sortOrder: '100' });
  const [subs, setSubs] = useState<SubType[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    const t = type && type !== 'new' ? type : null;
    setV({ code: t?.code ?? '', name: t?.name ?? '', description: t?.description ?? '', formType: t?.formType ?? 'Other', category: t?.category ?? '', subTypeField: t?.subTypeField ?? '', aliases: (t?.aliases ?? []).join('\n'), active: t?.active ?? true, sortOrder: String(t?.sortOrder ?? 100) });
    setSubs(t?.subTypes ?? []);
    setError(null);
  }, [type]);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const body = { name: v.name.trim(), description: v.description.trim() || null, category: v.category.trim() || null, subTypeField: v.subTypeField.trim() || null, aliases: lines(v.aliases), active: v.active, sortOrder: Number(v.sortOrder) || 100, subTypes: subs.filter((s) => s.code.trim() && s.name.trim()).map((s) => ({ ...s, code: s.code.trim(), name: s.name.trim() })) };
    try {
      if (isNew) await api.post('/v1/platform/masters/insurance-types', { code: v.code.trim(), formType: v.formType, ...body });
      else await api.patch(`/v1/platform/masters/insurance-types/${(type as IType)._id}`, body);
      onSaved();
    } catch (err) {
      setError(getErrorMessage(err, 'Could not save the insurance type.'));
    } finally {
      setSaving(false);
    }
  };
  const existing = new Set(type && type !== 'new' ? type.subTypes.map((s) => s.code) : []);
  return (
    <Modal isOpen={!!type} onClose={onClose} title={isNew ? 'Add insurance type' : `Edit ${(type as IType | null)?.name ?? ''}`} maxWidth="xl">
      <form onSubmit={save} className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          {isNew && <Input label="Code" value={v.code} onChange={(e) => setV({ ...v, code: e.target.value })} placeholder="e.g. Cyber" />}
          <Input label="Name" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} placeholder="Cyber Insurance" />
          {isNew && <label className="text-[13px] font-semibold text-slate-600">Policy form<Dropdown value={v.formType} onChange={(e) => setV({ ...v, formType: e.target.value })} className={`${control} mt-1.5 w-full`}>{FORMS.map((f) => <option key={f}>{f}</option>)}</Dropdown></label>}
          <Input label="Category (Other-form types)" value={v.category} onChange={(e) => setV({ ...v, category: e.target.value })} helperText="How its policies are recognised, e.g. Personal Accident." />
          <Input label="Sub-type field" value={v.subTypeField} onChange={(e) => setV({ ...v, subTypeField: e.target.value })} helperText="Policy detail holding the sub-type, e.g. health_cover_type." />
          <Input label="Order" type="number" value={v.sortOrder} onChange={(e) => setV({ ...v, sortOrder: e.target.value })} />
        </div>
        <Input label="Description" value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} />
        <label className="block text-[13px] font-semibold text-slate-600">Aliases (one per line)<textarea rows={2} value={v.aliases} onChange={(e) => setV({ ...v, aliases: e.target.value })} className="mt-1.5 w-full rounded-xl border border-slate-900/[0.12] px-3 py-2 text-[13.5px] font-normal" /></label>
        <div className="space-y-2">
          <p className="text-[13px] font-semibold text-slate-600">Sub-types</p>
          {subs.map((s, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2">
              <input aria-label="Sub-type code" value={s.code} disabled={existing.has(s.code)} onChange={(e) => setSubs(subs.map((x, n) => (n === i ? { ...x, code: e.target.value } : x)))} placeholder="Code (stored value)" className={`${control} w-44`} />
              <input aria-label="Sub-type name" value={s.name} onChange={(e) => setSubs(subs.map((x, n) => (n === i ? { ...x, name: e.target.value } : x)))} placeholder="Name" className={`${control} flex-1`} />
              <label className="flex items-center gap-1 text-[12.5px]"><input type="checkbox" checked={s.active} onChange={(e) => setSubs(subs.map((x, n) => (n === i ? { ...x, active: e.target.checked } : x)))} />Active</label>
              {!existing.has(s.code) && <Button type="button" size="sm" variant="ghost" onClick={() => setSubs(subs.filter((_, n) => n !== i))}>Remove</Button>}
            </div>
          ))}
          <Button type="button" size="sm" variant="outline" onClick={() => setSubs([...subs, { code: '', name: '', aliases: [], active: true }])}><Plus className="w-3.5 h-3.5 mr-1" />Add sub-type</Button>
          <p className="text-[12px] text-slate-500">A saved sub-type code can't be removed or renamed (policies may store it); deactivate it instead.</p>
        </div>
        <label className="flex items-center gap-2 text-[13px] text-slate-700"><input type="checkbox" checked={v.active} onChange={(e) => setV({ ...v, active: e.target.checked })} />Active</label>
        {error && <p role="alert" className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[13px]">{error}</p>}
        <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" isLoading={saving}>Save</Button></div>
      </form>
    </Modal>
  );
}
