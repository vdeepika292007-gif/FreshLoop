import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Menu,
  LogOut,
  Building,
  User as UserIcon,
  Bell,
  AlertTriangle,
  Calendar,
  Search,
  Plus,
  HandHeart,
} from 'lucide-react';
import { Organization, User } from '../../lib/types';
import { api } from '../../lib/api';
import { useAuth } from '../../features/auth/AuthContext';
import { RESTAURANT_NAV_GROUPS, NGO_NAV_ITEMS, QUICK_ACTIONS } from '../../lib/navigation';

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
  const { hasPermission } = useAuth();
  const navigate = useNavigate();

  const isNgo =
    activeOrg?.organizationType === 'ngo' || activeOrg?.organizationType === 'community_org';

  const [notifOpen, setNotifOpen] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [alertSummary, setAlertSummary] = useState<{
    dateCount: number;
    lowStockCount: number;
    unusualCount: number;
    communityUnread: number;
  }>({ dateCount: 0, lowStockCount: 0, unusualCount: 0, communityUnread: 0 });

  useEffect(() => {
    if (!activeOrg?.id) return;
    const loadAlerts = async () => {
      try {
        if (isNgo) {
          const notifRes = await api.get<{ unreadCount?: number }>('/v1/community/notifications');
          setAlertSummary({
            dateCount: 0,
            lowStockCount: 0,
            unusualCount: 0,
            communityUnread: notifRes.unreadCount || 0,
          });
        } else {
          const [alertsRes, notifRes] = await Promise.allSettled([
            api.get<any>('/v1/alerts'),
            api.get<{ unreadCount?: number }>('/v1/community/notifications'),
          ]);
          const alerts = alertsRes.status === 'fulfilled' ? alertsRes.value : null;
          const notifs = notifRes.status === 'fulfilled' ? notifRes.value : null;
          setAlertSummary({
            dateCount: alerts?.meta?.totalItemsInQueue || 0,
            lowStockCount: alerts?.meta?.totalLowStockAlerts || 0,
            unusualCount: alerts?.meta?.totalUnusualConsumptionAlerts || 0,
            communityUnread: notifs?.unreadCount || 0,
          });
        }
      } catch {
        // Ignore transient badge errors
      }
    };
    loadAlerts();
    window.addEventListener('freshloop:data-updated', loadAlerts);
    return () => window.removeEventListener('freshloop:data-updated', loadAlerts);
  }, [activeOrg?.id, isNgo]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
        setMobileSearchOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
        setMobileSearchOpen(true);
        setTimeout(() => searchInputRef.current?.focus(), 20);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const totalAlerts =
    alertSummary.dateCount +
    alertSummary.lowStockCount +
    alertSummary.unusualCount +
    alertSummary.communityUnread;

  const searchableItems = useMemo(() => {
    if (isNgo) {
      return NGO_NAV_ITEMS.map((item) => ({
        id: item.id,
        label: item.label,
        subtitle: item.secondaryLabel || 'NGO Portal',
        to: item.to,
        keywords: item.keywords || [],
      }));
    }
    return RESTAURANT_NAV_GROUPS.flatMap((group) =>
      group.items
        .filter((item) => !item.permission || hasPermission(item.permission))
        .map((item) => ({
          id: item.id,
          label: item.label,
          subtitle: `${group.title}${item.secondaryLabel ? ` • ${item.secondaryLabel}` : ''}`,
          to: item.to,
          keywords: item.keywords || [],
        }))
    );
  }, [isNgo, hasPermission]);

  const filteredSearch = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return searchableItems.slice(0, 6);
    return searchableItems
      .filter(
        (item) =>
          item.label.toLowerCase().includes(q) ||
          item.subtitle.toLowerCase().includes(q) ||
          item.keywords.some((k) => k.toLowerCase().includes(q))
      )
      .slice(0, 8);
  }, [searchQuery, searchableItems]);

  const availableQuickActions = useMemo(() => {
    const orgType = activeOrg?.organizationType || 'restaurant';
    return QUICK_ACTIONS.filter(
      (a) =>
        a.orgTypes.includes(orgType) &&
        (!a.permission || hasPermission(a.permission))
    );
  }, [activeOrg?.organizationType, hasPermission]);

  return (
    <header className="h-16 bg-white border-b border-gray-200 sticky top-0 z-30 px-4 sm:px-6 flex items-center justify-between gap-3 shadow-xs">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="lg:hidden p-2 rounded-md text-charcoal-700 hover:bg-gray-100 shrink-0"
          aria-label="Toggle Navigation"
        >
          <Menu className="w-5 h-5" />
        </button>

        {/* Organization Switcher */}
        {activeOrg && (
          <div className="flex items-center gap-2 min-w-0">
            <Building className="w-4 h-4 text-forest-600 hidden sm:block shrink-0" />
            <select
              aria-label="Active Organization"
              value={activeOrg.id}
              onChange={(e) => onSelectOrg(e.target.value)}
              className="text-sm font-semibold text-charcoal-800 bg-gray-50 border border-gray-200 rounded-lg py-1.5 px-2.5 max-w-[180px] sm:max-w-xs truncate focus:outline-none focus:ring-2 focus:ring-forest-500"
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

      {/* Global Quick Search */}
      {activeOrg && (
        <div
          ref={searchRef}
          className={`relative flex-1 max-w-md ${
            mobileSearchOpen ? 'block absolute left-3 right-3 top-16 z-50 bg-white p-2 rounded-xl shadow-lg border border-gray-200 md:static md:p-0 md:shadow-none md:border-0 md:bg-transparent' : 'hidden md:block'
          }`}
        >
          <div className="relative">
            <Search className="w-4 h-4 text-charcoal-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="search"
              value={searchQuery}
              onFocus={() => setSearchOpen(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && filteredSearch.length > 0) {
                  navigate(filteredSearch[0].to);
                  setSearchOpen(false);
                  setMobileSearchOpen(false);
                  setSearchQuery('');
                } else if (e.key === 'Escape') {
                  setSearchOpen(false);
                  setMobileSearchOpen(false);
                }
              }}
              placeholder="Jump to page or action (e.g. Count Stock, Bill Snap)..."
              aria-label="Global quick search"
              className="w-full pl-9 pr-14 py-1.5 text-xs bg-gray-50 border border-gray-300 rounded-full text-charcoal-900 placeholder:text-charcoal-400 focus:outline-none focus:ring-2 focus:ring-forest-500 focus:bg-white transition-colors"
            />
            <span className="hidden lg:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono font-semibold text-charcoal-500 bg-gray-100 border border-gray-200 rounded absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
              Ctrl K
            </span>
          </div>

          {searchOpen && (
            <div className="absolute left-0 right-0 mt-1.5 bg-white rounded-xl shadow-lg border border-gray-200 py-1.5 z-50 max-h-80 overflow-y-auto">
              {filteredSearch.length === 0 ? (
                <div className="px-3 py-2 text-xs text-gray-500">No matching pages found.</div>
              ) : (
                filteredSearch.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      navigate(item.to);
                      setSearchOpen(false);
                      setMobileSearchOpen(false);
                      setSearchQuery('');
                    }}
                    className="w-full text-left px-3 py-2 hover:bg-forest-50/60 flex flex-col"
                  >
                    <span className="text-xs font-semibold text-charcoal-900">{item.label}</span>
                    <span className="text-[11px] text-gray-500">{item.subtitle}</span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      )}

      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {activeOrg && (
          <button
            type="button"
            onClick={() => {
              setMobileSearchOpen((prev) => !prev);
              setSearchOpen(true);
              setTimeout(() => searchInputRef.current?.focus(), 20);
            }}
            className="md:hidden p-2 rounded-full text-charcoal-700 hover:bg-gray-100"
            aria-label="Open quick search"
            title="Quick jump search"
          >
            <Search className="w-4 h-4" />
          </button>
        )}
        {/* Contextual + New Quick Action */}
        {activeOrg && availableQuickActions.length > 0 && (
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setNewOpen((p) => !p);
                setNotifOpen(false);
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#231113] text-white hover:bg-[#3A1E21] text-xs font-semibold transition-colors"
              aria-label="Quick New Action"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">New</span>
            </button>

            {newOpen && (
              <div className="absolute right-0 mt-2 w-64 bg-white rounded-xl shadow-lg border border-gray-200 py-1.5 z-50">
                <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-gray-400 border-b border-gray-100">
                  Quick Actions
                </div>
                {availableQuickActions.map((action) => (
                  <button
                    key={action.id}
                    type="button"
                    onClick={() => {
                      setNewOpen(false);
                      navigate(action.to);
                    }}
                    className="w-full text-left px-3 py-2 hover:bg-gray-50 flex flex-col"
                  >
                    <span className="text-xs font-semibold text-charcoal-900">{action.label}</span>
                    <span className="text-[11px] text-gray-500">{action.description}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Notification Centre Bell */}
        {activeOrg && (
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setNotifOpen((prev) => !prev);
                setNewOpen(false);
              }}
              className="relative p-2 text-charcoal-600 hover:text-forest-700 hover:bg-gray-100 rounded-full transition-colors"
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
                  {!isNgo && (
                    <>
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
                    </>
                  )}
                  <div className="flex items-center justify-between text-charcoal-700">
                    <span className="flex items-center gap-1.5">
                      <HandHeart className="w-3.5 h-3.5 text-emerald-600" />
                      Community Notifications
                    </span>
                    <span className="font-mono font-bold">{alertSummary.communityUnread}</span>
                  </div>
                </div>
                <Link
                  to={isNgo ? '/ngo/notifications' : '/app/alerts'}
                  onClick={() => setNotifOpen(false)}
                  className="block w-full text-center text-xs font-semibold text-forest-700 bg-forest-50 hover:bg-forest-100 py-1.5 rounded-lg mt-1"
                >
                  {isNgo ? 'View All Notifications →' : 'Open Alerts & Review Queue →'}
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
            <div className="hidden lg:block text-left">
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
          className="p-2 text-charcoal-500 hover:text-red-600 hover:bg-red-50 rounded-full transition-colors"
          title="Sign out"
          aria-label="Sign out"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
};
