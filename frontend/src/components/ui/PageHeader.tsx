import React from 'react';

interface PageHeaderProps {
  title: string;
  description?: string;
  technicalSubtitle?: string;
  actions?: React.ReactNode;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  description,
  technicalSubtitle,
  actions,
}) => {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div>
        {technicalSubtitle && (
          <span className="text-[11px] font-bold uppercase tracking-wider text-forest-700 block mb-0.5">
            {technicalSubtitle}
          </span>
        )}
        <h1 className="text-2xl font-bold tracking-tight text-charcoal-900">{title}</h1>
        {description && <p className="text-xs text-gray-500 mt-0.5">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
};
