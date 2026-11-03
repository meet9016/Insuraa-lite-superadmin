/**
 * Small helpers: cn() for Tailwind class merging, formatDate(), formatDateTime(), formatNumber(),
 * formatPaise() for money stored in paise, and tenantStatusVariant() for status badge colours.
 */
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDate(dateString?: string | Date): string {
  if (!dateString) return 'N/A';
  const d = new Date(dateString);
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatDateTime(dateString?: string | Date): string {
  if (!dateString) return 'N/A';
  const d = new Date(dateString);
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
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

/** Badge colour for a workspace (infrastructure) or provisioning job status. */
export function workspaceVariant(status?: string): 'success' | 'info' | 'warning' | 'danger' | 'neutral' {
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

/** A workspace (database) status in plain words, e.g. LEGACY_SHARED -> "Shared database". */
export function workspaceLabel(status?: string | null): string {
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
