import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Alert } from '../components/ui/Alert';
import { EmptyState } from '../components/ui/EmptyState';
import { Tabs } from '../components/ui/Tabs';
import { StatCard } from '../components/ui/StatCard';
import { CollectionMap } from '../components/community/CollectionMap';
import { formatCurrency } from '../lib/format';

describe('UI Component Library', () => {
  it('renders primary Button with text and loading state', () => {
    const { rerender } = render(<Button variant="primary">Receive Stock</Button>);
    expect(screen.getByRole('button')).toHaveTextContent('Receive Stock');

    rerender(<Button variant="primary" isLoading>Receive Stock</Button>);
    expect(screen.getByRole('button')).toBeDisabled();
  });

  it('renders Badge with correct variant styling', () => {
    render(<Badge variant="success">ACTIVE</Badge>);
    expect(screen.getByText('ACTIVE')).toBeInTheDocument();
  });

  it('renders Alert with food safety notice', () => {
    render(
      <Alert variant="warning" title="Notice">
        Operator review required
      </Alert>
    );
    expect(screen.getByText('Notice')).toBeInTheDocument();
    expect(screen.getByText('Operator review required')).toBeInTheDocument();
  });

  it('renders EmptyState and triggers action callback', () => {
    const onAction = vi.fn();
    render(
      <EmptyState
        title="No purchases yet"
        description="Record your first supplier invoice to start tracking."
        actionLabel="Create Purchase"
        onAction={onAction}
      />
    );
    expect(screen.getByText('No purchases yet')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Create Purchase' }));
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it('renders Tabs and switches active tab on click', () => {
    const onChange = vi.fn();
    render(
      <Tabs
        tabs={[
          { id: 'all', label: 'All', count: 5 },
          { id: 'draft', label: 'Drafts', count: 2 },
        ]}
        activeTab="all"
        onChange={onChange}
      />
    );
    fireEvent.click(screen.getByText('Drafts'));
    expect(onChange).toHaveBeenCalledWith('draft');
  });

  it('renders StatCard with INR formatting', () => {
    const formatted = formatCurrency(12500.5, 'INR');
    expect(formatted).toContain('12,500.50');
    render(
      <MemoryRouter>
        <StatCard label="Inventory Value" value={formatted} subtext="20 tracked ingredients" linkTo="/app/ingredients" linkLabel="Catalogue" />
      </MemoryRouter>
    );
    expect(screen.getByText('Inventory Value')).toBeInTheDocument();
    expect(screen.getByText(formatted)).toBeInTheDocument();
  });

  it('renders CollectionMap with fallback when live GPS is not shared and shows coordinates when active', () => {
    const { rerender } = render(
      <CollectionMap
        restaurantName="Green Valley Bistro"
        pickupLocation={{ address: '42 100ft Rd', city: 'Bengaluru', coordinates: { lat: 12.9716, lng: 77.6412 } }}
        ngoName="Hope Community Kitchen"
        tracking={{ isLocationSharingActive: false }}
        currentStatus="pickup_scheduled"
      />
    );
    expect(screen.getByText(/Live GPS location is not currently shared/i)).toBeInTheDocument();

    rerender(
      <CollectionMap
        restaurantName="Green Valley Bistro"
        pickupLocation={{ address: '42 100ft Rd', city: 'Bengaluru', coordinates: { lat: 12.9716, lng: 77.6412 } }}
        ngoName="Hope Community Kitchen"
        tracking={{
          isLocationSharingActive: true,
          latestLocation: { lat: 12.9784, lng: 77.6408, updatedAt: new Date().toISOString() },
          distanceToRestaurantKm: 0.8,
        }}
        currentStatus="en_route"
      />
    );
    expect(screen.getByText(/Live Location Shared/i)).toBeInTheDocument();
    expect(screen.getByText(/0\.8 km straight-line/i)).toBeInTheDocument();
  });
});
