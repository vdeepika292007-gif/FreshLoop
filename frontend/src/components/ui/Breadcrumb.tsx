import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { resolveBreadcrumb } from '../../lib/navigation';

interface BreadcrumbProps {
  isNgo?: boolean;
}

export const Breadcrumb: React.FC<BreadcrumbProps> = ({ isNgo = false }) => {
  const { pathname } = useLocation();
  const crumbs = resolveBreadcrumb(pathname, isNgo);

  if (crumbs.length <= 1) return null;

  return (
    <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-1.5 text-xs text-gray-500">
      {crumbs.map((crumb, idx) => {
        const isLast = idx === crumbs.length - 1;
        return (
          <React.Fragment key={`${crumb.label}-${idx}`}>
            {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-gray-400 shrink-0" />}
            {crumb.to && !isLast ? (
              <Link to={crumb.to} className="hover:text-charcoal-900 font-medium transition-colors">
                {crumb.label}
              </Link>
            ) : (
              <span className={isLast ? 'font-semibold text-charcoal-900' : 'text-gray-500'}>
                {crumb.label}
              </span>
            )}
          </React.Fragment>
        );
      })}
    </nav>
  );
};
