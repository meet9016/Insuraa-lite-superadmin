/**
 * Follow-ups as a table (Follow-ups page "Table" view and the staff dashboard): client, responsible
 * staff member, due (or done) time, last interaction, reason, and Complete / Reschedule / Cancel
 * for pending ones. With `onAction` the page handles the dialog (and updates its lists in place);
 * without it the table opens FollowUpActionModal itself and calls onChanged. `onEndReached` adds
 * infinite scroll (a sentinel under the last row). `compact` drops the staff and last-interaction
 * columns.
 */
'use client';

import React, { memo, useState } from 'react';
import Link from 'next/link';
import { Check } from 'lucide-react';
import { FollowUpItem } from '@/types';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/context/AuthContext';
import { clientHref } from '@/lib/roles';
import { useInfiniteScroll } from '@/lib/followUps';
import { FollowUpBadge } from './ActivityNotes';
import { FollowUpAction, FollowUpActionModal, FollowUpChange } from './FollowUpActionModal';
import { cn, formatDateTime, INTERACTION_LABELS, timeAgo } from '@/lib/utils';

interface Props {
  items: FollowUpItem[];
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  onChanged?: (message: string, change?: FollowUpChange) => void;
  onAction?: (a: FollowUpAction) => void;
  onEndReached?: () => void;
  hasMore?: boolean;
  compact?: boolean;
  showStaff?: boolean;
  emptyText?: string;
}

const Row = memo(function Row({ f, href, staffCol, compact, act }: { f: FollowUpItem; href: string; staffCol: boolean; compact: boolean; act: (a: FollowUpAction) => void }) {
  const pending = f.followUp.status === 'PENDING';
  return (
    <tr className="align-top hover:bg-slate-100/60">
      <td className="px-5 py-3 min-w-[160px]">
        <Link href={href} className="font-semibold text-slate-900 hover:text-primary-600">{f.client.name}</Link>
        <p className="text-[12px] text-slate-400">{INTERACTION_LABELS[f.interactionType]} by {f.author.name}</p>
      </td>
      {staffCol && <td className="px-5 py-3 whitespace-nowrap">{f.followUp.assignee?.name ?? <span className="text-slate-400">Unassigned</span>}</td>}
      <td className="px-5 py-3 whitespace-nowrap" title={formatDateTime(pending ? f.followUp.dueAt : f.followUp.closedAt ?? f.followUp.dueAt)}>
        <span className={cn('font-semibold', f.followUp.overdue && pending ? 'text-rose-700' : 'text-slate-900')}>{timeAgo(pending ? f.followUp.dueAt : f.followUp.closedAt)}</span>
        <span className="block text-[12px] text-slate-400">{formatDateTime(pending ? f.followUp.dueAt : f.followUp.closedAt ?? undefined)}</span>
      </td>
      {!compact && (
        <td className="px-5 py-3 whitespace-nowrap" title={f.client.lastInteractionAt ? formatDateTime(f.client.lastInteractionAt) : undefined}>
          {f.client.lastInteractionAt ? timeAgo(f.client.lastInteractionAt) : <span className="text-slate-400">—</span>}
        </td>
      )}
      <td className="px-5 py-3 min-w-[200px] max-w-[360px]">
        <p className="text-slate-700 line-clamp-2">{f.followUp.reason || f.body}</p>
        {f.followUp.closedBy && !pending && <p className="text-[12px] text-slate-400 mt-0.5">by {f.followUp.closedBy.name}</p>}
      </td>
      <td className="px-5 py-3 text-right whitespace-nowrap">
        {pending ? (
          <span className="inline-flex justify-end gap-1.5">
            <Button size="sm" onClick={() => act({ mode: 'complete', note: f, clientName: f.client.name })}>
              <Check className="w-3.5 h-3.5 mr-1" /> Done
            </Button>
            {!compact && <Button size="sm" variant="outline" onClick={() => act({ mode: 'reschedule', note: f, clientName: f.client.name })}>Reschedule</Button>}
            {!compact && <Button size="sm" variant="ghost" onClick={() => act({ mode: 'cancel', note: f, clientName: f.client.name })}>Cancel</Button>}
          </span>
        ) : (
          <FollowUpBadge followUp={f.followUp} />
        )}
      </td>
    </tr>
  );
});

export function FollowUpTable({ items, loading, error, onRetry, onChanged, onAction, onEndReached, hasMore = false, compact = false, showStaff = true, emptyText = 'No follow-ups here.' }: Props) {
  const { user } = useAuth();
  const [own, setOwn] = useState<FollowUpAction>(null);
  const act = onAction ?? setOwn;
  const sentinel = useInfiniteScroll(() => onEndReached?.(), !!onEndReached && hasMore && !loading && !error, items.length);
  const staffCol = showStaff && !compact;
  const cols = 4 + (staffCol ? 1 : 0) + (compact ? 0 : 1);

  return (
    <div className="overflow-x-auto">
      <table className="ins-table w-full text-left text-[13px] text-slate-600">
        <thead className="bg-slate-100/70 text-slate-500 font-semibold text-[12.5px] border-b border-slate-900/[0.06]">
          <tr>
            <th className="px-5 py-3">Client</th>
            {staffCol && <th className="px-5 py-3">Assigned</th>}
            <th className="px-5 py-3">When</th>
            {!compact && <th className="px-5 py-3">Last interaction</th>}
            <th className="px-5 py-3">Reason</th>
            <th className="px-5 py-3 text-right">Action</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-900/[0.06]">
          {items.map((f) => (
            <Row key={f.id} f={f} href={clientHref(user, f.client.id)} staffCol={staffCol} compact={compact} act={act} />
          ))}
          {loading &&
            Array.from({ length: items.length ? 2 : 5 }).map((_, i) => (
              <tr key={`sk-${i}`} aria-hidden="true">
                <td colSpan={cols} className="px-5 py-3"><div className="h-9 rounded-lg bg-slate-100 animate-pulse" /></td>
              </tr>
            ))}
          {!loading && error && (
            <tr><td colSpan={cols} className="px-5 py-8 text-center text-xs text-rose-700">{error} {onRetry && <button onClick={onRetry} className="ml-1 font-semibold underline">Retry</button>}</td></tr>
          )}
          {!loading && !error && items.length === 0 && (
            <tr><td colSpan={cols} className="px-5 py-10 text-center text-xs text-slate-500">{emptyText}</td></tr>
          )}
        </tbody>
      </table>
      {onEndReached && <div ref={sentinel} aria-hidden="true" className="h-px" />}
      {!onAction && <FollowUpActionModal action={own} onClose={() => setOwn(null)} onDone={(m, c) => { setOwn(null); onChanged?.(m, c); }} />}
    </div>
  );
}
