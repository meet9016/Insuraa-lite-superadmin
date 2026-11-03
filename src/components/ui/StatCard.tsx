/**
 * StatCard: a pastel KPI tile (label with icon, big value, a short note at the foot), the same tile
 * as the client app's dashboard. tone picks the tile colour (1 peach, 2 mint, 3 sun, 4 stone); every
 * tone has a dark-mode step. Optional href makes the whole tile a link.
 */
import React, { ReactNode } from 'react';
import Link from 'next/link';
import { cn } from '@/lib/utils';

export interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: ReactNode;
  icon: ReactNode;
  tone?: 1 | 2 | 3 | 4;
  href?: string;
}

const TONES = { 1: 'bg-tile-1', 2: 'bg-tile-2', 3: 'bg-tile-3', 4: 'bg-tile-4' } as const;

export const StatCard: React.FC<StatCardProps> = ({ title, value, subtitle, icon, tone = 4, href }) => {
  const body = (
    <>
      <p className="flex items-center gap-2 text-[13px] font-semibold opacity-70">
        <span className="w-7 h-7 rounded-lg bg-white/55 flex items-center justify-center [&_svg]:w-4 [&_svg]:h-4">{icon}</span>
        {title}
      </p>
      <p className="mt-3 text-[26px] font-semibold tracking-tight leading-none tabular-nums">{value}</p>
      {subtitle && <p className="mt-auto pt-3 text-xs font-semibold opacity-70 leading-snug">{subtitle}</p>}
    </>
  );
  const cls = cn('ins-kpi ins-fade-in', TONES[tone], href && 'transition-transform duration-200 hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600');
  return href ? (
    <Link href={href} className={cls}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
};
