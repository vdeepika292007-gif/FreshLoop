import React from 'react';
import { NavLink } from 'react-router-dom';
import { clsx } from 'clsx';
import { NavItemConfig } from '../../lib/navigation';

interface NavItemProps {
  item: NavItemConfig;
  onSelect?: () => void;
}

export const NavItem: React.FC<NavItemProps> = ({ item, onSelect }) => {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      onClick={onSelect}
      title={item.secondaryLabel ? `${item.label} — ${item.secondaryLabel}` : item.label}
      className={({ isActive }) =>
        clsx(
          'flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium transition-colors',
          isActive
            ? 'bg-[#D9F99D] text-[#14532D] font-semibold shadow-2xs'
            : 'text-gray-600 hover:bg-gray-100/80 hover:text-charcoal-900'
        )
      }
    >
      <Icon className="w-4 h-4 flex-shrink-0" />
      <span className="truncate">{item.label}</span>
    </NavLink>
  );
};
