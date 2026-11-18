/**
 * "Activity & Notes" for one client: the timeline of recorded interactions, newest first
 * (GET /v1/platform/crm/clients/:id/notes, 20 at a time with "Show older"), and "Add note"
 * (POST, optionally scheduling a follow-up). Each note shows its type, who wrote it and when; a
 * note's follow-up shows its status and, while pending, Complete / Reschedule / Cancel.
 * Notes are history: they cannot be edited or deleted. Used by the Super Admin client page and
 * the staff client page; the backend decides who may see the client.
 */
'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CalendarClock, Mail, MessageCircle, MessageSquarePlus, Phone, RefreshCw, StickyNote, Users } from 'lucide-react';
import api, { getErrorMessage } from '@/lib/api';
import { ClientNote, InteractionType } from '@/types';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { NoteForm, NoteDraft, emptyDraft, notePayload } from './NoteForm';
import { FollowUpAction, FollowUpActionModal } from './FollowUpActionModal';
import { INTERACTION_LABELS, cn, formatDateTime, timeAgo } from '@/lib/utils';

const ICONS: Record<InteractionType, typeof Phone> = { CALL: Phone, WHATSAPP: MessageCircle, EMAIL: Mail, MEETING: Users, OTHER: StickyNote };
const TONES: Record<InteractionType, string> = {
  CALL: 'bg-sky-50 text-sky-700',
  WHATSAPP: 'bg-emerald-50 text-emerald-700',
  EMAIL: 'bg-amber-50 text-amber-800',
  MEETING: 'bg-primary-50 text-primary-700',
  OTHER: 'bg-slate-100 text-slate-600',
};

export function FollowUpBadge({ followUp }: { followUp: NonNullable<ClientNote['followUp']> }) {
  if (followUp.status === 'COMPLETED') return <Badge variant="success">Completed</Badge>;
  if (followUp.status === 'CANCELLED') return <Badge variant="neutral">Cancelled</Badge>;
  return followUp.overdue ? <Badge variant="danger">Overdue</Badge> : <Badge variant="info">Pending</Badge>;
}

