import React, { useState } from 'react';
import { Outlet, Navigate } from 'react-router-dom';
import { Info, AlertTriangle } from 'lucide-react';
import { NgoSidebar } from './NgoSidebar';
import { Navbar } from './Navbar';
import { Breadcrumb } from '../ui/Breadcrumb';
import { useAuth } from '../../features/auth/AuthContext';

export const NgoLayout: React.FC = () => {
  const { user, activeOrg, organizations, isLoading, switchOrganization, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="w-10 h-10 border-4 border-emerald-200 border-t-emerald-600 rounded-full animate-spin" />
      </div>
    );
  }

  if (!user) return <Navigate to="/login" replace />;

  const isNgo = activeOrg?.organizationType === 'ngo' || activeOrg?.organizationType === 'community_org';
  if (!isNgo) return <Navigate to="/app/dashboard" replace />;

  const isDemo = activeOrg?.name?.includes('[Sample');

  return (
    <div className="min-h-screen flex bg-[#F7F8FA] text-charcoal-800">
      <NgoSidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <Navbar
          onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
          currentUser={user}
          activeOrg={activeOrg}
          organizations={organizations}
          onSelectOrg={switchOrganization}
          onLogout={logout}
        />

        {isDemo && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 sm:px-6 py-2 flex items-center gap-2 text-xs text-amber-950">
            <Info className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              <strong>Demo NGO Portal (Sample Data):</strong> Viewing synthetic records for <strong>{activeOrg?.name}</strong>.
            </span>
          </div>
        )}

        {activeOrg?.verificationStatus !== 'verified' && (
          <div className="bg-amber-100 border-b border-amber-300 px-4 sm:px-6 py-2.5 flex items-center gap-2 text-xs text-amber-950">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              <strong>Verification Status: {activeOrg?.verificationStatus?.replace(/_/g, ' ').toUpperCase()}.</strong>{' '}
              You can browse listings, but food requests are enabled once an administrator verifies your organisation.
            </span>
          </div>
        )}

        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Breadcrumb isNgo />
          <Outlet />
        </main>
      </div>
    </div>
  );
};
