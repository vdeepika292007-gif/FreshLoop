import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { CollectionTimeline, COLLECTION_JOURNEY_STAGES } from '../components/community/CollectionTimeline';
import NgoAvailablePage from '../pages/ngo/NgoAvailablePage';
import StockMovementsPage from '../pages/StockMovementsPage';

const mockUseAuth = vi.fn();
const mockApiGet = vi.fn();
const mockApiPost = vi.fn();

vi.mock('../features/auth/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('../lib/api', () => ({
  api: {
    get: (...args: any[]) => mockApiGet(...args),
    post: (...args: any[]) => mockApiPost(...args),
  },
}));

describe('Phase 10: Connected Timeline, Duplicate NGO Request UX & Stock Movements Clarity', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('CollectionTimeline renders all 11 connected stages and highlights active stage', () => {
    render(
      <CollectionTimeline
        currentStageIndex={7}
        statusLabel="NGO EN ROUTE"
        timeZone="Asia/Kolkata"
      />
    );

    expect(screen.getByTestId('collection-timeline')).toBeInTheDocument();
    expect(screen.getByText(/Stage 8 of 11: NGO En Route/i)).toBeInTheDocument();
    for (const stage of COLLECTION_JOURNEY_STAGES) {
      expect(screen.getAllByText(new RegExp(stage, 'i')).length).toBeGreaterThan(0);
    }
  });

  it('NgoAvailablePage replaces request button with View Request when activeRequest exists', async () => {
    mockUseAuth.mockReturnValue({
      activeOrg: {
        id: 'ngo1',
        name: 'Hope Community Kitchen',
        organizationType: 'ngo',
        verificationStatus: 'verified',
        timezone: 'Asia/Kolkata',
      },
      hasPermission: () => true,
    });

    mockApiGet.mockResolvedValue({
      data: [
        {
          id: 'listing-paneer',
          foodName: 'Paneer Meal Boxes',
          restaurantName: 'Green Valley Bistro',
          foodCategory: 'Cooked Meals',
          quantityAvailable: 20,
          quantityRemaining: 5,
          unit: 'portions',
          availableUntil: new Date(Date.now() + 5 * 3600000).toISOString(),
          pickupLocation: { area: 'Indiranagar', city: 'Bengaluru' },
          storageInfo: 'Hot-held',
          distanceKm: 1.8,
          activeRequest: {
            id: 'req-123',
            status: 'pickup_scheduled',
            requestedQuantity: 15,
            approvedQuantity: 15,
          },
        },
      ],
    });

    render(
      <MemoryRouter>
        <NgoAvailablePage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Paneer Meal Boxes')).toBeInTheDocument();
    });

    expect(screen.getByText('View Request')).toBeInTheDocument();
    expect(screen.queryByText('Accept / Request This Food')).not.toBeInTheDocument();
  });

  it('StockMovementsPage displays plain-English explanation and all 5 movement types', async () => {
    mockUseAuth.mockReturnValue({
      activeOrg: { id: 'org1', name: 'Green Valley Bistro', role: 'owner', timezone: 'Asia/Kolkata' },
      hasPermission: () => true,
    });
    mockApiGet.mockResolvedValue({ data: [], pagination: { totalPages: 1 } });

    render(
      <MemoryRouter>
        <StockMovementsPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(
        screen.getByText(/Stock Movements is the history of every change made to your inventory/i)
      ).toBeInTheDocument();
    });

    expect(screen.getByText('Receive')).toBeInTheDocument();
    expect(screen.getByText('Use')).toBeInTheDocument();
    expect(screen.getByText('Waste')).toBeInTheDocument();
    expect(screen.getByText('Adjust')).toBeInTheDocument();
    expect(screen.getByText('Transfer')).toBeInTheDocument();
  });
});
