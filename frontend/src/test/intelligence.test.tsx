import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import IntelligencePage from '../pages/IntelligencePage';

const mockUseAuth = vi.fn();
const mockApiGet = vi.fn();

vi.mock('../features/auth/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('../lib/api', () => ({
  api: {
    get: (...args: any[]) => mockApiGet(...args),
    patch: vi.fn().mockResolvedValue({}),
  },
}));

describe('Phase 9: Smart Operations & AI Intelligence UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({
      activeOrg: { id: 'org1', name: 'Green Valley Bistro', currency: 'INR', role: 'owner' },
      hasPermission: () => true,
    });
  });

  it('renders plain-English intelligence tabs, stock/purchasing predictions, waste confidence & surplus safety notice', async () => {
    mockApiGet.mockImplementation((url: string) => {
      if (url === '/v1/intelligence/moves') {
        return Promise.resolve({
          data: [
            {
              id: 'm1',
              priority: 'high',
              confidence: 'high',
              actionTitle: 'Review Paneer batch expiring tomorrow',
              reason: '5 kg remaining in Cold Room',
              link: '/app/alerts',
              evidence: [{ label: 'Batch P-01' }],
            },
          ],
        });
      }
      if (url === '/v1/intelligence/leak-radar') return Promise.resolve({ data: { findings: [], missingData: [] } });
      if (url === '/v1/intelligence/price-spikes') return Promise.resolve({ data: [] });
      if (url.startsWith('/v1/intelligence/smart-ops')) {
        return Promise.resolve({
          data: {
            scope: { branchId: null, scopeLabel: 'All Branches (Organisation-Wide)', note: 'Recorded data only.' },
            inventoryIntelligence: {
              lowStockPredictions: [
                {
                  ingredientId: 'i1',
                  ingredientName: 'Milk',
                  unit: 'liters',
                  currentOnHand: 4,
                  minStockLevel: 10,
                  confidence: 'moderate',
                  explanation: 'On-hand (4 liters) may cover ~2 days.',
                  suggestedAction: 'Review stock',
                  link: '/app/purchases',
                },
              ],
              expiryRisks: [],
              unusualMovements: [],
            },
            purchaseRecommendations: [
              {
                ingredientId: 'i1',
                ingredientName: 'Milk',
                action: 'replenish',
                currentOnHand: 4,
                minStockLevel: 10,
                unit: 'liters',
                suggestedReviewQty: 16,
                confidence: 'moderate',
                basis: 'Below target buffer.',
                link: '/app/purchases',
              },
            ],
            wasteIntelligence: {
              status: 'not_enough_data',
              confidence: 'not_enough_data',
              current30dCost: 0,
              prior30dCost: null,
              projectedNext7dCost: null,
              whatPredicted: 'Not enough data yet to project weekly waste.',
              whyPredicted: 'At least 4 recorded waste events over the last 30 days are needed.',
              limitations: 'Simple run-rate estimate only.',
              suggestedAction: 'Continue logging waste events.',
            },
            surplusSuggestions: [
              {
                batchId: 'b1',
                batchNumber: 'B-09',
                ingredientName: 'Paneer',
                quantity: 5,
                unit: 'kg',
                daysUntilDate: 1,
                explanation: '5 kg of Paneer (B-09) is within 1 day(s) of its recorded date.',
                safetyNotice: 'Operator must verify food safety and storage eligibility before publishing.',
                link: '/app/community',
              },
            ],
          },
        });
      }
      return Promise.resolve({ data: [] });
    });

    render(
      <MemoryRouter>
        <IntelligencePage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Review Paneer batch expiring tomorrow')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Stock & Purchasing/i }));
    expect(screen.getByText('Low-Stock & Run-Out Predictions')).toBeInTheDocument();
    expect(screen.getByText('Review +16 liters')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Waste Prediction/i }));
    expect(screen.getByText('Not enough data yet to project weekly waste.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Surplus Suggestions/i }));
    expect(screen.getByText(/FreshLoop never auto-publishes surplus/i)).toBeInTheDocument();
  });
});
