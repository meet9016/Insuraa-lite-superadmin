/**
 * StatCard: a dashboard tile showing a title, value and icon.
 */
import React, { ReactNode } from 'react';
import { Card } from './Card';
import { cn } from '@/lib/utils';

export interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: ReactNode;
  iconBgColor?: string;
}

export const StatCard: React.FC<StatCardProps> = ({
  title,
  value,
  subtitle,
  icon,
  iconBgColor = 'bg-primary-50 text-primary-600',
}) => {
  return (
    <Card className="p-5 flex items-center justify-between">
      <div className="space-y-1">
        <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">{title}</p>
        <h4 className="text-2xl font-bold tracking-tight text-slate-900">{value}</h4>
        {subtitle && <p className="text-xs text-slate-400">{subtitle}</p>}
      </div>
      <div className={cn('p-3 rounded-xl flex items-center justify-center shrink-0', iconBgColor)}>
        {icon}
      </div>
    </Card>
  );
};
