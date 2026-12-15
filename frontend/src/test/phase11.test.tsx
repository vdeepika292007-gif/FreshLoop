import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { StockWorkflowCards } from '../components/inventory/StockWorkflowCards';
import { CollectionMap } from '../components/community/CollectionMap';

const mockNavigate = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

describe('Phase 11: Clickable Workflow Cards & GPS Status Consistency', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('StockWorkflowCards renders 4 clickable buttons and triggers callbacks & navigation', () => {
    const onAdd = vi.fn();
    const onReceive = vi.fn();

    render(
      <MemoryRouter>
        <Routes>
          <Route
            path="*"
            element={
              <StockWorkflowCards
                activeCard="inventory"
                canManageIngredients={true}
                onAddIngredient={onAdd}
                onReceiveBatch={onReceive}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );

    const addBtn = screen.getByRole('button', { name: /Add Ingredient/i });
    const receiveBtn = screen.getByRole('button', { name: /Receive Stock Batch/i });
    const inventoryBtn = screen.getByRole('button', { name: /Inventory/i });
    const countBtn = screen.getByRole('button', { name: /Count Stock/i });

    fireEvent.click(addBtn);
    expect(onAdd).toHaveBeenCalledTimes(1);

    fireEvent.click(receiveBtn);
    expect(onReceive).toHaveBeenCalledTimes(1);

    fireEvent.click(inventoryBtn);
    expect(mockNavigate).toHaveBeenCalledWith('/app/batches');

    fireEvent.click(countBtn);
    expect(mockNavigate).toHaveBeenCalledWith('/app/spot-counts');
  });

  it('CollectionMap separates manual en_route stage from unshared GPS status', () => {
    render(
      <CollectionMap
        restaurantName="Green Valley Bistro"
        pickupLocation={{ address: '100ft Rd', city: 'Bengaluru' }}
        ngoName="Hope Community Kitchen"
        currentStatus="en_route"
        tracking={{
          isLocationSharingActive: false,
          locationPermissionState: 'not_requested',
        }}
      />
    );

    expect(screen.getByText('GPS Not Shared')).toBeInTheDocument();
    expect(screen.getByText(/Live GPS location is not currently shared/i)).toBeInTheDocument();
    expect(screen.getByText(/Workflow stage is "en route"/i)).toBeInTheDocument();
  });

  it('CollectionMap shows Location Permission Required when NGO browser denies permission', () => {
    render(
      <CollectionMap
        restaurantName="Green Valley Bistro"
        pickupLocation={{ address: '100ft Rd', city: 'Bengaluru' }}
        ngoName="Hope Community Kitchen"
        currentStatus="en_route"
        tracking={{
          isLocationSharingActive: false,
          locationPermissionState: 'denied',
        }}
      />
    );

    expect(screen.getByText('Location Permission Required')).toBeInTheDocument();
    expect(screen.getByText(/Location permission was denied by the NGO browser/i)).toBeInTheDocument();
  });

  it('CollectionMap automatically runs Demo GPS simulation, advances to arrival, and restarts on click', () => {
    vi.useFakeTimers();
    const demoTracking = {
      enabled: true,
      mode: 'simulated' as const,
      label: 'DEMO GPS — SIMULATED LOCATION',
      routeLabel: 'Illustrative demo route (Indiranagar 100ft Rd, Bengaluru)',
      restaurantName: 'Green Valley Bistro [Sample Kitchen]',
      ngoName: 'Hope Community Kitchen [Sample NGO]',
      pickupAddress: '42 100ft Rd, Indiranagar, Bengaluru',
      restaurantCoords: { lat: 12.9784, lng: 77.6408 },
      ngoStartCoords: { lat: 12.9612, lng: 77.6387 },
      waypoints: [
        {
          step: 0,
          lat: 12.9612,
          lng: 77.6387,
          distanceRemainingKm: 1.92,
          estimatedMinutes: 7,
          statusText: 'NGO is approaching the restaurant',
          stageHint: 'NGO En Route',
          arrived: false,
        },
        {
          step: 1,
          lat: 12.9784,
          lng: 77.6408,
          distanceRemainingKm: 0,
          estimatedMinutes: 0,
          statusText: 'NGO has reached the pickup location',
          stageHint: 'NGO Arrived',
          arrived: true,
        },
      ],
    };

    render(
      <CollectionMap
        restaurantName="Green Valley Bistro [Sample Kitchen]"
        pickupLocation={{ address: '42 100ft Rd', area: 'Indiranagar', city: 'Bengaluru' }}
        ngoName="Hope Community Kitchen [Sample NGO]"
        currentStatus="pickup_scheduled"
        demoTracking={demoTracking}
        tracking={{ isLocationSharingActive: false, locationPermissionState: 'not_requested' }}
      />
    );

    expect(screen.getByText('DEMO GPS — SIMULATED LOCATION')).toBeInTheDocument();
    expect(screen.getByText(/Simulated tracking active/i)).toBeInTheDocument();
    expect(screen.getByText(/1\.92 km/i)).toBeInTheDocument();
    expect(screen.getByText(/~7 min \(simulated estimate\)/i)).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(2600);
    });

    expect(screen.getByText(/NGO Arrived \(Simulated\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Arrived at pickup location/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Restart Simulation/i }));
    expect(screen.getByText(/Simulated tracking active/i)).toBeInTheDocument();
    expect(screen.getByText(/1\.92 km/i)).toBeInTheDocument();

    vi.useRealTimers();
  });
});
