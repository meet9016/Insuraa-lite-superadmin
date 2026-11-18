/**
 * Tabs: a row of tab buttons with an optional count, underlined when selected (keyboard: arrow
 * keys move between tabs). The page owns the selected value (e.g. in the URL) and renders the
 * panel itself.
 */
'use client';

import React from 'react';
import { cn } from '@/lib/utils';

export interface TabItem<T extends string> {
  value: T;
  label: string;
  count?: number;
  /** Draws attention (e.g. a failed workspace, a decision waiting). */
  alert?: boolean;
}

export function Tabs<T extends string>({ items, value, onChange, label }: { items: TabItem<T>[]; value: T; onChange: (v: T) => void; label: string }) {
  const keyNav = (e: React.KeyboardEvent, i: number) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const next = items[(i + (e.key === 'ArrowRight' ? 1 : items.length - 1)) % items.length];
    onChange(next.value);
    (e.currentTarget.parentElement?.querySelector(`[data-tab="${next.value}"]`) as HTMLElement | null)?.focus();
  };
  return (
    <div role="tablist" aria-label={label} className="flex gap-1 overflow-x-auto border-b border-slate-900/[0.08] [scrollbar-width:none]">
      {items.map((t, i) => {
        const selected = t.value === value;
        return (
          <button
            key={t.value}
            data-tab={t.value}
            role="tab"
            type="button"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(t.value)}
            onKeyDown={(e) => keyNav(e, i)}
            className={cn(
              'shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2.5 text-[13.5px] font-semibold border-b-2 -mb-px transition-colors focus:outline-none focus-visible:bg-slate-100 rounded-t-lg',
              selected ? 'border-primary-600 text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-800'
            )}
          >
            {t.label}
            {t.count !== undefined && t.count > 0 && <span className="ins-pill bg-slate-100 text-slate-600 text-[11.5px]">{t.count}</span>}
            {t.alert && <span aria-label="needs attention" className="w-1.5 h-1.5 rounded-full bg-rose-500" />}
          </button>
        );
      })}
    </div>
  );
}
