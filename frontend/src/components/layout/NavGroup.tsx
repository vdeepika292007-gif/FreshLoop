import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { NavGroupConfig } from '../../lib/navigation';
import { NavItem } from './NavItem';

interface NavGroupProps {
  group: NavGroupConfig;
  visibleItems: NavGroupConfig['items'];
  onSelectItem?: () => void;
}

export const NavGroup: React.FC<NavGroupProps> = ({ group, visibleItems, onSelectItem }) => {
  const { pathname } = useLocation();
  const hasActiveChild = visibleItems.some(
    (item) => pathname === item.to || pathname.startsWith(`${item.to}/`)
  );

  const [isOpen, setIsOpen] = useState<boolean>(Boolean(group.defaultOpen || hasActiveChild));

  useEffect(() => {
    if (hasActiveChild) {
      setIsOpen(true);
    }
  }, [hasActiveChild]);

  if (visibleItems.length === 0) return null;

  // Single-item top-level groups like "Home" and "Reports" can still collapse or show cleanly
  return (
    <div className="space-y-1">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-[11px] font-bold uppercase tracking-wider transition-colors ${
          hasActiveChild
            ? 'bg-forest-50/90 text-forest-900 border border-forest-200/80'
            : isOpen
            ? 'bg-gray-100/80 text-charcoal-800 hover:bg-gray-100'
            : 'text-charcoal-600 hover:bg-gray-100 hover:text-charcoal-900'
        }`}
      >
        <span className="flex items-center gap-2">
          <span>{group.title}</span>
          {!isOpen && hasActiveChild && (
            <span className="w-1.5 h-1.5 rounded-full bg-forest-600" aria-hidden="true" />
          )}
        </span>
        <span className="flex items-center gap-1">
          <span className="text-[10px] font-medium text-charcoal-400">{visibleItems.length}</span>
          {isOpen ? (
            <ChevronDown className="w-4 h-4 text-charcoal-600" />
          ) : (
            <ChevronRight className="w-4 h-4 text-charcoal-500" />
          )}
        </span>
      </button>

      {isOpen && (
        <div className="space-y-0.5 pl-1.5 ml-2 border-l-2 border-gray-200/80">
          {visibleItems.map((item) => (
            <NavItem key={item.id} item={item} onSelect={onSelectItem} />
          ))}
        </div>
      )}
    </div>
  );
};
