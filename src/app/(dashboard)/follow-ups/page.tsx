/**
 * Follow-ups: a Board (Overdue · Today · Upcoming · Completed, drag and drop) and a Table (the same
 * four views as tabs), switchable; the choice is remembered in this browser and kept in the URL
 * with the tab and the staff filter. A super admin sees everyone's follow-ups and can filter by
 * staff member; a staff member sees only their own.
 *
 * Data: each column / tab loads 20 at a time as it is scrolled (lib/followUps.ts), and the counts
 * come from one small call (GET /crm/follow-ups/counts) refreshed after every change.
 * Changes show at once: a dropped or completed card moves immediately and the request runs
 * behind it; if the server refuses, the card goes back and the reason is shown.
 *   drop on Today     -> due later today      drop on Upcoming -> tomorrow, same time
 *   drop on Completed -> done; "Add what happened" offers a quick note (and the next follow-up)
 */
'use client';

import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Plus, CalendarClock, Columns3, List, X } from 'lucide-react';
import api, { getErrorMessage } from '@/lib/api';
import { FollowUpItem, StaffRef } from '@/types';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Dropdown } from '@/components/ui/Dropdown';
import { Tabs } from '@/components/ui/Tabs';
import { FollowUpBoard } from '@/components/crm/FollowUpBoard';
import { FollowUpTable } from '@/components/crm/FollowUpTable';
import { FollowUpAction, FollowUpActionModal, FollowUpChange } from '@/components/crm/FollowUpActionModal';
import { useAuth } from '@/context/AuthContext';
import { isSuperAdmin } from '@/lib/roles';
import { BoardColumn, FollowUpCounts, columnOf, dropTarget, fetchCounts, useFollowUpFeed } from '@/lib/followUps';
import { cn } from '@/lib/utils';
import { AddFollowUpModal } from '@/components/crm/AddFollowUpModal';
import { useToast } from '@/components/ui/Toast';

const VIEWS: { value: BoardColumn; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'completed', label: 'Completed' },
];
const MODE_KEY = 'insuraa_followups_mode';

type Toast = { message: string; tone: 'success' | 'error'; action?: { label: string; run: () => void } } | null;

export default function FollowUpsPage() {
  return (
    <Suspense fallback={null}>
      <FollowUps />
    </Suspense>
  );
}

