import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Menu, LogOut, Building, User as UserIcon, Bell, AlertTriangle, Calendar } from 'lucide-react';
import { Organization, User } from '../../lib/types';
import { api } from '../../lib/api';

interface NavbarProps {
  onToggleSidebar: () => void;
  currentUser: User | null;
  activeOrg: Organization | null;
  organizations: Organization[];
  onSelectOrg: (orgId: string) => void;
  onLogout: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  onToggleSidebar,
  currentUser,
  activeOrg,
  organizations,
  onSelectOrg,
  onLogout,
}) => {
  const [notifOpen, setNotifOpen] = useState(false);
  const [alertSummary, setAlertSummary] = useState<{
    dateCount: number;
    lowStockCount: number;
    unusualCount: number;
  }>({ dateCount: 0, lowStockCount: 0, unusualCount: 0 });

  useEffect(() => {
    if (!activeOrg?.id) return;
    const loadAlerts = () => {
      api
        .get<any>('/v1/alerts')
        .then((res) => {
          setAlertSummary({
            dateCount: res.meta?.totalItemsInQueue || 0,
            lowStockCount: res.meta?.totalLowStockAlerts || 0,
            unusualCount: res.meta?.totalUnusualConsumptionAlerts || 0,
          });
        })
        .catch(() => {});
    };
    loadAlerts();
    window.addEventListener('freshloop:data-updated', loadAlerts);
    return () => window.removeEventListener('freshloop:data-updated', loadAlerts);
  }, [activeOrg?.id]);

  const totalAlerts = alertSummary.dateCount + alertSummary.lowStockCount + alertSummary.unusualCount;
  return (
    <header className="h-16 bg-white border-b border-gray-200 sticky top-0 z-30 px-4 sm:px-6 flex items-center justify-between shadow-xs">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="lg:hidden p-2 rounded-md text-charcoal-700 hover:bg-gray-100"
          aria-label="Toggle Navigation"
        >
          <Menu className="w-5 h-5" />
        </button>

        {/* Organization Switcher */}
        {activeOrg && (
          <div className="flex items-center gap-2">
            <Building className="w-4 h-4 text-forest-600 hidden sm:block" />
            <select
              value={activeOrg.id}
              onChange={(e) => onSelectOrg(e.target.value)}
              className="text-sm font-semibold text-charcoal-800 bg-gray-50 border border-gray-200 rounded-md py-1.5 px-2.5 focus:outline-none focus:ring-2 focus:ring-forest-500"
            >
              {organizations.map((org) => (
                <option key={org.id} value={org.id}>
                  {org.name} ({org.role})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div className="flex items-center gap-3 sm:gap-4">
        {/* Notification Centre Bell */}
        {activeOrg && (
          <div className="relative">
            <button
              type="button"
              onClick={() => setNotifOpen((prev) => !prev)}
              className="relative p-2 text-charcoal-600 hover:text-forest-700 hover:bg-gray-100 rounded-md transition-colors"
              aria-label="Notification Centre"
              title="Notifications & Alerts"
            >
              <Bell className="w-4 h-4" />
              {totalAlerts > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-white text-[10px] font-bold flex items-center justify-center">
                  {totalAlerts}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 mt-2 w-72 bg-white rounded-xl shadow-lg border border-gray-200 p-3 z-50">
                <div className="flex items-center justify-between pb-2 border-b border-gray-100">
                  <span className="text-xs font-bold text-charcoal-900">Notification Centre</span>
                  <span className="text-[11px] text-charcoal-500">{totalAlerts} active</span>
                </div>
                <div className="py-2 space-y-2 text-xs">
                  <div className="flex items-center justify-between text-charcoal-700">
                    <span className="flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                      Low-Stock Alerts
                    </span>
                    <span className="font-mono font-bold">{alertSummary.lowStockCount}</span>
                  </div>
                  <div className="flex items-center justify-between text-charcoal-700">
                    <span className="flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-red-600" />
                      Recorded-Date Queue
                    </span>
                    <span className="font-mono font-bold">{alertSummary.dateCount}</span>
                  </div>
                  <div className="flex items-center justify-between text-charcoal-700">
                    <span className="flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-purple-600" />
                      Unusual Consumption
                    </span>
                    <span className="font-mono font-bold">{alertSummary.unusualCount}</span>
                  </div>
                </div>
                <Link
                  to="/app/alerts"
                  onClick={() => setNotifOpen(false)}
                  className="block w-full text-center text-xs font-semibold text-forest-700 bg-forest-50 hover:bg-forest-100 py-1.5 rounded-md mt-1"
                >
                  Open Alerts & Review Queue &rarr;
                </Link>
              </div>
            )}
          </div>
        )}

        {/* User Info */}
        {currentUser && (
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-forest-100 text-forest-700 font-bold text-xs flex items-center justify-center border border-forest-200">
              {currentUser.name ? currentUser.name[0].toUpperCase() : <UserIcon className="w-4 h-4" />}
            </div>
            <div className="hidden md:block text-left">
              <span className="text-xs font-semibold text-charcoal-800 block leading-tight">
                {currentUser.name}
              </span>
              <span className="text-[11px] text-charcoal-500 block leading-tight">
                {currentUser.email}
              </span>
            </div>
          </div>
        )}

        {/* Sign Out Button */}
        <button
          type="button"
          onClick={onLogout}
          className="p-2 text-charcoal-500 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
          title="Sign out"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
};
