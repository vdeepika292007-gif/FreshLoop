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
        className="w-full flex items-center justify-between px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-gray-400 hover:text-charcoal-700 transition-colors"
      >
        <span>{group.title}</span>
        {isOpen ? (
          <ChevronDown className="w-3 h-3 text-gray-400" />
        ) : (
          <ChevronRight className="w-3 h-3 text-gray-400" />
        )}
      </button>

      {isOpen && (
        <div className="space-y-0.5">
          {visibleItems.map((item) => (
            <NavItem key={item.id} item={item} onSelect={onSelectItem} />
          ))}
        </div>
      )}
    </div>
  );
};
