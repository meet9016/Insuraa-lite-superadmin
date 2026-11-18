/**
 * Follow-up data for the Follow-ups board and table.
 *
 * useFollowUpFeed(view, staffId): one view (a board column or a table tab) loaded 20 at a time
 * (GET /v1/platform/crm/follow-ups, includeCounts=0, `hasMore` from the server) for infinite
 * scroll. Changing the view or staff filter cancels the request in flight, so an old answer never
 * replaces a new one. `place` / `remove` let the page move a card at once (optimistic update)
 * and put it back if the server refuses.
 *
 * Board rules: which column a pending follow-up belongs in (columnOf), where a drop moves it
 * (dropTarget: Today = later today, Upcoming = tomorrow at the same time) and the counts call.
 */
'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import api, { getErrorMessage } from '@/lib/api';
import { FollowUpItem } from '@/types';

export type BoardColumn = 'overdue' | 'today' | 'upcoming' | 'completed';
export type FollowUpCounts = Record<BoardColumn, number>;
export const PAGE_SIZE = 20;

const endOfToday = (now = new Date()) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();

/** The column a follow-up is shown in right now. */
export const columnOf = (f: FollowUpItem, now = Date.now()): BoardColumn | null => {
  if (f.followUp.status === 'COMPLETED') return 'completed';
  if (f.followUp.status !== 'PENDING') return null;
  const due = new Date(f.followUp.dueAt).getTime();
  return due < now ? 'overdue' : due < endOfToday() ? 'today' : 'upcoming';
};

/**
 * The new due time when a card is dropped on a column, or an error message.
 * Today: today at its own time if that is still ahead, else one hour from now (on the quarter hour).
 * Upcoming: tomorrow at its own time.
 */
export const dropTarget = (f: FollowUpItem, to: BoardColumn): { dueAt: Date } | { error: string } => {
  const now = new Date();
  const due = new Date(f.followUp.dueAt);
  if (to === 'today') {
    const sameTime = new Date(now.getFullYear(), now.getMonth(), now.getDate(), due.getHours(), due.getMinutes());
    const at = sameTime.getTime() > now.getTime() + 15 * 60_000 ? sameTime : new Date(Math.ceil((now.getTime() + 60 * 60_000) / (15 * 60_000)) * 15 * 60_000);
    if (at.getTime() >= endOfToday(now)) return { error: 'It is too late to plan this for today. Drop it on Upcoming instead.' };
    return { dueAt: at };
  }
  if (to === 'upcoming') return { dueAt: new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, due.getHours(), due.getMinutes()) };
  return { error: 'Cards cannot be moved there.' };
};

/** Where a card may be dropped from a column. */
export const canDrop = (from: BoardColumn, to: BoardColumn) => from !== 'completed' && from !== to && to !== 'overdue';

/** Sort order inside a column: pending by due time, completed newest first. */
const before = (view: string) => (a: FollowUpItem, b: FollowUpItem) =>
  view === 'completed' || view === 'cancelled'
    ? new Date(b.followUp.closedAt ?? 0).getTime() - new Date(a.followUp.closedAt ?? 0).getTime()
    : new Date(a.followUp.dueAt).getTime() - new Date(b.followUp.dueAt).getTime();

export const fetchCounts = async (staffId?: string): Promise<FollowUpCounts> => {
  const res = await api.get('/v1/platform/crm/follow-ups/counts', { params: staffId ? { staffId } : {} });
  return res.data.data;
};

export function useFollowUpFeed(view: string, staffId: string, enabled = true) {
  const [items, setItems] = useState<FollowUpItem[]>([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const busy = useRef(false);

  const fetchPage = useCallback(
    async (next: number, replace: boolean) => {
      abort.current?.abort();
      const ctrl = new AbortController();
      abort.current = ctrl;
      busy.current = true;
      setLoading(true);
      setError(null);
      try {
        const res = await api.get('/v1/platform/crm/follow-ups', { params: { view, page: next, limit: PAGE_SIZE, includeCounts: '0', ...(staffId ? { staffId } : {}) }, signal: ctrl.signal });
        const rows = res.data.data as FollowUpItem[];
        setItems((prev) => {
          if (replace) return rows;
          const seen = new Set(prev.map((x) => x.id));
          return [...prev, ...rows.filter((x) => !seen.has(x.id))];
        });
        setPage(next);
        setHasMore(!!res.data.meta?.hasMore);
      } catch (err) {
        if (ctrl.signal.aborted) return;
        setError(getErrorMessage(err, 'Could not load follow-ups.'));
      } finally {
        if (abort.current === ctrl) {
          busy.current = false;
          setLoading(false);
        }
      }
    },
    [view, staffId]
  );

  const reload = useCallback(() => fetchPage(1, true), [fetchPage]);
  const loadMore = useCallback(() => {
    if (!busy.current && hasMore && !error) fetchPage(page + 1, false);
  }, [fetchPage, hasMore, page, error]);

  useEffect(() => {
    if (!enabled) return;
    setItems([]);
    setHasMore(true);
    reload();
    return () => abort.current?.abort();
  }, [reload, enabled]);

  /** Insert (or replace) a card in sorted position; past the loaded part it is left for scrolling to find. */
  const place = useCallback(
    (item: FollowUpItem) =>
      setItems((prev) => {
        const rest = prev.filter((x) => x.id !== item.id);
        const cmp = before(view);
        const i = rest.findIndex((x) => cmp(item, x) < 0);
        if (i === -1) return hasMore ? rest : [...rest, item];
        return [...rest.slice(0, i), item, ...rest.slice(i)];
      }),
    [view, hasMore]
  );
  const remove = useCallback((id: string) => setItems((prev) => prev.filter((x) => x.id !== id)), []);

  return { items, loading, error, hasMore, loadMore, reload, place, remove };
}

/**
 * Calls `onVisible` when the returned ref's element comes within 200px of view (inside the nearest
 * [data-scroll-root], else the window). `version` (e.g. the number of rows) re-checks after each
 * page, so a short page that leaves the sentinel visible loads the next one.
 */
export function useInfiniteScroll(onVisible: () => void, active: boolean, version: number) {
  const ref = useRef<HTMLDivElement | null>(null);
  const cb = useRef(onVisible);
  cb.current = onVisible;
  useEffect(() => {
    const el = ref.current;
    if (!el || !active) return;
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && cb.current(), { root: el.closest('[data-scroll-root]') as Element | null, rootMargin: '200px' });
    io.observe(el);
    return () => io.disconnect();
  }, [active, version]);
  return ref;
}
