import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import MonthlyPerformancePage from '../pages/MonthlyPerformancePage';

const mockGet = vi.fn();

vi.mock('../lib/api', () => ({
  api: {
    get: (...args: any[]) => mockGet(...args),
    post: vi.fn(),
    delete: vi.fn(),
  },
  downloadAuthorizedFile: vi.fn(),
}));

vi.mock('../features/auth/AuthContext', () => ({
  useAuth: () => ({
    activeOrg: {
      id: 'org1',
      name: 'Green Valley Bistro',
      role: 'owner',
      organizationType: 'restaurant',
    },
    hasPermission: () => true,
  }),
}));

// Mock Recharts ResponsiveContainer for jsdom
vi.mock('recharts', async () => {
  const actual: any = await vi.importActual('recharts');
  return {
    ...actual,
    ResponsiveContainer: ({ children }: any) => (
      <div style={{ width: 600, height: 300 }}>{children}</div>
    ),
  };
});

describe('Premium Business Intelligence & Analytics Dashboard', () => {
  beforeEach(() => {
    mockGet.mockReset();
  });

  it('renders 6 KPI cards, date filters, and all analytics sections with real backend data', async () => {
    mockGet.mockImplementation((url: string) => {
      if (url.startsWith('/v1/branches')) {
        return Promise.resolve({ data: [{ id: 'b1', name: 'Indiranagar' }] });
      }
      if (url.startsWith('/v1/reports/bi-dashboard')) {
        return Promise.resolve({
          data: {
            organizationName: 'Green Valley Bistro',
            branchName: 'All Branches',
            period: {
              preset: 'last_3_months',
              label: 'Last 3 Months',
              startDateStr: '2026-10-01',
              endDateStr: '2026-12-19',
              isIncompletePeriod: true,
            },
            kpis: {
              totalRevenue: { value: 450000, changePct: 12.5 },
              totalExpenses: { value: 210000, changePct: -4.2, purchasingSpend: 150000, operatingExpenses: 60000 },
              estimatedNetProfit: { value: 240000, changePct: 21.0, isEstimate: true },
              totalPurchasingSpend: { value: 150000, changePct: -2.0, purchaseCount: 8 },
              totalWasteCost: { value: 12500, changePct: -15.0, eventCount: 6, isEstimate: true },
              currentInventoryValue: { value: 84000, activeBatchCount: 18, lowStockCount: 2, expiringSoonCount: 3 },
            },
            monthlyTrends: [
              { month: '2026-10', monthLabel: 'Oct 2026', revenue: 140000, totalExpenses: 70000, estimatedProfitLoss: 70000, wasteCost: 4500, wasteQuantity: 12, surplusPublishedQty: 20, surplusCollectedQty: 15 },
              { month: '2026-11', monthLabel: 'Nov 2026', revenue: 150000, totalExpenses: 72000, estimatedProfitLoss: 78000, wasteCost: 4200, wasteQuantity: 11, surplusPublishedQty: 25, surplusCollectedQty: 20 },
              { month: '2026-12', monthLabel: 'Dec 2026', revenue: 160000, totalExpenses: 68000, estimatedProfitLoss: 92000, wasteCost: 3800, wasteQuantity: 9, surplusPublishedQty: 30, surplusCollectedQty: 24 },
            ],
            purchasingBySupplier: [
              { supplierName: 'FreshFarms Co', totalSpend: 100000, sharePct: 66.7, invoiceCount: 5 },
              { supplierName: 'Unassigned', totalSpend: 50000, sharePct: 33.3, invoiceCount: 3 },
            ],
            wasteAnalytics: {
              byCategory: [{ reason: 'Expiry', totalQuantity: 18, totalCost: 7000, eventCount: 4, sharePct: 56 }],
              topWastedIngredients: [{ ingredientName: 'Tomatoes', unit: 'kg', totalQuantity: 15, totalCost: 3000 }],
              monthlyTrend: [
                { month: '2026-11', monthLabel: 'Nov 2026', wasteCost: 4200, wasteQuantity: 11 },
                { month: '2026-12', monthLabel: 'Dec 2026', wasteCost: 3800, wasteQuantity: 9 },
              ],
            },
            inventoryAnalytics: {
              currentInventoryValue: 84000,
              activeBatchCount: 18,
              lowStockCount: 2,
              expiringSoonCount: 3,
              stockMovements: [
                { type: 'receive', label: 'Received', totalQuantity: 120, eventCount: 10 },
                { type: 'use', label: 'Used', totalQuantity: 95, eventCount: 25 },
              ],
              topUsedIngredients: [{ ingredientName: 'Basmati Rice', unit: 'kg', totalUsedQuantity: 45 }],
              historicalInventoryNote: 'Live balance note.',
            },
            sustainabilityAnalytics: {
              surplusListedQty: 75,
              surplusListingsCount: 4,
              surplusCollectedQty: 59,
              collectionsCompletedCount: 3,
              surplusRemainingQty: 16,
              collectionRatePct: 78.7,
              monthlyTrend: [{ month: '2026-12', monthLabel: 'Dec 2026', listedQty: 30, collectedQty: 24 }],
              methodologyNote: 'Verified collections only.',
            },
            dataQuality: { hasRevenue: true, hasPurchases: true, missingInformation: [] },
          },
        });
      }
      return Promise.resolve({
        data: {
          month: '2026-12',
          current: { operatingExpenses: { entries: [] } },
          insights: [],
        },
      });
    });

    render(
      <MemoryRouter>
        <MonthlyPerformancePage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Business Intelligence & Performance Analytics')).toBeInTheDocument();
    });

    // 6 KPI cards & date filters
    expect(screen.getByText('Total Revenue')).toBeInTheDocument();
    expect(screen.getByText('Total Expenses')).toBeInTheDocument();
    expect(screen.getByText('Est. Net Profit/Loss')).toBeInTheDocument();
    expect(screen.getByText('Purchasing Spend')).toBeInTheDocument();
    expect(screen.getByText('Food Waste Cost')).toBeInTheDocument();
    expect(screen.getByText('Inventory Value')).toBeInTheDocument();

    expect(screen.getByText('This Month')).toBeInTheDocument();
    expect(screen.getByText('Last 6 Months')).toBeInTheDocument();
    expect(screen.getByText('Custom Range')).toBeInTheDocument();

    // Section titles
    expect(screen.getByText('Financial Performance Analytics')).toBeInTheDocument();
    expect(screen.getByText('Food Wastage Analytics')).toBeInTheDocument();
    expect(screen.getByText('Inventory Intelligence & Stock Movements')).toBeInTheDocument();
    expect(screen.getByText('Sustainability & Surplus Food Redistribution')).toBeInTheDocument();

    // Clicking Custom Range shows custom date inputs
    fireEvent.click(screen.getByText('Custom Range'));
    expect(screen.getByLabelText('Custom Start Date')).toBeInTheDocument();
    expect(screen.getByLabelText('Custom End Date')).toBeInTheDocument();
  });

  it('shows clear empty states when no historical data exists', async () => {
    mockGet.mockImplementation((url: string) => {
      if (url.startsWith('/v1/branches')) return Promise.resolve({ data: [] });
      if (url.startsWith('/v1/reports/bi-dashboard')) {
        return Promise.resolve({
          data: {
            organizationName: 'New Kitchen',
            branchName: 'All Branches',
            period: { preset: 'this_month', label: 'This Month', startDateStr: '2026-12-01', endDateStr: '2026-12-19', isIncompletePeriod: true },
            kpis: {
              totalRevenue: { value: 0, changePct: null },
              totalExpenses: { value: 0, changePct: null },
              estimatedNetProfit: { value: null, changePct: null, isEstimate: true },
              totalPurchasingSpend: { value: 0, changePct: null, purchaseCount: 0 },
              totalWasteCost: { value: 0, changePct: null, eventCount: 0, isEstimate: true },
              currentInventoryValue: { value: 0, activeBatchCount: 0, lowStockCount: 0, expiringSoonCount: 0 },
            },
            monthlyTrends: [{ month: '2026-12', monthLabel: 'Dec 2026', revenue: 0, totalExpenses: 0, purchasingSpend: 0, estimatedProfitLoss: 0, wasteCost: 0, wasteQuantity: 0 }],
            purchasingBySupplier: [],
            wasteAnalytics: { byCategory: [], topWastedIngredients: [], monthlyTrend: [] },
            inventoryAnalytics: {
              currentInventoryValue: 0,
              activeBatchCount: 0,
              lowStockCount: 0,
              expiringSoonCount: 0,
              stockMovements: [],
              topUsedIngredients: [],
              historicalInventoryNote: 'No snapshots.',
            },
            sustainabilityAnalytics: {
              surplusListedQty: 0,
              surplusListingsCount: 0,
              surplusCollectedQty: 0,
              collectionsCompletedCount: 0,
              surplusRemainingQty: 0,
              collectionRatePct: null,
              monthlyTrend: [],
              methodologyNote: 'Verified only.',
            },
            dataQuality: { hasRevenue: false, hasPurchases: false, missingInformation: ['No sales records found.'] },
          },
        });
      }
      return Promise.resolve({ data: { month: '2026-12', current: { operatingExpenses: { entries: [] } }, insights: [] } });
    });

    render(
      <MemoryRouter>
        <MonthlyPerformancePage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText('No sufficient historical data available for this chart yet.').length).toBeGreaterThanOrEqual(2);
    });
  });
});
