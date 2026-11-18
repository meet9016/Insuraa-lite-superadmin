/**
 * The follow-up board: Overdue · Today · Upcoming · Completed, each column scrolling on its own
 * and loading 20 more cards as it nears the end (useInfiniteScroll).
 *
 * Drag and drop is built on pointer events (no library), so it works the same with a mouse, a pen
 * and touch: a mouse drag starts after moving 5px, a touch drag after holding the card for a
 * moment (so a normal swipe still scrolls). While dragging, a copy of the card follows the pointer
 * through a CSS transform updated once per animation frame (no React render per mouse move), the
 * board and the column under the pointer scroll when the pointer nears their edges, and Escape
 * cancels. Allowed drops: a pending card onto Today, Upcoming or Completed (canDrop). The page
 * decides what a drop means (onMove) and moves the card at once.
 * Every card also has buttons (complete, reschedule, cancel), so nothing needs a drag.
 */
'use client';

import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { CalendarClock, Check, GripVertical, X } from 'lucide-react';
import { FollowUpItem } from '@/types';
import { useAuth } from '@/context/AuthContext';
import { clientHref } from '@/lib/roles';
import { BoardColumn, FollowUpCounts, canDrop, useFollowUpFeed, useInfiniteScroll } from '@/lib/followUps';
import { FollowUpAction } from './FollowUpActionModal';
import { cn, formatDateTime, INTERACTION_LABELS, timeAgo } from '@/lib/utils';

type Feed = ReturnType<typeof useFollowUpFeed>;

export const COLUMNS: { key: BoardColumn; title: string; hint: string; tone: string }[] = [
  { key: 'overdue', title: 'Overdue', hint: 'Due time has passed', tone: 'bg-rose-500' },
  { key: 'today', title: 'Today', hint: 'Drop here: later today', tone: 'bg-amber-500' },
  { key: 'upcoming', title: 'Upcoming', hint: 'Drop here: tomorrow', tone: 'bg-sky-500' },
  { key: 'completed', title: 'Completed', hint: 'Drop here: mark done', tone: 'bg-emerald-500' },
];

const EDGE = 64;
const MAX_SPEED = 18;
const edgeSpeed = (pos: number, start: number, end: number) => (pos < start + EDGE ? -MAX_SPEED * (1 - (pos - start) / EDGE) : pos > end - EDGE ? MAX_SPEED * (1 - (end - pos) / EDGE) : 0);

// ---------------- card ----------------

