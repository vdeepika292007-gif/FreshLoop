import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: Error | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50 p-6">
          <div className="max-w-md w-full bg-white border border-red-200 rounded-xl p-6 shadow-sm space-y-3">
            <h2 className="text-base font-bold text-red-700">Something went wrong rendering this page</h2>
            <p className="text-xs text-charcoal-600 font-mono bg-red-50 p-3 rounded border border-red-100">
              {this.state.error?.message || 'Unknown rendering error'}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 text-xs font-semibold bg-forest-700 text-white rounded-md hover:bg-forest-800"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
import { AuthProvider } from '../features/auth/AuthContext';
import { ToastProvider } from '../components/ui/Toast';
import { AppLayout } from '../components/layout/AppLayout';
import { NgoLayout } from '../components/layout/NgoLayout';
import LandingPage from '../pages/LandingPage';
import LoginPage from '../pages/LoginPage';
import SignupPage from '../pages/SignupPage';
import NgoSignupPage from '../pages/NgoSignupPage';
import DashboardPage from '../pages/DashboardPage';
import IngredientsPage from '../pages/IngredientsPage';
import BatchesPage from '../pages/BatchesPage';
import StockMovementsPage from '../pages/StockMovementsPage';
import WasteEventsPage from '../pages/WasteEventsPage';
import AlertsPage from '../pages/AlertsPage';
import ReportsPage from '../pages/ReportsPage';
import MonthlyPerformancePage from '../pages/MonthlyPerformancePage';
import InsightsPage from '../pages/InsightsPage';
import SettingsPage from '../pages/SettingsPage';
import OrganizationsPage from '../pages/OrganizationsPage';
import PurchasesPage from '../pages/PurchasesPage';
import ReceivingPage from '../pages/ReceivingPage';
import SpotCountPage from '../pages/SpotCountPage';
import DayClosePage from '../pages/DayClosePage';
import IntelligencePage from '../pages/IntelligencePage';
import PrepPlannerPage from '../pages/PrepPlannerPage';
import SuppliersPage from '../pages/SuppliersPage';
import SurplusPage from '../pages/SurplusPage';
import SustainabilityPage from '../pages/SustainabilityPage';
import SafetyPage from '../pages/SafetyPage';
import CommunityConnectPage from '../pages/CommunityConnectPage';
import CollectionTrackingPage from '../pages/CollectionTrackingPage';
import NgoDashboardPage from '../pages/ngo/NgoDashboardPage';
import NgoAvailablePage from '../pages/ngo/NgoAvailablePage';
import NgoNotificationsPage from '../pages/ngo/NgoNotificationsPage';
import NgoRequestsPage from '../pages/ngo/NgoRequestsPage';
import NgoPickupsPage from '../pages/ngo/NgoPickupsPage';
import NgoHistoryPage from '../pages/ngo/NgoHistoryPage';
import NgoDistributionsPage from '../pages/ngo/NgoDistributionsPage';
import NgoProfilePage from '../pages/ngo/NgoProfilePage';
import NotFoundPage from '../pages/NotFoundPage';

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
      <Routes>
        {/* Public Routes */}
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />
        <Route path="/ngo-signup" element={<NgoSignupPage />} />

        {/* Protected App Routes inside Main Shell */}
        <Route path="/app" element={<AppLayout />}>
          <Route index element={<Navigate to="/app/dashboard" replace />} />
          <Route path="dashboard" element={<DashboardPage />} />
          <Route path="ingredients" element={<IngredientsPage />} />
          <Route path="batches" element={<BatchesPage />} />
          <Route path="stock-movements" element={<StockMovementsPage />} />
          <Route path="purchases" element={<PurchasesPage />} />
          <Route path="receiving" element={<ReceivingPage />} />
          <Route path="spot-counts" element={<SpotCountPage />} />
          <Route path="day-close" element={<DayClosePage />} />
          <Route path="suppliers" element={<SuppliersPage />} />
          <Route path="intelligence" element={<IntelligencePage />} />
          <Route path="prep-planner" element={<PrepPlannerPage />} />
          <Route path="surplus" element={<SurplusPage />} />
          <Route path="sustainability" element={<SustainabilityPage />} />
          <Route path="safety" element={<SafetyPage />} />
          <Route path="community" element={<CommunityConnectPage />} />
          <Route path="community/collections/:id" element={<CollectionTrackingPage />} />
          <Route path="waste" element={<WasteEventsPage />} />
          <Route path="alerts" element={<AlertsPage />} />
          <Route path="reports" element={<ReportsPage />} />
          <Route path="reports/monthly" element={<MonthlyPerformancePage />} />
          <Route path="insights" element={<InsightsPage />} />
          <Route path="organizations" element={<OrganizationsPage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>

        {/* Protected NGO Community Portal Routes */}
        <Route path="/ngo" element={<NgoLayout />}>
          <Route index element={<Navigate to="/ngo/dashboard" replace />} />
          <Route path="dashboard" element={<NgoDashboardPage />} />
          <Route path="available" element={<NgoAvailablePage />} />
          <Route path="notifications" element={<NgoNotificationsPage />} />
          <Route path="requests" element={<NgoRequestsPage />} />
          <Route path="pickups" element={<NgoPickupsPage />} />
          <Route path="collections/:id" element={<CollectionTrackingPage />} />
          <Route path="history" element={<NgoHistoryPage />} />
          <Route path="distributions" element={<NgoDistributionsPage />} />
          <Route path="profile" element={<NgoProfilePage />} />
        </Route>

        {/* 404 Catch-All */}
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
