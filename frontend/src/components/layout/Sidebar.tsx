import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Apple,
  Boxes,
  ArrowLeftRight,
  Trash2,
  AlertTriangle,
  BarChart3,
  BrainCircuit,
  Building2,
  Settings,
  ShieldCheck,
  Leaf,
  Receipt,
  ClipboardCheck,
  ClipboardList,
  Moon,
  Radar,
  CalendarDays,
  Truck,
  HeartHandshake,
  Sprout,
  HandHeart,
} from 'lucide-react';
import { clsx } from 'clsx';
import { useAuth } from '../../features/auth/AuthContext';

interface SidebarProps {
  isOpen: boolean;
  onClose?: () => void;
}

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  permission: string;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

export const Sidebar: React.FC<SidebarProps> = ({ isOpen, onClose }) => {
  const { hasPermission } = useAuth();

  const navGroups: NavGroup[] = [
    {
      title: '1. Smart Stock & Inventory',
      items: [
        { label: 'Dashboard', to: '/app/dashboard', icon: LayoutDashboard, permission: 'dashboard:view' },
        { label: 'Ingredients', to: '/app/ingredients', icon: Apple, permission: 'inventory:view' },
        { label: 'Inventory Batches', to: '/app/batches', icon: Boxes, permission: 'inventory:view' },
        { label: 'Stock Movements', to: '/app/stock-movements', icon: ArrowLeftRight, permission: 'inventory:view' },
      ],
    },
    {
      title: '2. Community Connect',
      items: [
        { label: 'Collection Operations', to: '/app/community', icon: HandHeart, permission: 'community:view' },
      ],
    },
    {
      title: 'Intelligence & Planning',
      items: [
        { label: 'Intelligence Center', to: '/app/intelligence', icon: Radar, permission: 'intelligence:view' },
        { label: 'Prep Planner', to: '/app/prep-planner', icon: CalendarDays, permission: 'prep:view' },
        { label: 'AI Assistant & Forecast', to: '/app/insights', icon: BrainCircuit, permission: 'intelligence:view' },
      ],
    },
    {
      title: 'Purchasing & Suppliers',
      items: [
        { label: 'Purchasing', to: '/app/purchases', icon: Receipt, permission: 'purchasing:view' },
        { label: 'Receiving Check', to: '/app/receiving', icon: ClipboardCheck, permission: 'receiving:view' },
        { label: 'Spot-Count', to: '/app/spot-counts', icon: ClipboardList, permission: 'spot_count:view' },
        { label: 'Day Close', to: '/app/day-close', icon: Moon, permission: 'day_close:view' },
        { label: 'Suppliers', to: '/app/suppliers', icon: Truck, permission: 'suppliers:view' },
      ],
    },
    {
      title: 'Waste & Sustainability',
      items: [
        { label: 'Waste Tracking', to: '/app/waste', icon: Trash2, permission: 'waste:view' },
        { label: 'Surplus & Recovery', to: '/app/surplus', icon: HeartHandshake, permission: 'surplus:view' },
        { label: 'Sustainability', to: '/app/sustainability', icon: Sprout, permission: 'sustainability:view' },
        { label: 'Alerts & Queue', to: '/app/alerts', icon: AlertTriangle, permission: 'inventory:view' },
      ],
    },
    {
      title: 'Food Safety & Compliance',
      items: [
        { label: 'Safety & Compliance', to: '/app/safety', icon: ShieldCheck, permission: 'safety:view' },
      ],
    },
    {
      title: 'Reports & Administration',
      items: [
        { label: 'Reports & Exports', to: '/app/reports', icon: BarChart3, permission: 'reports:view' },
        { label: 'Staff & Roles', to: '/app/organizations', icon: Building2, permission: 'staff:view' },
        { label: 'Settings', to: '/app/settings', icon: Settings, permission: 'settings:view' },
      ],
    },
  ];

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

        {/* Navigation Links */}
        <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto">
          {navGroups.map((group) => {
            const visibleItems = group.items.filter((item) => hasPermission(item.permission));
            if (visibleItems.length === 0) return null;
            return (
              <div key={group.title} className="space-y-1">
                <div className="px-3 text-[10px] font-bold uppercase tracking-wider text-gray-400">
                  {group.title}
                </div>
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      onClick={onClose}
                      className={({ isActive }) =>
                        clsx(
                          'flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium transition-colors',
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
              </div>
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
