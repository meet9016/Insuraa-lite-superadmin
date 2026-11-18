/**
 * The fields of one recorded interaction: type (Call, WhatsApp, Email, Meeting, Other), when it
 * happened (defaults to now, in the viewer's time zone), what was discussed, and an optional
 * follow-up (date + time, reason). Controlled: the parent keeps the NoteDraft and turns it into the
 * API body with notePayload(). Used to add a note and to record a follow-up's outcome.
 */
'use client';

import React from 'react';
import { CalendarClock } from 'lucide-react';
import { INTERACTION_TYPES, InteractionType } from '@/types';
import { Dropdown } from '@/components/ui/Dropdown';
import { Input } from '@/components/ui/Input';
import { INTERACTION_LABELS, fromLocalInput, toLocalInput } from '@/lib/utils';

export interface NoteDraft {
  interactionType: InteractionType;
  interactedAt: string;
  body: string;
  withFollowUp: boolean;
  followUpAt: string;
  followUpReason: string;
}

export const emptyDraft = (): NoteDraft => {
  const tomorrow = new Date(Date.now() + 24 * 3600_000);
  tomorrow.setHours(11, 0, 0, 0);
  return { interactionType: 'CALL', interactedAt: toLocalInput(new Date()), body: '', withFollowUp: false, followUpAt: toLocalInput(tomorrow), followUpReason: '' };
};

/** The request body for POST /crm/clients/:id/notes (and a follow-up's outcome). */
export const notePayload = (d: NoteDraft) => ({
  body: d.body.trim(),
  interactionType: d.interactionType,
  interactedAt: fromLocalInput(d.interactedAt),
  ...(d.withFollowUp && d.followUpAt ? { followUp: { dueAt: fromLocalInput(d.followUpAt)!, ...(d.followUpReason.trim() ? { reason: d.followUpReason.trim() } : {}) } } : {}),
});

const textareaCls =
  'w-full rounded-xl border border-slate-900/[0.12] bg-white px-3.5 py-2.5 text-[13.5px] text-slate-900 placeholder:text-slate-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20 hover:border-slate-900/25';

/** Quick follow-up times: tomorrow / in 2 days / next week, at 11:00. */
const QUICK = [
  { label: 'Tomorrow', days: 1 },
  { label: 'In 2 days', days: 2 },
  { label: 'Next week', days: 7 },
];

export function NoteForm({ draft, onChange, bodyLabel = 'What was discussed', autoFocus }: { draft: NoteDraft; onChange: (d: NoteDraft) => void; bodyLabel?: string; autoFocus?: boolean }) {
  const set = (patch: Partial<NoteDraft>) => onChange({ ...draft, ...patch });
  const quick = (days: number) => {
    const d = new Date(Date.now() + days * 24 * 3600_000);
    d.setHours(11, 0, 0, 0);
    set({ withFollowUp: true, followUpAt: toLocalInput(d) });
  };
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <label className="block text-[13px] font-semibold text-slate-600">Interaction</label>
          <Dropdown aria-label="Interaction type" value={draft.interactionType} onChange={(e) => set({ interactionType: e.target.value as InteractionType })} className="w-full">
            {INTERACTION_TYPES.map((t) => (
              <option key={t} value={t}>{INTERACTION_LABELS[t]}</option>
            ))}
          </Dropdown>
        </div>
        <Input label="When" type="datetime-local" required max={toLocalInput(new Date(Date.now() + 5 * 60_000))} value={draft.interactedAt} onChange={(e) => set({ interactedAt: e.target.value })} />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="note-body" className="block text-[13px] font-semibold text-slate-600">{bodyLabel}</label>
        <textarea
          id="note-body"
          required
          rows={4}
          maxLength={2000}
          autoFocus={autoFocus}
          value={draft.body}
          onChange={(e) => set({ body: e.target.value })}
          placeholder="e.g. Called about renewal. Interested in upgrading to Pro; wants a quote by Friday."
          className={textareaCls}
        />
        <p className="text-[12px] text-slate-400 text-right">{draft.body.length}/2000</p>
      </div>

      <div className="rounded-xl border border-slate-900/[0.08] bg-slate-50/60 p-3.5 space-y-3">
        <label className="flex items-center gap-2 text-[13px] font-semibold text-slate-700 cursor-pointer select-none">
          <input type="checkbox" checked={draft.withFollowUp} onChange={(e) => set({ withFollowUp: e.target.checked })} className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-500" />
          <CalendarClock className="w-4 h-4 text-primary-600" /> Schedule a follow-up
        </label>
        {draft.withFollowUp && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {QUICK.map((q) => (
                <button key={q.label} type="button" onClick={() => quick(q.days)} className="ins-pill bg-white text-slate-700 shadow-ring hover:bg-slate-100 text-[12px] font-semibold px-2.5 py-1 rounded-full">
                  {q.label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input label="Follow up on" type="datetime-local" required min={toLocalInput(new Date())} value={draft.followUpAt} onChange={(e) => set({ followUpAt: e.target.value })} />
              <Input label="Reason (optional)" maxLength={300} value={draft.followUpReason} onChange={(e) => set({ followUpReason: e.target.value })} placeholder="e.g. Send the renewal quote" />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
