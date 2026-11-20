/**
 * What one can do with a follow-up, as one small dialog:
 * - complete: POST /crm/follow-ups/:id/complete, with an optional "what happened" and next
 *   follow-up (OutcomeFields; nothing written = completed without a note);
 * - reschedule: PATCH /crm/follow-ups/:id with a new date and time;
 * - cancel: POST /crm/follow-ups/:id/cancel (a confirmation);
 * - note: after a card was completed by dragging it, record what happened as a note on the client
 *   (POST /crm/clients/:id/notes), optionally with the next follow-up.
 * onDone reports exactly what changed (FollowUpChange), so lists update without reloading.
 * The backend re-checks that the follow-up is still pending and that the person may see the client.
 */
'use client';

import React, { useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import api, { getErrorMessage } from '@/lib/api';
import { ClientNote, FollowUpItem } from '@/types';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useAuth } from '@/context/AuthContext';
import { Outcome, OutcomeFields, emptyOutcome, outcomePayload } from './OutcomeFields';
import { formatDateTime, fromLocalInput, toLocalInput } from '@/lib/utils';
import { DateTimePicker } from '@/components/ui/DatePicker';

type Note = Pick<ClientNote, 'id' | 'body' | 'followUp'> & Partial<Pick<FollowUpItem, 'client'>> & Partial<ClientNote>;
export type FollowUpAction = { mode: 'complete' | 'reschedule' | 'cancel' | 'note'; note: Note; clientName?: string } | null;

/** What a dialog changed: the updated follow-up, a new one it scheduled, or the one removed. */
export type FollowUpChange =
  | { type: 'completed'; item: FollowUpItem; next: FollowUpItem | null }
  | { type: 'rescheduled'; item: FollowUpItem }
  | { type: 'cancelled'; id: string }
  | { type: 'noted'; next: FollowUpItem | null };

export function FollowUpActionModal({ action, onClose, onDone }: { action: FollowUpAction; onClose: () => void; onDone: (message: string, change?: FollowUpChange) => void }) {
  const { user } = useAuth();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome>(emptyOutcome());
  const [dueAt, setDueAt] = useState('');

  useEffect(() => {
    if (!action) return;
    setError(null);
    setOutcome(emptyOutcome());
    setDueAt(action.note.followUp ? toLocalInput(new Date(Math.max(new Date(action.note.followUp.dueAt).getTime(), Date.now() + 3600_000))) : '');
  }, [action]);

  if (!action) return null;
  const { mode, note } = action;
  const client = note.client ?? { id: note.tenantId ?? '', name: action.clientName ?? '', lastInteractionAt: null };
  const asItem = (n: ClientNote): FollowUpItem => ({ ...(n as FollowUpItem), client: { ...client, lastInteractionAt: n.interactedAt ?? client.lastInteractionAt } });

  const run = async (request: () => Promise<FollowUpChange | undefined>, message: string) => {
    setSaving(true);
    setError(null);
    try {
      onDone(message, await request());
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const context = (
    <div className="rounded-xl bg-slate-50 border border-slate-900/[0.06] p-3 text-[13px] text-slate-700 space-y-0.5">
      {(action.clientName || client.name) && <p className="font-semibold text-slate-900">{action.clientName || client.name}</p>}
      <p className="line-clamp-2">{note.followUp?.reason || note.body}</p>
      {note.followUp && mode !== 'note' && <p className="text-[12px] text-slate-500">Due {formatDateTime(note.followUp.dueAt)}</p>}
    </div>
  );
  const errorBox = error && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs" role="alert">{error}</div>;
  const footer = (submit: React.ReactNode, back = 'Back') => (
    <div className="flex justify-end gap-2 pt-3 border-t border-slate-900/[0.06]">
      <Button type="button" variant="outline" onClick={onClose}>{back}</Button>
      {submit}
    </div>
  );

  if (mode === 'complete' || mode === 'note') {
    const complete = mode === 'complete';
    return (
      <Modal isOpen onClose={onClose} title={complete ? 'Complete follow-up' : 'What happened?'} description={complete ? 'Optional: note what happened and plan the next one.' : 'Add a note about this follow-up, and the next one if needed.'}>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const body = outcomePayload(outcome);
            if (!complete && !body) return onClose();
            run(async () => {
              if (complete) {
                const res = await api.post(`/v1/platform/crm/follow-ups/${note.id}/complete`, body ? { outcome: body } : {});
                const out = res.data.data.outcome as ClientNote | null;
                const done = asItem({ ...(note as ClientNote), followUp: { ...note.followUp!, status: 'COMPLETED', overdue: false, closedAt: new Date().toISOString(), closedBy: user ? { id: user._id, name: user.name } : null } });
                return { type: 'completed', item: done, next: out?.followUp ? asItem(out) : null };
              }
              const res = await api.post(`/v1/platform/crm/clients/${client.id}/notes`, body);
              const created = res.data.data as ClientNote;
              return { type: 'noted', next: created.followUp ? asItem(created) : null };
            }, complete ? 'Follow-up completed.' : 'Note added.');
          }}
        >
          {errorBox}
          {context}
          <OutcomeFields value={outcome} onChange={setOutcome} autoFocus />
          {footer(
            <Button type="submit" isLoading={saving}>
              {complete ? <><CheckCircle2 className="w-4 h-4 mr-1.5" /> Complete</> : 'Save note'}
            </Button>,
            complete ? 'Back' : 'Skip'
          )}
        </form>
      </Modal>
    );
  }

  if (mode === 'reschedule') {
    return (
      <Modal isOpen onClose={onClose} title="Reschedule follow-up">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              const res = await api.patch(`/v1/platform/crm/follow-ups/${note.id}`, { dueAt: fromLocalInput(dueAt) });
              return { type: 'rescheduled', item: asItem(res.data.data) };
            }, 'Follow-up rescheduled.');
          }}
        >
          {errorBox}
          {context}
          <DateTimePicker label="New date and time" required min={toLocalInput(new Date())} value={dueAt} onChange={setDueAt} />
          {footer(<Button type="submit" isLoading={saving}>Reschedule</Button>)}
        </form>
      </Modal>
    );
  }

  return (
    <Modal isOpen onClose={onClose} title="Cancel this follow-up?" description="It leaves your list. The note stays in the client's history.">
      <div className="space-y-4">
        {errorBox}
        {context}
        {footer(
          <Button
            variant="danger"
            isLoading={saving}
            onClick={() =>
              run(async () => {
                await api.post(`/v1/platform/crm/follow-ups/${note.id}/cancel`, {});
                return { type: 'cancelled', id: note.id };
              }, 'Follow-up cancelled.')
            }
          >
            Cancel follow-up
          </Button>,
          'Keep it'
        )}
      </div>
    </Modal>
  );
}
