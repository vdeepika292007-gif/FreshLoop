import React from 'react';
import { clsx } from 'clsx';

export const Skeleton: React.FC<{ className?: string }> = ({ className }) => (
  <div className={clsx('animate-pulse bg-gray-200 rounded-md', className)} />
);

export const CardSkeleton: React.FC<{ rows?: number }> = ({ rows = 3 }) => (
  <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-3">
    <Skeleton className="h-4 w-1/3" />
    {Array.from({ length: rows }).map((_, idx) => (
      <Skeleton key={idx} className="h-3 w-full" />
    ))}
  </div>
);
