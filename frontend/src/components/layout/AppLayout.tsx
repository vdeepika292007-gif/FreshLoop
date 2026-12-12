import React, { useState } from 'react';
import { Outlet, Navigate } from 'react-router-dom';
import { Info, RotateCcw } from 'lucide-react';
import { Sidebar } from './Sidebar';
import { Navbar } from './Navbar';
import { Breadcrumb } from '../ui/Breadcrumb';
import { useAuth } from '../../features/auth/AuthContext';
import { api } from '../../lib/api';

export const AppLayout: React.FC = () => {
  const { user, activeOrg, organizations, isLoading, switchOrganization, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [resettingDemo, setResettingDemo] = useState(false);

  const isDemoWorkspace =
    activeOrg?.slug === 'green-valley-bistro-demo' ||
    activeOrg?.name?.includes('[Sample');

  const handleResetDemoWorkspace = async () => {
    if (!activeOrg?.id || !isDemoWorkspace) return;
    const confirmed = window.confirm(
      `Reset all sample data in "${activeOrg.name}" back to the original 20-ingredient demo dataset?\n\nYour real workspaces and other registered users will not be affected.`
    );
    if (!confirmed) return;

    setResettingDemo(true);
    try {
      await api.post(`/v1/organizations/${activeOrg.id}/seed-demo`, {});
      window.dispatchEvent(new Event('freshloop:data-updated'));
      window.location.reload();
    } catch (err: any) {
      alert(err?.message || 'Failed to reset demo workspace.');
      setResettingDemo(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-forest-200 border-t-forest-600 rounded-full animate-spin"></div>
          <span className="text-xs font-semibold text-charcoal-600 tracking-wide uppercase">
            Loading FreshLoop...
          </span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (activeOrg?.organizationType === 'ngo' || activeOrg?.organizationType === 'community_org') {
    return <Navigate to="/ngo/dashboard" replace />;
  }

  return (
    <div className="min-h-screen flex bg-[#F7F8FA] text-charcoal-800">
      {/* Desktop & Mobile Sidebar */}
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <Navbar
          onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
          currentUser={user}
          activeOrg={activeOrg}
          organizations={organizations}
          onSelectOrg={switchOrganization}
          onLogout={logout}
        />

        {isDemoWorkspace && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950">
            <div className="flex items-center gap-2">
              <Info className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                <strong>Demo Mode (Sample Data):</strong> Viewing synthetic records for <strong>{activeOrg?.name}</strong>. Real user workspaces are completely isolated.
              </span>
            </div>
            {(activeOrg?.role === 'owner' || activeOrg?.role === 'admin') && (
              <button
                type="button"
                onClick={handleResetDemoWorkspace}
                disabled={resettingDemo}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white border border-amber-300 text-amber-900 font-semibold hover:bg-amber-100 disabled:opacity-50"
              >
                <RotateCcw className="w-3 h-3" />
                {resettingDemo ? 'Resetting...' : 'Reset Demo Data'}
              </button>
            )}
          </div>
        )}

        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Breadcrumb />
          <Outlet />
        </main>
      </div>
    </div>
  );
};
