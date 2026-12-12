import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Utensils,
  Bell,
  ClipboardList,
  Truck,
  History,
  Share2,
  Building2,
  HeartHandshake,
  ShieldCheck,
} from 'lucide-react';
import { clsx } from 'clsx';

interface NgoSidebarProps {
  isOpen: boolean;
  onClose?: () => void;
}

export const NgoSidebar: React.FC<NgoSidebarProps> = ({ isOpen, onClose }) => {
  const navItems = [
    { label: 'Overview', to: '/ngo/dashboard', icon: LayoutDashboard },
    { label: 'Available Food Near You', to: '/ngo/available', icon: Utensils },
    { label: 'Notifications', to: '/ngo/notifications', icon: Bell },
    { label: 'My Requests', to: '/ngo/requests', icon: ClipboardList },
    { label: 'Scheduled Pickups', to: '/ngo/pickups', icon: Truck },
    { label: 'Collection History', to: '/ngo/history', icon: History },
    { label: 'Distribution Records', to: '/ngo/distributions', icon: Share2 },
    { label: 'Organisation Profile', to: '/ngo/profile', icon: Building2 },
  ];

  return (
    <>
      {isOpen && <div className="fixed inset-0 bg-black/40 z-40 lg:hidden" onClick={onClose} />}
      <aside
        className={clsx(
          'fixed top-0 bottom-0 left-0 z-50 w-64 bg-white text-charcoal-800 flex flex-col transition-transform duration-200 ease-in-out border-r border-gray-200/80 lg:translate-x-0 lg:static',
          isOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <div className="h-16 px-6 flex items-center gap-3 border-b border-gray-100">
          <div className="w-9 h-9 rounded-xl bg-[#D9F99D] flex items-center justify-center">
            <HeartHandshake className="w-5 h-5 text-[#15803D]" />
          </div>
          <div>
            <span className="font-display font-bold text-lg tracking-tight text-charcoal-900 block">FreshLoop</span>
            <span className="text-[10px] uppercase font-semibold tracking-wider text-emerald-700 block -mt-1">
              NGO Community Portal
            </span>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={onClose}
                className={({ isActive }) =>
                  clsx(
                    'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-[#D9F99D] text-[#14532D] font-semibold'
                      : 'text-gray-600 hover:bg-gray-100/80 hover:text-charcoal-900'
                  )
                }
              >
                <Icon className="w-4 h-4 flex-shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="p-3.5 mx-3 mb-4 rounded-2xl bg-[#FAF6EA] border border-amber-200/70 text-xs text-charcoal-800">
          <div className="flex items-center gap-1.5 font-semibold text-forest-800 mb-1">
            <ShieldCheck className="w-4 h-4 text-forest-700" />
            <span>Responsible Redistribution</span>
          </div>
          <p className="text-[11px] leading-tight text-gray-600">
            Verify food temperature, packaging, and local safety rules upon collection.
          </p>
        </div>
      </aside>
    </>
  );
};
