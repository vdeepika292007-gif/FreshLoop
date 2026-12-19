import React, { useState } from 'react';
import { Outlet, Navigate } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Navbar } from './Navbar';
import { Breadcrumb } from '../ui/Breadcrumb';
import { useAuth } from '../../features/auth/AuthContext';

export const AppLayout: React.FC = () => {
  const { user, activeOrg, organizations, isLoading, switchOrganization, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);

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

        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Breadcrumb />
          <Outlet />
        </main>
      </div>
    </div>
  );
};
