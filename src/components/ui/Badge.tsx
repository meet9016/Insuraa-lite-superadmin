/**
 * Badge: small coloured label with a status dot (same look as the client app's badges).
 */
import React from 'react';
import { cn } from '@/lib/utils';

export interface BadgeProps {
  children: React.ReactNode;
  variant?: 'primary' | 'success' | 'warning' | 'danger' | 'info' | 'neutral';
  className?: string;
}

const VARIANTS = {
  primary: 'bg-primary-50 text-primary-700 border-primary-200/70',
  success: 'bg-emerald-50 text-emerald-700 border-emerald-200/70',
  warning: 'bg-amber-50 text-amber-800 border-amber-200/70',
  danger: 'bg-rose-50 text-rose-700 border-rose-200/70',
  info: 'bg-sky-50 text-sky-700 border-sky-200/70',
  neutral: 'bg-slate-100 text-slate-700 border-slate-200',
};
const DOTS = { primary: 'bg-primary-500', success: 'bg-emerald-500', warning: 'bg-amber-500', danger: 'bg-rose-500', info: 'bg-sky-500', neutral: 'bg-slate-400' };

export const Badge: React.FC<BadgeProps> = ({ children, variant = 'neutral', className }) => (
  <span className={cn('inline-flex items-center gap-1.5 pl-2 pr-2.5 py-0.5 rounded-full text-[12.5px] font-semibold border whitespace-nowrap', VARIANTS[variant], className)}>
    <span aria-hidden="true" className={cn('w-1.5 h-1.5 rounded-full', DOTS[variant])} />
    {children}
  </span>
);
