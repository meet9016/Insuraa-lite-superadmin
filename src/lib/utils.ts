/**
 * Small helpers: cn() for Tailwind class merging, formatDate(), formatDateTime(), formatNumber(),
 * formatPaise() for money stored in paise, and tenantStatusVariant() for status badge colours.
 */
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * "20 Nov 2026". A calendar day ("2026-11-20", or a timestamp at exactly UTC midnight, which is how
 * the backend stores date-only fields) is shown as that day in every timezone, never the day
 * before; other timestamps are shown in the browser's timezone. Empty or invalid: "—".
 */
export function formatDate(dateString?: string | Date | null): string {
  if (!dateString) return '—';
  const text = typeof dateString === 'string' ? dateString : null;
  const day = text && /^\d{4}-\d{2}-\d{2}(T00:00:00(\.000)?Z)?$/.test(text) ? text.slice(0, 10) : null;
  const date = day ? new Date(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)), 12) : new Date(dateString);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }).format(date);
}

/** "20 Nov 2026, 10:30 am" in the browser's timezone. Empty or invalid: "—". */
export function formatDateTime(dateString?: string | Date | null): string {
  if (!dateString) return '—';
  const d = new Date(dateString);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(d);
}

export function formatNumber(num: number): string {
  return new Intl.NumberFormat('en-IN').format(num);
}


/** Money is stored in paise (integer); show it as rupees. */
export function formatPaise(paise?: number | null): string {
  if (paise === undefined || paise === null) return '—';
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(paise / 100);
}

/** Badge colour for a tenant status. */
/** Badge colour for a client's lifecycle state. */
export function tenantStatusVariant(state?: string): 'success' | 'info' | 'warning' | 'danger' | 'neutral' {
  switch (state) {
    case 'ACTIVE_PAID':
      return 'success';
    case 'ACTIVE_TRIAL':
    case 'PROVISIONING':
      return 'info';
    case 'TRIAL_EXPIRING':
    case 'TRIAL_EXPIRED':
    case 'CLEANUP_ELIGIBLE':
      return 'warning';
    case 'PROVISIONING_FAILED':
    case 'SUSPENDED':
    case 'DELETION_IN_PROGRESS':
      return 'danger';
    default:
      return 'neutral';
  }
}

/** "TRIAL_EXPIRED" -> "Trial expired". */
export const stateLabel = (state?: string | null): string => (state ? state.charAt(0) + state.slice(1).replace(/_/g, ' ').toLowerCase() : '—');

/** A deleted (or being deleted) client's workspace is described by that, not by its infra status. */
const removalLabel = (lifecycleState?: string | null) =>
  lifecycleState === 'DELETED' ? 'Database deleted' : lifecycleState === 'DELETION_IN_PROGRESS' ? 'Deleting database' : null;

/** Badge colour for a workspace (infrastructure) or provisioning job status. */
export function workspaceVariant(status?: string, lifecycleState?: string | null): 'success' | 'info' | 'warning' | 'danger' | 'neutral' {
  if (lifecycleState === 'DELETED') return 'neutral';
  if (lifecycleState === 'DELETION_IN_PROGRESS') return 'warning';
  switch (status) {
    case 'READY':
    case 'COMPLETED':
      return 'success';
    case 'PENDING':
    case 'PROVISIONING':
    case 'NOT_STARTED':
      return 'info';
    case 'WAITING_CAPACITY':
      return 'warning';
    case 'FAILED_NEEDS_REVIEW':
      return 'danger';
    default:
      return 'neutral';
  }
}

/**
 * A workspace (database) status in plain words, e.g. LEGACY_SHARED -> "Shared database". Pass the
 * client's lifecycle state: a deleted client shows "Database deleted", not "Own database not created".
 */
export function workspaceLabel(status?: string | null, lifecycleState?: string | null): string {
  const removal = removalLabel(lifecycleState);
  if (removal) return removal;
  switch (status ?? 'LEGACY_SHARED') {
    case 'LEGACY_SHARED':
      return 'Shared database';
    case 'NOT_STARTED':
      return 'Own database not created';
    case 'PENDING':
      return 'Database queued';
    case 'PROVISIONING':
      return 'Creating database';
    case 'WAITING_CAPACITY':
      return 'Waiting for Atlas capacity';
    case 'READY':
      return 'Own database ready';
    case 'FAILED_NEEDS_REVIEW':
      return 'Database setup failed';
    default:
      return stateLabel(status);
  }
}

// ---------------- CRM helpers ----------------

/**
 * "Just now", "12 min ago", "2 hours ago", "Yesterday", "5 days ago", "3 weeks ago", "4 months ago",
 * or for the future "in 2 hours", "Tomorrow", "in 3 days". Beyond the first hour, days are counted
 * as calendar days in the viewer's time zone.
 */
export function timeAgo(value?: string | Date | null, now = new Date()): string {
  if (!value) return '—';
  const d = new Date(value);
  const diff = now.getTime() - d.getTime();
  const future = diff < 0;
  const abs = Math.abs(diff);
  const min = Math.round(abs / 60_000);
  if (min < 1) return future ? 'in a moment' : 'Just now';
  if (min < 60) return future ? `in ${min} min` : `${min} min ago`;
  const hours = Math.round(abs / 3_600_000);
  const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round(Math.abs(startOf(now) - startOf(d)) / 86_400_000);
  if (days === 0) return future ? `in ${hours} hour${hours === 1 ? '' : 's'}` : `${hours} hour${hours === 1 ? '' : 's'} ago`;
  if (days === 1) return future ? 'Tomorrow' : 'Yesterday';
  if (days < 14) return future ? `in ${days} days` : `${days} days ago`;
  if (days < 60) return future ? `in ${Math.round(days / 7)} weeks` : `${Math.round(days / 7)} weeks ago`;
  if (days < 365) return future ? `in ${Math.round(days / 30)} months` : `${Math.round(days / 30)} months ago`;
  const years = Math.round(days / 365);
  return future ? `in ${years} year${years === 1 ? '' : 's'}` : `${years} year${years === 1 ? '' : 's'} ago`;
}

/** Badge colour for how recently a client used Insuraa (7-day active window, like the backend). */
export function activityVariant(lastActiveAt?: string | null): 'success' | 'warning' | 'danger' | 'neutral' {
  if (!lastActiveAt) return 'neutral';
  const days = (Date.now() - new Date(lastActiveAt).getTime()) / 86_400_000;
  return days <= 7 ? 'success' : days <= 30 ? 'warning' : 'danger';
}

export const INTERACTION_LABELS: Record<string, string> = { CALL: 'Call', WHATSAPP: 'WhatsApp', EMAIL: 'Email', MEETING: 'Meeting', OTHER: 'Other' };

export const STAFF_ROLE_LABELS: Record<string, string> = { sales_executive: 'Sales executive' };

/** A Date as the value of an <input type="datetime-local"> in the viewer's time zone. */
export function toLocalInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** The value of a datetime-local input (viewer's time zone) as an ISO (UTC) string for the API. */
export function fromLocalInput(value: string): string | undefined {
  if (!value) return undefined;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
}
