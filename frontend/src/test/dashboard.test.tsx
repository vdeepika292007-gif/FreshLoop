import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import DashboardPage from '../pages/DashboardPage';

const mockUseAuth = vi.fn();
const mockApiGet = vi.fn();
const mockApiPatch = vi.fn();

vi.mock('../features/auth/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('../lib/api', () => ({
  api: {
    get: (...args: any[]) => mockApiGet(...args),
    patch: (...args: any[]) => mockApiPatch(...args),
    post: vi.fn(),
  },
}));

describe('Phase 3: Action-Oriented Dashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders First-Time Setup Checklist for a brand-new organisation with no data', async () => {
    mockUseAuth.mockReturnValue({
      user: { id: 'u1', name: 'Chef Aarav' },
      activeOrg: { id: 'org1', name: 'New Kitchen', organizationType: 'restaurant', role: 'owner', timezone: 'Asia/Kolkata' },
      hasPermission: () => true,
    });

    mockApiGet.mockImplementation((url: string) => {
      if (url.startsWith('/v1/dashboard/metrics')) {
        return Promise.resolve({
          data: {
            isDemo: false,
            branches: [],
            scopeLabel: 'All Branches',
            dayCloseTodayStatus: 'pending',
            activeBatchesCount: 0,
            totalIngredientsCount: 0,
            recentMovements: [],
            needsAttention: [],
            kpis: {
              weeklyWasteCost: { value: 0, eventsCount: 0, hasComparison: false, definition: 'Sum of waste cost (7d).' },
              portionsRecovered: { value: 0, completedCount: 0 },
              stockAlerts: { value: 0, lowStockCount: 0, expiringCount: 0 },
              daysClosedThisMonth: { value: 0, todayStatus: 'pending' },
            },
            setupChecklist: {
              completedCount: 0,
              totalCount: 6,
              isComplete: false,
              steps: [
                { id: 'branch', label: 'Set up your organisation & branch', completed: false, to: '/app/organizations', actionLabel: 'Manage Branches' },
                { id: 'ingredients', label: 'Add your first ingredients', completed: false, to: '/app/ingredients', actionLabel: 'Add Ingredients' },
              ],
            },
          },
        });
      }
      return Promise.resolve({ data: [] });
    });

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Getting Started Checklist')).toBeInTheDocument();
    });
    expect(screen.getByText(/0 of 6 steps completed/)).toBeInTheDocument();
    expect(screen.getByText('Nothing urgent right now')).toBeInTheDocument();
    expect(screen.getByText('No records (7d)')).toBeInTheDocument();
  });

  it('renders Needs Attention, Today’s 3 Priorities, Quick Actions, KPIs, and branch switcher for populated org', async () => {
    mockUseAuth.mockReturnValue({
      user: { id: 'u1', name: 'Chef Aarav' },
      activeOrg: { id: 'org1', name: 'Green Valley Bistro', organizationType: 'restaurant', role: 'owner', timezone: 'Asia/Kolkata' },
      hasPermission: () => true,
    });

    mockApiGet.mockImplementation((url: string) => {
      if (url.startsWith('/v1/dashboard/metrics')) {
        return Promise.resolve({
          data: {
            isDemo: true,
            branches: [{ id: 'b1', name: 'Indiranagar Main' }, { id: 'b2', name: 'Koramangala' }],
            scopeLabel: url.includes('branchId=b1') ? 'Indiranagar Main' : 'All Branches',
            dayCloseTodayStatus: 'pending',
            activeBatchesCount: 25,
            totalIngredientsCount: 20,
            recentMovements: [{ id: 'm1' }],
            needsAttention: [
              {
                id: 'ngo-requests',
                title: '1 NGO food request awaiting approval',
                description: 'Review requested quantities.',
                category: 'community',
                severity: 'high',
                to: '/app/community',
                actionLabel: 'Review Requests',
                count: 1,
              },
            ],
            kpis: {
              weeklyWasteCost: { value: 1250, eventsCount: 3, previousValue: 1500, hasComparison: true, definition: '7d waste' },
              portionsRecovered: { value: 45, completedCount: 2 },
              stockAlerts: { value: 4, lowStockCount: 2, expiringCount: 2 },
              daysClosedThisMonth: { value: 10, todayStatus: 'pending' },
            },
            setupChecklist: { completedCount: 6, totalCount: 6, isComplete: true, steps: [] },
            communitySummary: { availableListingsCount: 2, activePickupsCount: 1, verifiedNgoCount: 2 },
          },
        });
      }
      if (url === '/v1/intelligence/moves') {
        return Promise.resolve({
          data: [
            {
              id: 'mv1',
              title: 'Check Tomato price spike (+35%)',
              reason: 'Recent purchase exceeded median.',
              evidenceSummary: '3 recent bills',
              priority: 'high',
              actionLink: '/app/intelligence',
            },
          ],
        });
      }
      return Promise.resolve({ data: [] });
    });

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('1 NGO food request awaiting approval')).toBeInTheDocument();
    });
    expect(screen.getByText('Check Tomato price spike (+35%)')).toBeInTheDocument();
    expect(screen.getByText('Sample Demo Data')).toBeInTheDocument();
    expect(screen.getByText('Add Stock')).toBeInTheDocument();
    expect(screen.getByText('Count Stock')).toBeInTheDocument();

    // Branch switch triggers branch-scoped API call
    fireEvent.change(screen.getByLabelText('Select Branch'), { target: { value: 'b1' } });
    await waitFor(() => {
      expect(mockApiGet).toHaveBeenCalledWith('/v1/dashboard/metrics?branchId=b1');
    });
  });

  it('hides financial waste cost and purchasing actions for kitchen staff without financial permissions', async () => {
    const staffPerms = new Set(['dashboard:view', 'inventory:view', 'waste:view', 'waste:log', 'day_close:draft']);
    mockUseAuth.mockReturnValue({
      user: { id: 'u2', name: 'Rohan' },
      activeOrg: { id: 'org1', name: 'Green Valley Bistro', organizationType: 'restaurant', role: 'staff', timezone: 'Asia/Kolkata' },
      hasPermission: (p: string) => staffPerms.has(p),
    });

    mockApiGet.mockResolvedValue({
      data: {
        isDemo: false,
        branches: [],
        scopeLabel: 'All Branches',
        dayCloseTodayStatus: 'pending',
        activeBatchesCount: 5,
        totalIngredientsCount: 5,
        recentMovements: [{ id: 'm1' }],
        needsAttention: [],
        kpis: {
          weeklyWasteCost: { value: 950, eventsCount: 2, hasComparison: false, definition: '7d waste' },
          portionsRecovered: { value: 0, completedCount: 0 },
          stockAlerts: { value: 1, lowStockCount: 1, expiringCount: 0 },
          daysClosedThisMonth: { value: 4, todayStatus: 'pending' },
        },
        setupChecklist: { completedCount: 6, totalCount: 6, isComplete: true, steps: [] },
      },
    });

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('2 waste logs')).toBeInTheDocument();
    });
    expect(screen.queryByText(/₹950/)).not.toBeInTheDocument();
    expect(screen.queryByText('Add Stock')).not.toBeInTheDocument();
    expect(screen.getByText('Record Waste')).toBeInTheDocument();
  });

  it('renders clear error message when dashboard API fails', async () => {
    mockUseAuth.mockReturnValue({
      user: { id: 'u1', name: 'Chef Aarav' },
      activeOrg: { id: 'org1', name: 'Green Valley Bistro', organizationType: 'restaurant', role: 'owner' },
      hasPermission: () => true,
    });
    mockApiGet.mockRejectedValue(new Error('Network timeout'));

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Network timeout')).toBeInTheDocument();
    });
  });
});
