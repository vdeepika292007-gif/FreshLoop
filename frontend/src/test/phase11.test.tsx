import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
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
});
