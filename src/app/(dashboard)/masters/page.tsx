/**
 * Platform masters (/v1/platform/masters), shared by every client company:
 *
 * Insurers   legal insurers with display name, legal name, category, group (brand) and aliases
 *            (other printed names). Filter by group / status, search. A name or alias can belong to
 *            only ONE legal insurer (the backend refuses a clash and names the other insurer).
 * Groups     brands such as HDFC (HDFC Life and HDFC ERGO stay separate legal insurers).
 * Types      insurance types with the policy form they use, the category that identifies types on
 *            the Other form (e.g. Personal Accident), aliases and sub-types (codes are what policies
 *            store; a code in use can only be deactivated).
 * Nothing is deleted: deactivate instead. Built-in records (source: system) can be edited too.
 * How the masters connect to the client panel is explained behind the (i) button by the title.
 */
'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Building2, Info, Layers, Plus, Tags, X } from 'lucide-react';
import api, { getErrorMessage } from '@/lib/api';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { cn } from '@/lib/utils';
import { Dropdown } from '@/components/ui/Dropdown';
import { Pagination, usePagedRows } from '@/components/ui/Pagination';
import { SearchInput } from '@/components/ui/SearchInput';
import { RequiredMark } from '@/components/ui/FieldLabel';

interface Group { _id: string; code: string; name: string; active: boolean; source: string; insurerCount: number }
interface Insurer { id: string; code: string; displayName: string; legalName: string; category: string; group: { id: string; name: string } | null; aliases: string[]; active: boolean; source: string }
interface SubType { code: string; name: string; aliases: string[]; active: boolean }
interface IType { _id: string; code: string; name: string; description: string | null; formType: string; category: string | null; subTypeField: string | null; aliases: string[]; active: boolean; sortOrder: number; subTypes: SubType[]; source: string }

const control = 'h-10 rounded-xl border border-slate-900/[0.12] bg-white px-3 text-[13.5px] text-slate-800';
const CATEGORIES = ['Life', 'General', 'Health', 'Reinsurance'];
const FORMS = ['Health', 'Life', 'Motor', 'Home', 'Travel', 'Commercial', 'Other'];
const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);
/**
 * Code suggested from a name (codes are permanent IDs: letters, digits, _ or -, 2–40 characters).
 * 'upper' for insurers and groups ("HDFC Life" -> HDFC_LIFE); 'pascal' for insurance types, like
 * the built-in ones ("Personal Accident Insurance" -> PersonalAccident).
 */
const suggestCode = (name: string, style: 'upper' | 'pascal') => {
  const words = name.replace(/&/g, ' and ').split(/[^A-Za-z0-9]+/).filter(Boolean);
  const code =
    style === 'upper'
      ? words.join('_').toUpperCase()
      : words
          .filter((w, i) => !(i === words.length - 1 && words.length > 1 && /^insurance$/i.test(w)))
          .map((w) => w[0].toUpperCase() + w.slice(1))
          .join('');
  return code.slice(0, 40);
};
const CODE_HELP = "Permanent ID, filled in from the name. It can't be changed after saving.";

