import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import NgoAvailablePage from '../pages/ngo/NgoAvailablePage';
import NgoNotificationsPage from '../pages/ngo/NgoNotificationsPage';
import NgoHistoryPage from '../pages/ngo/NgoHistoryPage';
import { CollectionMap } from '../components/community/CollectionMap';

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
    patch: vi.fn().mockResolvedValue({}),
  },
}));

describe('Phase 5: Community Connect & NGO Portal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('NgoAvailablePage filters listings and opens guided 2-step Request modal for verified NGO', async () => {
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
          id: 'l1',
          foodName: 'Vegetable Pulao',
          restaurantName: 'Green Valley Bistro',
          quantityRemaining: 30,
          unit: 'portions',
          pickupLocation: { city: 'Bengaluru', area: 'Indiranagar' },
          distanceKm: 2.1,
          availableUntil: new Date(Date.now() + 3600000).toISOString(),
          storageInfo: 'Hot-held > 63C',
        },
      ],
    });

    render(
      <MemoryRouter>
        <NgoAvailablePage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Vegetable Pulao')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Accept / Request This Food' }));
    expect(screen.getByText('Quantity & Pickup')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Review Request' }));
    expect(screen.getByText(/food is reserved only once they approve/i)).toBeInTheDocument();
  });

  it('NgoAvailablePage disables requests for unverified NGO', async () => {
    mockUseAuth.mockReturnValue({
      activeOrg: {
        id: 'ngo2',
        name: 'Pending Trust',
        organizationType: 'ngo',
        verificationStatus: 'pending_verification',
        timezone: 'Asia/Kolkata',
      },
      hasPermission: () => true,
    });

    mockApiGet.mockResolvedValue({
      data: [
        {
          id: 'l1',
          foodName: 'Vegetable Pulao',
          restaurantName: 'Green Valley Bistro',
          quantityRemaining: 30,
          unit: 'portions',
          pickupLocation: { city: 'Bengaluru' },
          distanceKm: null,
          availableUntil: new Date(Date.now() + 3600000).toISOString(),
          storageInfo: 'Hot-held',
        },
      ],
    });

    render(
      <MemoryRouter>
        <NgoAvailablePage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Verification Required to Request' })).toBeDisabled();
    });
  });

  it('NgoNotificationsPage renders actionable navigation links and NgoHistoryPage renders tabs', async () => {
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
          id: 'n1',
          title: 'Request approved: Vegetable Pulao',
          message: 'Green Valley Bistro approved 20 portions.',
          relatedType: 'CommunityRequest',
          relatedId: 'req123',
          isRead: false,
          createdAt: new Date().toISOString(),
        },
      ],
    });

    render(
      <MemoryRouter>
        <NgoNotificationsPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Request approved: Vegetable Pulao')).toBeInTheDocument();
    });
    expect(screen.getByRole('link', { name: /Open/i })).toHaveAttribute('href', '/ngo/collections/req123');

    mockApiGet.mockResolvedValue({ data: [] });
    render(
      <MemoryRouter>
        <NgoHistoryPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Collections/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Distribution Records/i })).toBeInTheDocument();
    });
  });

  it('CollectionMap shows straight-line distance, stale indicator, and missing-location fallback', () => {
    const { rerender } = render(
      <CollectionMap
        restaurantName="Green Valley Bistro"
        ngoName="Hope Kitchen"
        pickupLocation={{ address: '42 Rd', city: 'Bengaluru', coordinates: { lat: 12.9716, lng: 77.6412 } }}
        ngoDestination={{ city: 'Bengaluru', address: 'Indiranagar' }}
        locationFreshness="stale"
        tracking={{
          isLocationSharingActive: true,
          latestLocation: { lat: 12.9784, lng: 77.6408, accuracyMeters: 15, updatedAt: new Date().toISOString() },
          distanceToRestaurantKm: 0.8,
        }}
        currentStatus="en_route"
      />
    );
    expect(screen.getByText(/~0\.8 km straight-line/i)).toBeInTheDocument();
    expect(screen.getByText(/Stale > 10m/i)).toBeInTheDocument();
    expect(screen.getByText(/NGO Destination Area:/i)).toBeInTheDocument();

    rerender(
      <CollectionMap
        restaurantName="Green Valley Bistro"
        ngoName="Hope Kitchen"
        pickupLocation={{ address: '42 Rd', city: 'Bengaluru' }}
        tracking={{ isLocationSharingActive: false }}
        currentStatus="pickup_scheduled"
      />
    );
    expect(screen.getByText(/Location unavailable/i)).toBeInTheDocument();
  });

  it('CollectionMap renders Mapbox road distance, ETA, and SVG polyline fallback when WebGL is unavailable', () => {
    const { container } = render(
      <CollectionMap
        restaurantName="Green Valley Bistro"
        ngoName="Hope Kitchen"
        pickupLocation={{ address: '42 Rd', city: 'Bengaluru', coordinates: { lat: 12.9716, lng: 77.6412 } }}
        mapboxToken="pk.test_token_for_jsdom_fallback"
        routeInfo={{
          provider: 'mapbox',
          available: true,
          distanceKm: 2.4,
          estimatedMinutes: 8,
          isApproximate: true,
          trafficAware: false,
          polyline: [
            [12.9784, 77.6408],
            [12.975, 77.641],
            [12.9716, 77.6412],
          ],
        }}
        tracking={{
          isLocationSharingActive: true,
          latestLocation: { lat: 12.9784, lng: 77.6408, accuracyMeters: 10, updatedAt: new Date().toISOString() },
          distanceToRestaurantKm: 0.8,
        }}
        currentStatus="en_route"
      />
    );
    expect(screen.getByText(/2\.4 km road distance/i)).toBeInTheDocument();
    expect(screen.getByText(/Estimated Arrival: ~8 min/i)).toBeInTheDocument();
    // In jsdom (no WebGL), it should gracefully fall back to SVG with the route polyline
    expect(container.querySelector('polyline')).toBeTruthy();
  });
});