export function ActivityNotes({ clientId, clientName, onChanged }: { clientId: string; clientName?: string; onChanged?: () => void }) {
  const [notes, setNotes] = useState<ClientNote[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState<NoteDraft>(emptyDraft());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [action, setAction] = useState<FollowUpAction>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(
    async (p = 1) => {
      setLoading(true);
      setLoadError(null);
      try {
        const res = await api.get(`/v1/platform/crm/clients/${clientId}/notes`, { params: { page: p, limit: 20 } });
        setNotes((prev) => (p === 1 ? res.data.data : [...prev, ...res.data.data]));
        setPage(p);
        setTotalPages(res.data.meta?.totalPages || 1);
        setTotal(res.data.meta?.total ?? 0);
      } catch (err) {
        setLoadError(getErrorMessage(err, 'Could not load the notes.'));
      } finally {
        setLoading(false);
      }
    },
    [clientId]
  );

  useEffect(() => {
    load(1);
  }, [load]);

  const changed = (message: string) => {
    setNotice(message);
    setAction(null);
    load(1);
    onChanged?.();
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await api.post(`/v1/platform/crm/clients/${clientId}/notes`, notePayload(draft));
      setAdding(false);
      changed('Note added.');
    } catch (err) {
      setError(getErrorMessage(err, 'Could not save the note.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <span className="flex items-center gap-2">
          Activity &amp; Notes {total > 0 && <span className="ins-pill bg-slate-100 text-slate-600">{total}</span>}
        </span>
        <Button size="sm" onClick={() => { setDraft(emptyDraft()); setError(null); setAdding(true); }}>
          <MessageSquarePlus className="w-4 h-4 mr-1.5" /> Add note
        </Button>
      </CardHeader>
      <CardContent className="pt-4">
        {notice && <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs" role="status">{notice}</div>}
        {loadError ? (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center justify-between gap-3">
            <span>{loadError}</span>
            <Button size="sm" variant="outline" onClick={() => load(1)}>Retry</Button>
          </div>
        ) : loading && notes.length === 0 ? (
          <p className="py-10 text-center text-xs text-slate-400">
            <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-primary-600" /> Loading notes…
          </p>
        ) : notes.length === 0 ? (
          <div className="py-10 text-center">
            <StickyNote className="w-8 h-8 mx-auto text-slate-300" />
            <p className="mt-2 text-[13.5px] font-semibold text-slate-700">No interactions recorded yet</p>
            <p className="text-xs text-slate-500 mt-1">Record calls, WhatsApp chats, emails and meetings to build this client&apos;s history.</p>
          </div>
        ) : (
          <ol className="relative space-y-5 before:absolute before:left-[17px] before:top-2 before:bottom-2 before:w-px before:bg-slate-900/[0.08]">
            {notes.map((n) => {
              const Icon = ICONS[n.interactionType] ?? StickyNote;
              return (
                <li key={n.id} className="relative flex gap-3.5">
                  <span className={cn('relative z-[1] w-9 h-9 shrink-0 rounded-full flex items-center justify-center ring-4 ring-white', TONES[n.interactionType])}>
                    <Icon className="w-4 h-4" />
                  </span>
                  <div className="min-w-0 flex-1 pb-1">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-[13px]">
                      <span className="font-semibold text-slate-900">{INTERACTION_LABELS[n.interactionType]}</span>
                      <span className="text-slate-500">by {n.author.name}</span>
                      <span className="text-slate-400" title={formatDateTime(n.interactedAt)}>· {timeAgo(n.interactedAt)}</span>
                      {n.completesFollowUpOf && <span className="ins-pill bg-emerald-50 text-emerald-700 text-[11.5px]">follow-up outcome</span>}
                    </div>
                    <p className="mt-1 text-[13.5px] text-slate-700 whitespace-pre-line break-words">{n.body}</p>
                    <p className="mt-0.5 text-[12px] text-slate-400">{formatDateTime(n.interactedAt)}</p>
                    {n.followUp && (
                      <div className={cn('mt-2.5 rounded-xl border p-3 text-[13px]', n.followUp.status === 'PENDING' && n.followUp.overdue ? 'border-rose-200 bg-rose-50/50' : 'border-slate-900/[0.08] bg-slate-50/60')}>
                        <div className="flex flex-wrap items-center gap-2">
                          <CalendarClock className="w-4 h-4 text-slate-500" />
                          <span className="font-semibold text-slate-800">Follow-up {formatDateTime(n.followUp.dueAt)}</span>
                          <span className="text-slate-500">({timeAgo(n.followUp.dueAt)})</span>
                          <FollowUpBadge followUp={n.followUp} />
                        </div>
                        {n.followUp.reason && <p className="mt-1 text-slate-600">{n.followUp.reason}</p>}
                        <p className="mt-1 text-[12px] text-slate-500">
                          {n.followUp.assignee ? `Responsible: ${n.followUp.assignee.name}` : 'No staff member assigned'}
                          {n.followUp.closedBy && n.followUp.closedAt && ` · ${n.followUp.status === 'COMPLETED' ? 'completed' : 'cancelled'} by ${n.followUp.closedBy.name}, ${formatDateTime(n.followUp.closedAt)}`}
                        </p>
                        {n.followUp.status === 'PENDING' && (
                          <div className="mt-2.5 flex flex-wrap gap-2">
                            <Button size="sm" onClick={() => { setNotice(null); setAction({ mode: 'complete', note: n, clientName }); }}>Complete</Button>
                            <Button size="sm" variant="outline" onClick={() => { setNotice(null); setAction({ mode: 'reschedule', note: n, clientName }); }}>Reschedule</Button>
                            <Button size="sm" variant="ghost" onClick={() => { setNotice(null); setAction({ mode: 'cancel', note: n, clientName }); }}>Cancel</Button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
        {page < totalPages && (
          <div className="pt-5 text-center">
            <Button variant="outline" size="sm" isLoading={loading} onClick={() => load(page + 1)}>Show older notes</Button>
          </div>
        )}
      </CardContent>

      <Modal isOpen={adding} onClose={() => setAdding(false)} title="Add note" description={clientName ? `Record an interaction with ${clientName}.` : 'Record an interaction with this client.'} maxWidth="lg">
        <form onSubmit={submit} className="space-y-4">
          {error && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs" role="alert">{error}</div>}
          <NoteForm draft={draft} onChange={setDraft} autoFocus />
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-900/[0.06]">
            <Button type="button" variant="outline" onClick={() => setAdding(false)}>Cancel</Button>
            <Button type="submit" isLoading={saving} disabled={!draft.body.trim()}>Save note</Button>
          </div>
        </form>
      </Modal>

      <FollowUpActionModal action={action} onClose={() => setAction(null)} onDone={changed} />
    </Card>
  );
}