/** Forms with no place to store a sub-type (mirrors the backend's subTypeFieldFor). */
const FORMS_WITHOUT_SUBTYPES = ['Home', 'Travel', 'Commercial'];
/** Whether a type on this form (and category) can have sub-types. */
const supportsSubTypes = (formType: string, category: string) => !FORMS_WITHOUT_SUBTYPES.includes(formType) && !(formType === 'Other' && category.trim());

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
        <h1 className="text-[26px] font-semibold tracking-tight text-slate-900 flex items-center gap-2">Insurance masters <HowItConnects /></h1>
        <p className="text-[13px] text-slate-500 mt-1">The official list shared by every client. Only Super Admins edit it.</p>
      </div>
      <div role="tablist" className="inline-flex rounded-xl bg-slate-100 p-1">
        {([['insurers', 'Insurers', Building2], ['groups', 'Groups', Layers], ['types', 'Insurance types', Tags]] as const).map(([k, label, Icon]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cn('inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-[13px] font-semibold', tab === k ? 'bg-white shadow-card text-slate-900' : 'text-slate-600')}><Icon className="w-4 h-4" />{label}</button>
        ))}
      </div>
      <p className={cn('text-[13px] text-slate-500 -mt-3', tab === 'insurers' && 'hidden')}>
        {tab === 'groups' && 'Brand families used to group legal insurers, e.g. HDFC. Policies never point to a group directly.'}
        {tab === 'types' && 'The kinds of insurance clients can choose in the policy form, with their sub-types (e.g. Health → Family Floater).'}
      </p>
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
  const shown = useMemo(() => {
    const s = search.trim().toLowerCase();
    return insurers.filter((i) => (!group || (group === 'none' ? !i.group : i.group?.id === group)) && (!status || String(i.active) === status) && (!s || [i.displayName, i.legalName, i.code, ...i.aliases].some((v) => v.toLowerCase().includes(s))));
  }, [insurers, search, group, status]);
  const { pageRows, pager } = usePagedRows(shown, 25, `${search}|${group}|${status}`);
  return (
    <div className="space-y-4">
      <Card className="p-4 flex flex-col lg:flex-row gap-3">
        <div className="relative flex-1">
          <SearchInput aria-label="Search insurers" value={search} onChange={setSearch} placeholder="Name, legal name, code or alias" />
        </div>
        <Dropdown aria-label="Group" value={group} onChange={(e) => setGroup(e.target.value)} className={control}><option value="">All groups</option><option value="none">No group</option>{groups.map((g) => <option key={g._id} value={g._id}>{g.name}</option>)}</Dropdown>
        <Dropdown aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} className={control}><option value="">Active and inactive</option><option value="true">Active</option><option value="false">Inactive</option></Dropdown>
        <Button onClick={() => setEditing('new')}><Plus className="w-4 h-4 mr-1.5" />Add insurer</Button>
      </Card>
      <Card className="p-0 overflow-x-auto">
        <table className="ins-table w-full text-left text-[13px] whitespace-nowrap">
          <thead className="bg-slate-100/70 text-slate-500 font-semibold border-b border-slate-900/[0.06]">
            <tr><th className="py-3 px-4">Insurer</th><th className="py-3 px-4">Legal name</th><th className="py-3 px-4">Group</th><th className="py-3 px-4">Licence type</th><th className="py-3 px-4">Aliases</th><th className="py-3 px-4">Status</th><th className="py-3 px-4" /></tr>
          </thead>
          <tbody className="divide-y divide-slate-900/[0.06]">
            {pageRows.map((i) => (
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
      <Pagination {...pager} pageSizeOptions={[25, 50, 100]} itemLabel={shown.length === 1 ? 'insurer' : 'insurers'} />
      <InsurerModal insurer={editing} groups={groups} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />
    </div>
  );
}

function InsurerModal({ insurer, groups, onClose, onSaved }: { insurer: Insurer | 'new' | null; groups: Group[]; onClose: () => void; onSaved: () => void }) {
  const isNew = insurer === 'new';
  const [v, setV] = useState({ code: '', displayName: '', legalName: '', category: 'General', groupId: '', aliases: '', active: true });
  const [codeTouched, setCodeTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    const i = insurer && insurer !== 'new' ? insurer : null;
    setCodeTouched(false);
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
        <Input label="Display name" required value={v.displayName} onChange={(e) => setV({ ...v, displayName: e.target.value, code: isNew && !codeTouched ? suggestCode(e.target.value, 'upper') : v.code })} placeholder="HDFC Life" helperText="Short name shown in lists." />
        {isNew && <Input label="Code" required value={v.code} onChange={(e) => { setCodeTouched(true); setV({ ...v, code: e.target.value }); }} placeholder="e.g. HDFC_LIFE" helperText={CODE_HELP} />}
        <Input label="Legal name" required value={v.legalName} onChange={(e) => setV({ ...v, legalName: e.target.value })} placeholder="HDFC Life Insurance Company Limited" helperText="Full registered name, as printed on policies." />
        <div className="grid grid-cols-2 gap-3">
          <label className="text-[13px] font-semibold text-slate-600">Licence type<RequiredMark /><Dropdown value={v.category} onChange={(e) => setV({ ...v, category: e.target.value })} className={`${control} mt-1.5 w-full`}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</Dropdown><span className="mt-1 block text-[12px] font-normal text-slate-500">The kind of insurer it is registered as.</span></label>
          <label className="text-[13px] font-semibold text-slate-600">Brand group<Dropdown value={v.groupId} onChange={(e) => setV({ ...v, groupId: e.target.value })} className={`${control} mt-1.5 w-full`}><option value="">No group</option>{groups.map((g) => <option key={g._id} value={g._id}>{g.name}</option>)}</Dropdown><span className="mt-1 block text-[12px] font-normal text-slate-500">Optional, e.g. HDFC for HDFC Life and HDFC ERGO.</span></label>
        </div>
        <label className="block text-[13px] font-semibold text-slate-600">Other printed names (one per line)<textarea rows={4} value={v.aliases} onChange={(e) => setV({ ...v, aliases: e.target.value })} className="mt-1.5 w-full rounded-xl border border-slate-900/[0.12] px-3 py-2 text-[13.5px] font-normal" /><span className="mt-1 block text-[12px] font-normal text-slate-500">Old or alternate names seen on policy PDFs, e.g. HDFC Standard Life. Used to recognise this insurer.</span></label>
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
  const [codeTouched, setCodeTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api.post('/v1/platform/masters/groups', { code: code.trim(), name: name.trim() });
      setCode('');
      setName('');
      setCodeTouched(false);
      reload();
    } catch (err) {
      setError(getErrorMessage(err, 'Could not add the group.'));
    }
  };
  const toggle = async (g: Group) => {
    await api.patch(`/v1/platform/masters/groups/${g._id}`, { active: !g.active });
    reload();
  };
  const { pageRows: groupRows, pager: groupPager } = usePagedRows(groups, 25);
  return (
    <div className="space-y-4">
      <Card className="p-4">
        <form onSubmit={add} className="flex flex-col sm:flex-row sm:items-start gap-2">
          <div className="flex-1"><Input aria-label="Group name" required value={name} onChange={(e) => { setName(e.target.value); if (!codeTouched) setCode(suggestCode(e.target.value, 'upper')); }} placeholder="Brand name, e.g. Aditya Birla" /></div>
          <div className="sm:w-56"><Input aria-label="Group code" required value={code} onChange={(e) => { setCodeTouched(true); setCode(e.target.value); }} placeholder="Code, e.g. ADITYA_BIRLA" title={CODE_HELP} /></div>
          <Button type="submit"><Plus className="w-4 h-4 mr-1.5" />Add group</Button>
        </form>
        <p className="mt-2 text-[12px] text-slate-500">{CODE_HELP}</p>
        {error && <p role="alert" className="mt-2 text-[13px] text-rose-700">{error}</p>}
      </Card>
      <Card className="p-0 overflow-x-auto">
        <table className="ins-table w-full text-left text-[13px]">
          <thead className="bg-slate-100/70 text-slate-500 font-semibold border-b border-slate-900/[0.06]"><tr><th className="py-3 px-4">Group</th><th className="py-3 px-4">Code</th><th className="py-3 px-4 text-right">Legal insurers</th><th className="py-3 px-4">Status</th><th className="py-3 px-4" /></tr></thead>
          <tbody className="divide-y divide-slate-900/[0.06]">
            {groupRows.map((g) => (
              <tr key={g._id}><td className="py-3 px-4 font-semibold">{g.name}</td><td className="py-3 px-4 font-mono">{g.code}</td><td className="py-3 px-4 text-right">{g.insurerCount}</td><td className="py-3 px-4"><Badge variant={g.active ? 'success' : 'neutral'}>{g.active ? 'Active' : 'Inactive'}</Badge></td><td className="py-3 px-4"><Button size="sm" variant="outline" onClick={() => toggle(g)}>{g.active ? 'Deactivate' : 'Activate'}</Button></td></tr>
            ))}
          </tbody>
        </table>
      </Card>
      <Pagination {...groupPager} pageSizeOptions={[25, 50, 100]} itemLabel={groups.length === 1 ? 'group' : 'groups'} />
    </div>
  );
}

function TypesTab({ types, reload }: { types: IType[]; reload: () => void }) {
  const [editing, setEditing] = useState<IType | 'new' | null>(null);
  const { pageRows: typeRows, pager: typePager } = usePagedRows(types, 25);
  return (
    <div className="space-y-4">
      <div className="flex justify-end"><Button onClick={() => setEditing('new')}><Plus className="w-4 h-4 mr-1.5" />Add insurance type</Button></div>
      <Card className="p-0 overflow-x-auto">
        <table className="ins-table w-full text-left text-[13px]">
          <thead className="bg-slate-100/70 text-slate-500 font-semibold border-b border-slate-900/[0.06]"><tr><th className="py-3 px-4">Type</th><th className="py-3 px-4">Form</th><th className="py-3 px-4">Sub-types</th><th className="py-3 px-4">Aliases</th><th className="py-3 px-4">Status</th><th className="py-3 px-4" /></tr></thead>
          <tbody className="divide-y divide-slate-900/[0.06]">
            {typeRows.map((t) => (
              <tr key={t._id} className={cn(!t.active && 'opacity-60')}>
                <td className="py-3 px-4"><span className="font-semibold text-slate-900">{t.name}</span><span className="block font-mono text-[12px] text-slate-500">{t.code}</span></td>
                <td className="py-3 px-4">{t.formType}{t.category ? ` · identified as “${t.category}”` : ''}</td>
                <td className="py-3 px-4">{t.subTypes.map((s) => <span key={s.code} className={cn('mr-1.5 inline-block', !s.active && 'line-through text-slate-400')}>{s.name}</span>) }{!t.subTypes.length && '—'}</td>
                <td className="py-3 px-4">{t.aliases.join(', ') || '—'}</td>
                <td className="py-3 px-4"><Badge variant={t.active ? 'success' : 'neutral'}>{t.active ? 'Active' : 'Inactive'}</Badge></td>
                <td className="py-3 px-4"><Button size="sm" variant="outline" onClick={() => setEditing(t)}>Edit</Button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <Pagination {...typePager} pageSizeOptions={[25, 50, 100]} itemLabel={types.length === 1 ? 'insurance type' : 'insurance types'} />
      <TypeModal type={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />
    </div>
  );
}

function TypeModal({ type, onClose, onSaved }: { type: IType | 'new' | null; onClose: () => void; onSaved: () => void }) {
  const isNew = type === 'new';
  const [v, setV] = useState({ code: '', name: '', description: '', formType: 'Other', category: '', aliases: '', active: true, sortOrder: '100' });
  const [subs, setSubs] = useState<SubType[]>([]);
  const [codeTouched, setCodeTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    const t = type && type !== 'new' ? type : null;
    setCodeTouched(false);
    setV({ code: t?.code ?? '', name: t?.name ?? '', description: t?.description ?? '', formType: t?.formType ?? 'Other', category: t?.category ?? '', aliases: (t?.aliases ?? []).join('\n'), active: t?.active ?? true, sortOrder: String(t?.sortOrder ?? 100) });
    setSubs(t?.subTypes ?? []);
    setError(null);
  }, [type]);
  const existing = new Set(type && type !== 'new' ? type.subTypes.map((s) => s.code) : []);
  const isOtherForm = v.formType === 'Other';
  // The built-in catch-all "Other" type has no category (its sub-types are the categories).
  const isCatchAll = !isNew && isOtherForm && !(type as IType | null)?.category;
  const canHaveSubTypes = supportsSubTypes(v.formType, v.category);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    // The sub-type field is derived by the backend from the policy form; category only applies to the Other form.
    const body = {
      name: v.name.trim(),
      description: v.description.trim() || null,
      ...(v.formType === 'Other' ? { category: v.category.trim() || null } : {}),
      aliases: lines(v.aliases),
      active: v.active,
      sortOrder: Number(v.sortOrder) || 100,
      subTypes: (canHaveSubTypes ? subs : subs.filter((s) => existing.has(s.code))).filter((s) => s.code.trim() && s.name.trim()).map((s) => ({ ...s, code: s.code.trim(), name: s.name.trim() })),
    };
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
  return (
    <Modal isOpen={!!type} onClose={onClose} title={isNew ? 'Add insurance type' : `Edit ${(type as IType | null)?.name ?? ''}`} maxWidth="xl">
      <form onSubmit={save} className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Input label="Name" required value={v.name} onChange={(e) => setV({ ...v, name: e.target.value, code: isNew && !codeTouched ? suggestCode(e.target.value, 'pascal') : v.code })} placeholder="Cyber Insurance" helperText="Shown to clients in the policy form." />
          {isNew && <Input label="Code" required value={v.code} onChange={(e) => { setCodeTouched(true); setV({ ...v, code: e.target.value }); }} placeholder="e.g. Cyber" helperText={CODE_HELP} />}
          {isNew && <label className="text-[13px] font-semibold text-slate-600">Policy form<RequiredMark /><Dropdown value={v.formType} onChange={(e) => setV({ ...v, formType: e.target.value })} className={`${control} mt-1.5 w-full`}>{FORMS.map((f) => <option key={f}>{f}</option>)}</Dropdown><span className="mt-1 block text-[12px] font-normal text-slate-500">Which policy screen it opens. No special screen? Choose Other.</span></label>}
          {isOtherForm && !isCatchAll && (
            <Input label="Identified as" required value={v.category} onChange={(e) => setV({ ...v, category: e.target.value })} placeholder="e.g. Cyber" helperText="Types on the Other form share one screen; this tells their policies apart." />
          )}
          <Input label="Order" type="number" value={v.sortOrder} onChange={(e) => setV({ ...v, sortOrder: e.target.value })} helperText="Lower numbers show first." />
        </div>
        <Input label="Description" value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} />
        <label className="block text-[13px] font-semibold text-slate-600">Aliases (one per line)<textarea rows={2} value={v.aliases} onChange={(e) => setV({ ...v, aliases: e.target.value })} className="mt-1.5 w-full rounded-xl border border-slate-900/[0.12] px-3 py-2 text-[13.5px] font-normal" /></label>
        <div className="space-y-2">
          <p className="text-[13px] font-semibold text-slate-600">Sub-types</p>
          {!canHaveSubTypes && (
            <p className="text-[12px] text-slate-500">
              {isOtherForm ? 'Types on the Other form are identified as a whole, so they have no sub-types.' : `The ${v.formType} policy screen has no sub-type choice, so this type has no sub-types.`}
            </p>
          )}
          {subs.map((s, i) => !canHaveSubTypes && !existing.has(s.code) ? null : (
            <div key={i} className="flex flex-wrap items-center gap-2">
              <input aria-label="Sub-type code" value={s.code} disabled={existing.has(s.code)} onChange={(e) => setSubs(subs.map((x, n) => (n === i ? { ...x, code: e.target.value } : x)))} placeholder="Code (stored value)" className={`${control} w-44`} />
              <input aria-label="Sub-type name" value={s.name} onChange={(e) => setSubs(subs.map((x, n) => (n === i ? { ...x, name: e.target.value } : x)))} placeholder="Name" className={`${control} flex-1`} />
              <label className="flex items-center gap-1 text-[12.5px]"><input type="checkbox" checked={s.active} onChange={(e) => setSubs(subs.map((x, n) => (n === i ? { ...x, active: e.target.checked } : x)))} />Active</label>
              {!existing.has(s.code) && <Button type="button" size="sm" variant="ghost" onClick={() => setSubs(subs.filter((_, n) => n !== i))}>Remove</Button>}
            </div>
          ))}
          {canHaveSubTypes && (
            <>
              <Button type="button" size="sm" variant="outline" onClick={() => setSubs([...subs, { code: '', name: '', aliases: [], active: true }])}><Plus className="w-3.5 h-3.5 mr-1" />Add sub-type</Button>
              <p className="text-[12px] text-slate-500">A saved sub-type code can't be removed or renamed (policies may store it); deactivate it instead.</p>
            </>
          )}
        </div>
        <label className="flex items-center gap-2 text-[13px] text-slate-700"><input type="checkbox" checked={v.active} onChange={(e) => setV({ ...v, active: e.target.checked })} />Active</label>
        {error && <p role="alert" className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[13px]">{error}</p>}
        <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" isLoading={saving}>Save</Button></div>
      </form>
    </Modal>
  );
}

/** The (i) next to the title: how the masters connect to the client panel. Escape or a click outside closes it. */
function HowItConnects() {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  return (
    <span ref={box} className="relative inline-flex">
      <button type="button" aria-expanded={open} aria-controls="masters-how" aria-label="How this connects to the client panel" title="How this connects to the client panel" onClick={() => setOpen((o) => !o)} className="grid h-7 w-7 place-items-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-primary-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40">
        <Info className="h-[18px] w-[18px]" />
      </button>
      {open && (
        <span id="masters-how" role="dialog" aria-label="How this connects to the client panel" className="absolute left-0 top-9 z-40 block w-[min(26rem,calc(100vw-2rem))] rounded-2xl bg-white p-4 text-left text-[13px] font-normal tracking-normal text-slate-600 shadow-lift ins-fade-in">
          <span className="mb-1.5 flex items-start justify-between gap-2">
            <span className="font-semibold text-slate-900">How this connects to the client panel</span>
            <button type="button" aria-label="Close" onClick={() => setOpen(false)} className="-mr-1 -mt-1 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><X className="h-4 w-4" /></button>
          </span>
          <span className="block">Each client keeps its own list of insurance companies (and their plans). Every entry is matched to one legal insurer here, so “HDFC Life Ins. Co. Ltd.” and “HDFC Life” count as the same insurer.</span>
          <span className="mt-2 block">Insurance types and sub-types defined here are the choices in every client’s policy form, and are used to recognise uploaded policy PDFs. Nothing is ever deleted: deactivate instead.</span>
        </span>
      )}
    </span>
  );
}
