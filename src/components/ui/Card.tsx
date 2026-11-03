/**
 * Card layout primitives: Card, CardHeader, CardContent. Same look as the client app's cards:
 * a soft surface with a 20px radius, a hairline ring and a low shadow (shadow-card).
 * CardHeader lays its children out in a row: a title on the left, a badge, link or button on the right.
 */
import React, { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export const Card = ({ className, ...props }: HTMLAttributes<HTMLDivElement>) => (
  <div className={cn('rounded-card bg-white text-slate-900 shadow-card', className)} {...props} />
);

export const CardHeader = ({ className, ...props }: HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn('flex items-center justify-between gap-3 px-6 pt-5 pb-4 border-b border-slate-900/[0.06] text-[15px] font-semibold tracking-tight', className)}
    {...props}
  />
);

export const CardContent = ({ className, ...props }: HTMLAttributes<HTMLDivElement>) => (
  <div className={cn('p-6', className)} {...props} />
);