const Card = memo(function Card({ item, column, showStaff, href, onPointerDown, onAction, dragging }: { item: FollowUpItem; column: BoardColumn; showStaff: boolean; href: string; onPointerDown?: (e: React.PointerEvent, item: FollowUpItem, column: BoardColumn) => void; onAction?: (a: FollowUpAction) => void; dragging?: boolean }) {
  const f = item.followUp;
  const pending = f.status === 'PENDING';
  const action = (mode: 'complete' | 'reschedule' | 'cancel') => onAction?.({ mode, note: item, clientName: item.client.name });
  return (
    <div
      onPointerDown={onPointerDown ? (e) => onPointerDown(e, item, column) : undefined}
      className={cn(
        'group relative rounded-xl bg-white p-3 shadow-card ring-1 ring-slate-900/[0.06] select-none transition-[opacity,box-shadow] duration-150',
        pending && onPointerDown && 'cursor-grab active:cursor-grabbing touch-manipulation',
        dragging && 'opacity-35'
      )}
    >
      <div className="flex items-start gap-2">
        {pending && onPointerDown && <GripVertical aria-hidden="true" className="w-3.5 h-3.5 mt-0.5 shrink-0 text-slate-300 group-hover:text-slate-400" />}
        <div className="min-w-0 flex-1">
          <Link href={href} data-no-drag className="block font-semibold text-[13.5px] text-slate-900 hover:text-primary-700 truncate">{item.client.name}</Link>
          <p className="mt-0.5 text-[12.5px] text-slate-600 line-clamp-2 break-words">{f.reason || item.body}</p>
        </div>
      </div>
      <div className="mt-2.5 flex items-center justify-between gap-2">
        <span className={cn('inline-flex items-center gap-1 text-[12px] font-semibold', column === 'overdue' ? 'text-rose-700' : 'text-slate-500')} title={formatDateTime(pending ? f.dueAt : f.closedAt ?? f.dueAt)}>
          <CalendarClock className="w-3.5 h-3.5" />
          {pending ? timeAgo(f.dueAt) : `done ${timeAgo(f.closedAt).toLowerCase()}`}
        </span>
        <span className="flex items-center gap-1">
          {showStaff && <span className="max-w-[90px] truncate text-[11.5px] text-slate-400" title={f.assignee?.name ?? 'Unassigned'}>{f.assignee?.name ?? 'Unassigned'}</span>}
          {pending && onAction && (
            <span data-no-drag className="flex items-center gap-0.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 transition-opacity">
              <button type="button" title="Complete" aria-label={`Complete follow-up for ${item.client.name}`} onClick={() => action('complete')} className="p-1 rounded-md text-emerald-700 hover:bg-emerald-50"><Check className="w-4 h-4" /></button>
              <button type="button" title="Reschedule" aria-label={`Reschedule follow-up for ${item.client.name}`} onClick={() => action('reschedule')} className="p-1 rounded-md text-slate-500 hover:bg-slate-100"><CalendarClock className="w-4 h-4" /></button>
              <button type="button" title="Cancel" aria-label={`Cancel follow-up for ${item.client.name}`} onClick={() => action('cancel')} className="p-1 rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-600"><X className="w-4 h-4" /></button>
            </span>
          )}
        </span>
      </div>
      {!pending && f.closedBy && <p className="mt-1 text-[11.5px] text-slate-400">{INTERACTION_LABELS[item.interactionType]} · by {f.closedBy.name}</p>}
    </div>
  );
});

// ---------------- column ----------------

function Column({ col, feed, count, over, allowed, dragId, showStaff, hrefOf, onPointerDown, onAction }: { col: (typeof COLUMNS)[number]; feed: Feed; count?: number; over: boolean; allowed: boolean | null; dragId: string | null; showStaff: boolean; hrefOf: (id: string) => string; onPointerDown: (e: React.PointerEvent, item: FollowUpItem, column: BoardColumn) => void; onAction: (a: FollowUpAction) => void }) {
  const sentinel = useInfiniteScroll(feed.loadMore, feed.hasMore && !feed.loading && !feed.error, feed.items.length);
  return (
    <section
      data-column={col.key}
      aria-label={col.title}
      className={cn(
        'flex flex-col w-[82vw] max-w-[320px] sm:w-[300px] shrink-0 snap-start rounded-card bg-slate-100/70 ring-1 ring-transparent transition-[box-shadow,background-color,opacity] duration-150',
        over && allowed && 'bg-primary-50/70 ring-2 ring-primary-400',
        allowed === false && 'opacity-55'
      )}
    >
      <header className="flex items-center justify-between gap-2 px-3.5 pt-3 pb-2">
        <span className="flex items-center gap-2 text-[13.5px] font-semibold text-slate-900">
          <span aria-hidden="true" className={cn('w-2 h-2 rounded-full', col.tone)} />
          {col.title}
          <span className="ins-pill bg-white text-slate-600 text-[11.5px] tabular-nums">{count ?? '·'}</span>
        </span>
        {dragId && allowed && <span className="text-[11.5px] font-semibold text-primary-700">{col.hint.replace('Drop here: ', '')}</span>}
      </header>
      <div data-scroll-root data-column-body className="flex-1 min-h-[120px] max-h-[calc(100vh-290px)] overflow-y-auto overscroll-contain px-2.5 pb-3 space-y-2 [scrollbar-width:thin]">
        {feed.items.map((item) => (
          <Card key={item.id} item={item} column={col.key} showStaff={showStaff} href={hrefOf(item.client.id)} onPointerDown={col.key === 'completed' ? undefined : onPointerDown} onAction={onAction} dragging={dragId === item.id} />
        ))}
        {feed.error ? (
          <button onClick={feed.reload} className="w-full py-3 text-[12px] font-semibold text-rose-700 hover:underline">{feed.error} Retry</button>
        ) : feed.loading ? (
          <div className="space-y-2" aria-label="Loading">
            {Array.from({ length: feed.items.length ? 1 : 3 }).map((_, i) => (
              <div key={i} className="h-[78px] rounded-xl bg-white/70 animate-pulse" />
            ))}
          </div>
        ) : feed.items.length === 0 ? (
          <p className="py-6 text-center text-[12.5px] text-slate-400">{col.key === 'overdue' ? 'Nothing overdue.' : col.key === 'today' ? 'Nothing left for today.' : col.key === 'upcoming' ? 'Nothing planned.' : 'Nothing completed yet.'}</p>
        ) : null}
        <div ref={sentinel} aria-hidden="true" className="h-px" />
      </div>
    </section>
  );
}

