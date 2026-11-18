/**
 * How recently a client's users used Insuraa: a coloured relative time ("2 hours ago",
 * "Yesterday", "5 days ago"; green within 7 days, amber within 30, red after) with the exact
 * local date and time as a tooltip, and the last sign-in underneath. "Never logged in" when no
 * user of the company has signed in since tracking started.
 */
import React from 'react';
import { ClientActivity } from '@/types';
import { activityVariant, cn, formatDateTime, timeAgo } from '@/lib/utils';

const DOT = { success: 'bg-emerald-500', warning: 'bg-amber-500', danger: 'bg-rose-500', neutral: 'bg-slate-300' };

export function LastActive({ activity, showLogin = true }: { activity?: ClientActivity | null; showLogin?: boolean }) {
  const active = activity?.lastActiveAt ?? null;
  const login = activity?.lastLoginAt ?? null;
  if (!active && !login) return <span className="ins-pill bg-slate-100 text-slate-600 text-[12px] whitespace-nowrap">Never logged in</span>;
  const variant = activityVariant(active ?? login);
  return (
    <span className="block whitespace-nowrap">
      <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-slate-900" title={`Last active ${formatDateTime(active ?? login ?? undefined)}`}>
        <span aria-hidden="true" className={cn('w-1.5 h-1.5 rounded-full', DOT[variant])} />
        {timeAgo(active ?? login)}
      </span>
      {showLogin && login && (
        <span className="block text-[12px] text-slate-400" title={formatDateTime(login)}>
          login {timeAgo(login)}
        </span>
      )}
    </span>
  );
}