function FollowUps() {
  const { user } = useAuth();
  const admin = isSuperAdmin(user);
  const notify = useToast();
  const [adding, setAdding] = useState(false);
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const storedMode = () => {
    try {
      return window.localStorage.getItem(MODE_KEY);
    } catch {
      return null;
    }
  };
  const urlMode = params.get('mode');
  const [mode, setModeState] = useState<'board' | 'table'>(urlMode === 'table' || urlMode === 'board' ? urlMode : 'board');
  useEffect(() => {
    if (!urlMode && storedMode() === 'table') setModeState('table');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const tab = (VIEWS.find((v) => v.value === params.get('view'))?.value ?? 'today') as BoardColumn;
  const staffId = admin ? params.get('staffId') ?? '' : '';

  const setParam = (patch: Record<string, string>) => {
    const q = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v) q.set(k, v);
      else q.delete(k);
    }
    router.replace(q.toString() ? `${pathname}?${q}` : pathname, { scroll: false });
  };
  const setMode = (m: 'board' | 'table') => {
    setModeState(m);
    try {
      window.localStorage.setItem(MODE_KEY, m);
    } catch {
      // private window: the URL still keeps it
    }
    setParam({ mode: m });
  };

  const board = mode === 'board';
  const feeds = {
    overdue: useFollowUpFeed('overdue', staffId, board),
    today: useFollowUpFeed('today', staffId, board),
    upcoming: useFollowUpFeed('upcoming', staffId, board),
    completed: useFollowUpFeed('completed', staffId, board),
  };
  const table = useFollowUpFeed(tab, staffId, !board);
  /** The loaded lists a follow-up in `col` may be in (all four columns, or the one table tab). */
  const feedFor = (col: BoardColumn | null) => (!col ? null : board ? feeds[col] : col === tab ? table : null);
  const allFeeds = board ? Object.values(feeds) : [table];

  const [counts, setCounts] = useState<FollowUpCounts | null>(null);
  const countsReq = useRef(0);
  const refreshCounts = useCallback(async () => {
    const id = ++countsReq.current;
    try {
      const c = await fetchCounts(staffId || undefined);
      if (id === countsReq.current) setCounts(c);
    } catch {
      // counts are a convenience; the lists still work
    }
  }, [staffId]);
  useEffect(() => {
    setCounts(null);
    refreshCounts();
  }, [refreshCounts]);

  const [staffOptions, setStaffOptions] = useState<StaffRef[]>([]);
  useEffect(() => {
    if (admin) api.get('/v1/platform/staff/options').then((r) => setStaffOptions(r.data.data), () => setStaffOptions([]));
  }, [admin]);

  const [action, setAction] = useState<FollowUpAction>(null);
  const [toast, setToast] = useState<Toast>(null);
  const toastTimer = useRef<number | null>(null);
  const show = useCallback((t: Toast) => {
    setToast(t);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), t?.action ? 8000 : 4000);
  }, []);
  useEffect(() => () => { if (toastTimer.current) window.clearTimeout(toastTimer.current); }, []);

  const bump = (col: BoardColumn | null, by: number) => col && setCounts((c) => (c ? { ...c, [col]: Math.max(0, c[col] + by) } : c));

  /** Puts a follow-up where it now belongs, and takes it out of everywhere else. */
  const relocate = (item: FollowUpItem) => {
    for (const f of allFeeds) f.remove(item.id);
    feedFor(columnOf(item))?.place(item);
  };

  /** A dialog finished: update the lists in place, then the counts. */
  const applyChange = (message: string, change?: FollowUpChange) => {
    setAction(null);
    show({ message, tone: 'success' });
    if (change?.type === 'cancelled') for (const f of allFeeds) f.remove(change.id);
    if (change?.type === 'completed' || change?.type === 'rescheduled') relocate(change.item);
    if ((change?.type === 'completed' || change?.type === 'noted') && change.next) relocate(change.next);
    refreshCounts();
  };

  /** A card was dropped on another column: move it now, save behind it, put it back on failure. */
  const onMove = async (item: FollowUpItem, from: BoardColumn, to: BoardColumn) => {
    if (to === 'completed') {
      const done: FollowUpItem = { ...item, followUp: { ...item.followUp, status: 'COMPLETED', overdue: false, closedAt: new Date().toISOString(), closedBy: user ? { id: user._id, name: user.name } : null } };
      relocate(done);
      bump(from, -1);
      bump('completed', 1);
      try {
        await api.post(`/v1/platform/crm/follow-ups/${item.id}/complete`, {});
        show({ message: `${item.client.name}: follow-up completed.`, tone: 'success', action: { label: 'Add what happened', run: () => setAction({ mode: 'note', note: done, clientName: item.client.name }) } });
      } catch (err) {
        relocate(item);
        show({ message: getErrorMessage(err, 'Could not complete it.'), tone: 'error' });
      }
      refreshCounts();
      return;
    }
    const target = dropTarget(item, to);
    if ('error' in target) return show({ message: target.error, tone: 'error' });
    const moved: FollowUpItem = { ...item, followUp: { ...item.followUp, dueAt: target.dueAt.toISOString(), overdue: false } };
    relocate(moved);
    bump(from, -1);
    bump(columnOf(moved), 1);
    try {
      await api.patch(`/v1/platform/crm/follow-ups/${item.id}`, { dueAt: target.dueAt.toISOString() });
      show({ message: `${item.client.name}: moved to ${target.dueAt.toLocaleString('en-US', { weekday: 'short', hour: '2-digit', minute: '2-digit' })}.`, tone: 'success' });
    } catch (err) {
      relocate(item);
      show({ message: getErrorMessage(err, 'Could not move it.'), tone: 'error' });
    }
    refreshCounts();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-[26px] sm:text-[28px] font-semibold tracking-tight text-slate-900 flex items-center gap-2">
            <CalendarClock className="w-6 h-6 text-primary-600" /> Follow-ups
          </h1>
          <p className="text-xs text-slate-500 mt-1">{admin ? 'Every scheduled follow-up across the sales team.' : 'Your calls and messages to make, most urgent first.'}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={() => setAdding(true)}><Plus className="w-4 h-4 mr-1.5" />Add follow-up</Button>
          {admin && (
            <Dropdown aria-label="Staff member" value={staffId} onChange={(e) => setParam({ staffId: e.target.value })} className="rounded-xl border border-slate-900/[0.12] bg-white px-3 py-2 text-xs min-w-[11rem]">
              <option value="">All staff</option>
              <option value="unassigned">Unassigned clients</option>
              {staffOptions.map((s) => (
                <option key={s.id} value={s.id}>{s.name}{s.status !== 'active' ? ' (deactivated)' : ''}</option>
              ))}
            </Dropdown>
          )}
          <div role="radiogroup" aria-label="View" className="inline-flex rounded-xl bg-white p-1 shadow-ring">
            {([['board', 'Board', Columns3], ['table', 'Table', List]] as const).map(([m, label, Icon]) => (
              <button key={m} role="radio" aria-checked={mode === m} onClick={() => setMode(m)} className={cn('inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-[12.5px] font-semibold transition-colors', mode === m ? 'bg-primary-600 text-white' : 'text-slate-600 hover:bg-slate-100')}>
                <Icon className="w-4 h-4" /> {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {board ? (
        <FollowUpBoard feeds={feeds} counts={counts} showStaff={admin} onMove={onMove} onAction={setAction} />
      ) : (
        <Card>
          <div className="px-3 pt-2">
            <Tabs label="Follow-up views" value={tab} onChange={(v) => setParam({ view: v })} items={VIEWS.map((v) => ({ ...v, count: counts?.[v.value], alert: v.value === 'overdue' && !!counts?.overdue }))} />
          </div>
          <FollowUpTable
            items={table.items}
            loading={table.loading}
            error={table.error}
            onRetry={table.reload}
            hasMore={table.hasMore}
            onEndReached={table.loadMore}
            onAction={setAction}
            showStaff={admin}
            emptyText={tab === 'today' ? 'Nothing left for today.' : tab === 'overdue' ? 'Nothing overdue. Well done.' : tab === 'upcoming' ? 'Nothing planned.' : 'Nothing completed yet.'}
          />
        </Card>
      )}

      <FollowUpActionModal action={action} onClose={() => setAction(null)} onDone={applyChange} />

      {toast && (
        <div role="status" aria-live="polite" className={cn('fixed bottom-5 left-1/2 -translate-x-1/2 z-[70] flex items-center gap-3 max-w-[calc(100vw-2rem)] rounded-xl px-4 py-3 text-[13px] font-medium shadow-lift ins-fade-in', toast.tone === 'error' ? 'bg-rose-600 text-white' : 'bg-slate-900 text-white')}>
          <span className="min-w-0">{toast.message}</span>
          {toast.action && (
            <Button size="sm" variant="secondary" className="shrink-0" onClick={() => { const run = toast.action!.run; setToast(null); run(); }}>
              {toast.action.label}
            </Button>
          )}
          <button aria-label="Dismiss" onClick={() => setToast(null)} className="shrink-0 opacity-70 hover:opacity-100"><X className="w-4 h-4" /></button>
        </div>
      )}
      <AddFollowUpModal isOpen={adding} onClose={() => setAdding(false)} onAdded={(name) => { setAdding(false); notify.success(`Follow-up added for ${name}.`); for (const f of allFeeds) f.reload(); refreshCounts(); }} />
    </div>
  );
}