// ---------------- board ----------------

interface DragState {
  item: FollowUpItem;
  from: BoardColumn;
  pointerId: number;
  touch: boolean;
  startX: number;
  startY: number;
  x: number;
  y: number;
  offX: number;
  offY: number;
  width: number;
  active: boolean;
  timer: number | null;
}

export function FollowUpBoard({ feeds, counts, showStaff, onMove, onAction }: { feeds: Record<BoardColumn, Feed>; counts: FollowUpCounts | null; showStaff: boolean; onMove: (item: FollowUpItem, from: BoardColumn, to: BoardColumn) => void; onAction: (a: FollowUpAction) => void }) {
  const { user } = useAuth();
  const scroller = useRef<HTMLDivElement>(null);
  const ghost = useRef<HTMLDivElement>(null);
  const drag = useRef<DragState | null>(null);
  const frame = useRef<number | null>(null);
  const overRef = useRef<BoardColumn | null>(null);
  const [dragging, setDragging] = useState<{ item: FollowUpItem; from: BoardColumn; width: number } | null>(null);
  const [over, setOver] = useState<BoardColumn | null>(null);
  const onMoveRef = useRef(onMove);
  onMoveRef.current = onMove;
  const hrefOf = useCallback((id: string) => clientHref(user, id), [user]);

  /** One animation frame: move the copy, find the column under the pointer, scroll near edges. */
  const tick = useCallback(() => {
    const d = drag.current;
    if (!d?.active) return;
    if (ghost.current) ghost.current.style.transform = `translate3d(${d.x - d.offX}px, ${d.y - d.offY}px, 0) rotate(1.5deg)`;
    const el = document.elementFromPoint(d.x, d.y) as HTMLElement | null;
    const col = (el?.closest('[data-column]') as HTMLElement | null)?.dataset.column as BoardColumn | undefined;
    const next = col ?? null;
    if (next !== overRef.current) {
      overRef.current = next;
      setOver(next);
    }
    const sc = scroller.current;
    if (sc) {
      const r = sc.getBoundingClientRect();
      const v = edgeSpeed(d.x, r.left, r.right);
      if (v) sc.scrollLeft += v;
    }
    const body = el?.closest('[data-column-body]') as HTMLElement | null;
    if (body) {
      const r = body.getBoundingClientRect();
      const v = edgeSpeed(d.y, r.top, r.bottom);
      if (v) body.scrollTop += v;
    }
    frame.current = requestAnimationFrame(tick);
  }, []);

  const begin = useCallback(() => {
    const d = drag.current;
    if (!d || d.active) return;
    d.active = true;
    document.body.style.userSelect = 'none';
    document.body.style.cursor = 'grabbing';
    navigator.vibrate?.(10);
    setDragging({ item: d.item, from: d.from, width: d.width });
    frame.current = requestAnimationFrame(tick);
  }, [tick]);

  const end = useCallback((drop: boolean) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (d.timer) window.clearTimeout(d.timer);
    if (frame.current) cancelAnimationFrame(frame.current);
    frame.current = null;
    document.body.style.userSelect = '';
    document.body.style.cursor = '';
    const to = overRef.current;
    overRef.current = null;
    setOver(null);
    setDragging(null);
    if (drop && d.active && to && canDrop(d.from, to)) onMoveRef.current(d.item, d.from, to);
  }, []);

  useEffect(() => {
    const move = (e: PointerEvent) => {
      const d = drag.current;
      if (!d || e.pointerId !== d.pointerId) return;
      d.x = e.clientX;
      d.y = e.clientY;
      const moved = Math.hypot(e.clientX - d.startX, e.clientY - d.startY);
      if (!d.active) {
        if (d.touch) {
          if (moved > 8) end(false); // a swipe: let the list scroll
        } else if (moved > 5) begin();
      }
    };
    const up = (e: PointerEvent) => drag.current && e.pointerId === drag.current.pointerId && end(e.type === 'pointerup');
    const key = (e: KeyboardEvent) => e.key === 'Escape' && drag.current && end(false);
    // While a touch drag is on, the page must not scroll under the finger.
    const touchMove = (e: TouchEvent) => drag.current?.active && e.preventDefault();
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    window.addEventListener('keydown', key);
    window.addEventListener('touchmove', touchMove, { passive: false });
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      window.removeEventListener('keydown', key);
      window.removeEventListener('touchmove', touchMove);
      end(false);
    };
  }, [begin, end]);

  const onPointerDown = useCallback(
    (e: React.PointerEvent, item: FollowUpItem, column: BoardColumn) => {
      if (item.followUp.status !== 'PENDING' || drag.current) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if ((e.target as HTMLElement).closest('[data-no-drag],button,a,input,textarea')) return;
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
      const touch = e.pointerType !== 'mouse';
      drag.current = { item, from: column, pointerId: e.pointerId, touch, startX: e.clientX, startY: e.clientY, x: e.clientX, y: e.clientY, offX: e.clientX - rect.left, offY: e.clientY - rect.top, width: rect.width, active: false, timer: null };
      if (touch) drag.current.timer = window.setTimeout(begin, 220);
    },
    [begin]
  );

  return (
    <>
      <div ref={scroller} className="flex gap-3 sm:gap-4 overflow-x-auto pb-3 snap-x snap-mandatory sm:snap-none [scrollbar-width:thin]">
        {COLUMNS.map((col) => (
          <Column
            key={col.key}
            col={col}
            feed={feeds[col.key]}
            count={counts?.[col.key]}
            over={over === col.key}
            allowed={dragging ? canDrop(dragging.from, col.key) : null}
            dragId={dragging?.item.id ?? null}
            showStaff={showStaff}
            hrefOf={hrefOf}
            onPointerDown={onPointerDown}
            onAction={onAction}
          />
        ))}
      </div>
      {dragging && (
        <div ref={ghost} aria-hidden="true" className="pointer-events-none fixed left-0 top-0 z-[60] will-change-transform" style={{ width: dragging.width, transform: `translate3d(${(drag.current?.x ?? 0) - (drag.current?.offX ?? 0)}px, ${(drag.current?.y ?? 0) - (drag.current?.offY ?? 0)}px, 0)` }}>
          <div className="shadow-lift rounded-xl">
            <Card item={dragging.item} column={dragging.from} showStaff={showStaff} href="#" />
          </div>
        </div>
      )}
      <p className="text-[12px] text-slate-400 flex items-center gap-1.5">
        <GripVertical className="w-3 h-3" /> Drag a card to Today, Upcoming or Completed, or use its buttons. On a phone, press and hold a card to drag it.
      </p>
    </>
  );
}
