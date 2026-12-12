import React from 'react';
import { Link } from 'react-router-dom';
import { LucideIcon } from 'lucide-react';
import { clsx } from 'clsx';
import { Card } from './Card';

interface StatCardProps {
  label: string;
  value: string | number;
  subtext?: string;
  icon?: LucideIcon;
  tone?: 'default' | 'forest' | 'amber' | 'red' | 'sky';
  linkTo?: string;
  linkLabel?: string;
}

const TONE_MAP = {
  default: 'bg-gray-100 text-charcoal-700',
  forest: 'bg-forest-50 text-forest-700',
  amber: 'bg-amber-100 text-amber-800',
  red: 'bg-red-50 text-red-700',
  sky: 'bg-sky-50 text-sky-700',
};

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  subtext,
  icon: Icon,
  tone = 'forest',
  linkTo,
  linkLabel,
}) => {
  return (
    <Card className="hover:border-forest-300 transition-colors">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">{label}</span>
        {Icon && (
          <div className={clsx('p-2 rounded-lg', TONE_MAP[tone])}>
            <Icon className="w-4 h-4" />
          </div>
        )}
      </div>
      <div className="mt-3 text-2xl sm:text-3xl font-extrabold text-charcoal-900 font-mono truncate">
        {value}
      </div>
      {(subtext || linkTo) && (
        <div className="mt-1.5 text-[11px] text-gray-500 flex items-center justify-between gap-2">
          <span className="truncate">{subtext}</span>
          {linkTo && linkLabel && (
            <Link to={linkTo} className="text-forest-700 font-semibold hover:underline shrink-0">
              {linkLabel} &rarr;
            </Link>
          )}
        </div>
      )}
    </Card>
  );
};
