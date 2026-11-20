/**
 * The short "what happened" form used after a follow-up: how (Call, WhatsApp, Email, Meeting,
 * Other), an optional sentence, and an optional next follow-up picked with one tap (Tomorrow,
 * In 2 days, Next week) or a date. outcomePayload() gives the note body for the API, or null when
 * nothing was written and no next follow-up was chosen.
 */
'use client';

import React from 'react';
import { INTERACTION_TYPES, InteractionType } from '@/types';
import { Input } from '@/components/ui/Input';
import { INTERACTION_LABELS, cn, fromLocalInput, toLocalInput } from '@/lib/utils';
import { DateTimePicker } from '@/components/ui/DatePicker';

export interface Outcome {
  interactionType: InteractionType;
  body: string;
  next: 'none' | '1' | '2' | '7' | 'pick';
  nextAt: string;
}

export const emptyOutcome = (): Outcome => ({ interactionType: 'CALL', body: '', next: 'none', nextAt: '' });

const at11 = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(11, 0, 0, 0);
  return d;
};

/** The note for the API, null when there is nothing to record. */
export const outcomePayload = (o: Outcome) => {
  const dueAt = o.next === 'none' ? undefined : o.next === 'pick' ? fromLocalInput(o.nextAt) : at11(Number(o.next)).toISOString();
  if (!o.body.trim() && !dueAt) return null;
  return {
    body: o.body.trim() || 'Follow-up done.',
    interactionType: o.interactionType,
    ...(dueAt ? { followUp: { dueAt } } : {}),
  };
};

const chip = (on: boolean) =>
  cn('px-3 py-1.5 rounded-full text-[12.5px] font-semibold transition-colors', on ? 'bg-primary-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200');

export function OutcomeFields({ value, onChange, autoFocus }: { value: Outcome; onChange: (o: Outcome) => void; autoFocus?: boolean }) {
  const set = (p: Partial<Outcome>) => onChange({ ...value, ...p });
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="How did you contact them">
        {INTERACTION_TYPES.map((t) => (
          <button key={t} type="button" role="radio" aria-checked={value.interactionType === t} onClick={() => set({ interactionType: t })} className={chip(value.interactionType === t)}>
            {INTERACTION_LABELS[t]}
          </button>
        ))}
      </div>
      <textarea
        aria-label="What happened"
        rows={3}
        maxLength={2000}
        autoFocus={autoFocus}
        value={value.body}
        onChange={(e) => set({ body: e.target.value })}
        placeholder="What happened? (optional) e.g. Renewed for a year, wants a demo of AI upload."
        className="w-full rounded-xl border border-slate-900/[0.12] bg-white px-3.5 py-2.5 text-[13.5px] text-slate-900 placeholder:text-slate-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
      />
      <div className="space-y-2">
        <p className="text-[13px] font-semibold text-slate-600">Next follow-up</p>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Next follow-up">
          {([['none', 'None'], ['1', 'Tomorrow'], ['2', 'In 2 days'], ['7', 'Next week'], ['pick', 'Pick a date']] as const).map(([k, label]) => (
            <button key={k} type="button" role="radio" aria-checked={value.next === k} onClick={() => set({ next: k, nextAt: k === 'pick' && !value.nextAt ? toLocalInput(at11(1)) : value.nextAt })} className={chip(value.next === k)}>
              {label}
            </button>
          ))}
        </div>
        {value.next === 'pick' && <DateTimePicker aria-label="Next follow-up" required min={toLocalInput(new Date())} value={value.nextAt} onChange={(v) => set({ nextAt: v })} />}
      </div>
    </div>
  );
}
