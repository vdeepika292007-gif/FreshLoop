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
  Leaf
} from 'lucide-react';
import { clsx } from 'clsx';

interface SidebarProps {
  isOpen: boolean;
  onClose?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ isOpen, onClose }) => {
  const navItems = [
    { label: 'Dashboard', to: '/app/dashboard', icon: LayoutDashboard },
    { label: 'Ingredients', to: '/app/ingredients', icon: Apple },
    { label: 'Inventory Batches', to: '/app/batches', icon: Boxes },
    { label: 'Stock Movements', to: '/app/stock-movements', icon: ArrowLeftRight },
    { label: 'Waste Tracking', to: '/app/waste', icon: Trash2 },
    { label: 'Alerts & Notifications', to: '/app/alerts', icon: AlertTriangle },
    { label: 'Reports & Exports', to: '/app/reports', icon: BarChart3 },
    { label: 'AI Assistant & Forecast', to: '/app/insights', icon: BrainCircuit },
    { label: 'Organization & Team', to: '/app/organizations', icon: Building2 },
    { label: 'Settings & Security', to: '/app/settings', icon: Settings },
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
          'fixed top-0 bottom-0 left-0 z-50 w-64 bg-forest-900 text-white flex flex-col transition-transform duration-200 ease-in-out border-r border-forest-800 lg:translate-x-0 lg:static',
          isOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        {/* Brand Header */}
        <div className="h-16 px-6 flex items-center gap-3 border-b border-forest-800">
          <div className="w-9 h-9 rounded-lg bg-forest-700/80 flex items-center justify-center text-forest-200 shadow-inner">
            <Leaf className="w-5 h-5 text-emerald-400" />
          </div>
          <div>
            <span className="font-bold text-lg tracking-tight text-white block">FreshLoop</span>
            <span className="text-[10px] uppercase font-semibold tracking-wider text-forest-300 block -mt-1">
              Food Intelligence
            </span>
          </div>
        </div>

        {/* Navigation Links */}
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
                    'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-forest-700/70 text-white font-semibold shadow-sm'
                      : 'text-forest-200/80 hover:bg-forest-800/60 hover:text-white'
                  )
                }
              >
                <Icon className="w-4 h-4 flex-shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        {/* Food Safety Policy Banner */}
        <div className="p-3 mx-3 mb-4 rounded-lg bg-forest-800/80 border border-forest-700/60 text-xs text-forest-200">
          <div className="flex items-center gap-1.5 font-semibold text-emerald-400 mb-1">
            <ShieldCheck className="w-4 h-4" />
            <span>Food Safety Guard</span>
          </div>
          <p className="text-[11px] leading-tight text-forest-300">
            Advisory records only. Expiry & food handling decisions remain with qualified operators.
          </p>
        </div>
      </aside>
    </>
  );
};
