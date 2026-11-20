/**
 * Add follow-up (Follow-ups page): choose the client, when, and what it is about.
 * Saved as a note on the client with its follow-up (POST /crm/clients/:id/notes), so it also shows in
 * the client's activity history. A super admin can choose any client; a staff member only the clients
 * assigned to them (GET /crm/clients is scoped by the backend). The follow-up is assigned like any
 * other: to the client's sales executive (or to the person adding it when nobody is assigned).
 */
'use client';

import React, { useEffect, useState } from 'react';
import api, { getErrorMessage } from '@/lib/api';
import { CrmClient, InteractionType } from '@/types';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Textarea } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { SearchSelect } from '@/components/ui/SearchSelect';
import { DateTimePicker } from '@/components/ui/DatePicker';
import { FieldError, FieldLabel } from '@/components/ui/FieldLabel';
import { fromLocalInput, toLocalInput } from '@/lib/utils';

const KINDS: { value: InteractionType; label: string }[] = [
  { value: 'CALL', label: 'Call' },
  { value: 'WHATSAPP', label: 'WhatsApp' },
  { value: 'EMAIL', label: 'Email' },
  { value: 'MEETING', label: 'Meeting' },
  { value: 'OTHER', label: 'Other' },
];

const tomorrowAt11 = () => {
  const d = new Date(Date.now() + 24 * 3600_000);
  d.setHours(11, 0, 0, 0);
  return toLocalInput(d);
};

export function AddFollowUpModal({ isOpen, onClose, onAdded }: { isOpen: boolean; onClose: () => void; onAdded: (clientName: string) => void }) {
  const [query, setQuery] = useState('');
  const [clients, setClients] = useState<CrmClient[]>([]);
  const [clientId, setClientId] = useState('');
  const [kind, setKind] = useState<InteractionType>('CALL');
  const [dueAt, setDueAt] = useState(tomorrowAt11());
  const [about, setAbout] = useState('');
  const [errors, setErrors] = useState<{ client?: string; dueAt?: string; about?: string }>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    setClientId('');
    setKind('CALL');
    setDueAt(tomorrowAt11());
    setAbout('');
    setErrors({});
    setError(null);
  }, [isOpen]);

  // Clients matching what is typed (the backend limits staff to their own clients).
  useEffect(() => {
    if (!isOpen) return;
    const t = setTimeout(() => {
      api.get('/v1/platform/crm/clients', { params: { limit: 30, ...(query.trim() ? { search: query.trim() } : {}) } }).then(
        (r) => setClients(r.data.data as CrmClient[]),
        () => setClients([])
      );
    }, 250);
    return () => clearTimeout(t);
  }, [isOpen, query]);

  const chosen = clients.find((c) => c.id === clientId);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const found: typeof errors = {};
    if (!clientId) found.client = 'Please select the client.';
    if (!dueAt) found.dueAt = 'Please select the date and time.';
    else if (new Date(fromLocalInput(dueAt)!).getTime() < Date.now() - 60_000) found.dueAt = 'Choose a time in the future.';
    if (about.trim().length < 3) found.about = 'Write what the follow-up is about.';
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    setError(null);
    try {
      await api.post(`/v1/platform/crm/clients/${clientId}/notes`, {
        body: `Follow-up planned: ${about.trim()}`,
        interactionType: kind,
        interactedAt: new Date().toISOString(),
        followUp: { dueAt: fromLocalInput(dueAt)!, reason: about.trim().slice(0, 300) },
      });
      onAdded(chosen?.name ?? 'the client');
    } catch (err) {
      setError(getErrorMessage(err, 'Could not add the follow-up.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} busy={saving} size="lg" title="Add follow-up" description="Plan a call, message or visit with a client. It appears on the board on its day."
      footer={<><Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button><Button type="submit" form="add-follow-up" isLoading={saving}>Add follow-up</Button></>}>
      <form id="add-follow-up" onSubmit={submit} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <FieldLabel htmlFor="afu-client" required>Client</FieldLabel>
          <input aria-label="Search clients" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Type a company or owner name…" className="h-10 w-full rounded-xl border border-slate-900/[0.12] bg-white px-3.5 text-[13.5px] text-slate-900 placeholder:text-slate-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20" />
          <SearchSelect id="afu-client" aria-label="Client" className="w-full" required invalid={!!errors.client} value={clientId} onChange={setClientId} placeholder={clients.length ? 'Select the client' : 'No client matches'} searchable={false}
            options={clients.map((c) => ({ value: c.id, label: c.owner?.name ? `${c.name} — ${c.owner.name}` : c.name }))} />
          <FieldError>{errors.client}</FieldError>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_2fr] gap-3">
          <Select label="How" required value={kind} onChange={(e) => setKind(e.target.value as InteractionType)} options={KINDS} />
          <DateTimePicker label="When" required min={toLocalInput(new Date())} value={dueAt} onChange={setDueAt} error={errors.dueAt} />
        </div>
        <Textarea id="afu-about" label="What it’s about" required rows={3} maxLength={300} value={about} onChange={(e) => setAbout(e.target.value)} error={errors.about} placeholder="e.g. Send the renewal quote; ask about adding 2 users" />
        {error && <p role="alert" className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[13px]">{error}</p>}
      </form>
    </Modal>
  );
}
