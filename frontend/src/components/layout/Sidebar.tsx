import React from 'react';
import { Leaf, ShieldCheck } from 'lucide-react';
import { clsx } from 'clsx';
import { useAuth } from '../../features/auth/AuthContext';
import { RESTAURANT_NAV_GROUPS } from '../../lib/navigation';
import { NavGroup } from './NavGroup';

interface SidebarProps {
  isOpen: boolean;
  onClose?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ isOpen, onClose }) => {
  const { hasPermission } = useAuth();

  return (
    <>
      {/* Mobile backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/40 z-40 lg:hidden"
          onClick={onClose}
        />
      )}

      <aside
        aria-label="Restaurant Navigation"
        className={clsx(
          'fixed top-0 bottom-0 left-0 z-50 w-64 bg-white text-charcoal-800 flex flex-col transition-transform duration-200 ease-in-out border-r border-gray-200/80 lg:translate-x-0 lg:static',
          isOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        {/* Brand Header */}
        <div className="h-16 px-6 flex items-center gap-3 border-b border-gray-100">
          <div className="w-9 h-9 rounded-xl bg-[#D9F99D] flex items-center justify-center text-[#14532D] shadow-xs">
            <Leaf className="w-5 h-5 text-[#15803D]" />
          </div>
          <div>
            <span className="font-display font-bold text-lg tracking-tight text-charcoal-900 block">FreshLoop</span>
            <span className="text-[10px] uppercase font-semibold tracking-wider text-gray-500 block -mt-1">
              Food Intelligence
            </span>
          </div>
        </div>

        {/* 9 Collapsible Plain-English Navigation Groups */}
        <nav className="flex-1 px-3 py-4 space-y-3 overflow-y-auto">
          {RESTAURANT_NAV_GROUPS.map((group) => {
            const visibleItems = group.items.filter(
              (item) => !item.permission || hasPermission(item.permission)
            );
            return (
              <NavGroup
                key={group.id}
                group={group}
                visibleItems={visibleItems}
                onSelectItem={onClose}
              />
            );
          })}
        </nav>

        {/* Food Safety Policy Banner */}
        <div className="p-3.5 mx-3 mb-4 rounded-2xl bg-[#FAF6EA] border border-amber-200/70 text-xs text-charcoal-800">
          <div className="flex items-center gap-1.5 font-semibold text-forest-800 mb-1">
            <ShieldCheck className="w-4 h-4 text-forest-700" />
            <span>Food Safety Guard</span>
          </div>
          <p className="text-[11px] leading-tight text-gray-600">
            Advisory records only. Expiry &amp; food handling decisions remain with qualified operators.
          </p>
        </div>
      </aside>
    </>
  );
};
