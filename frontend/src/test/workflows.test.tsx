import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { WorkflowStepper } from '../components/ui/WorkflowStepper';
import ReceivingPage from '../pages/ReceivingPage';
import DayClosePage from '../pages/DayClosePage';
import WasteEventsPage from '../pages/WasteEventsPage';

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
    patch: vi.fn(),
  },
}));

describe('Phase 4: Guided Daily Workflows', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({
      activeOrg: { id: 'org1', name: 'Green Valley Bistro', currency: 'INR', timezone: 'Asia/Kolkata', role: 'owner' },
      hasPermission: () => true,
    });
  });

  it('renders WorkflowStepper with active and completed states', () => {
    render(
      <WorkflowStepper
        steps={[
          { id: 's1', label: 'Step One' },
          { id: 's2', label: 'Step Two' },
          { id: 's3', label: 'Step Three' },
        ]}
        currentStepIndex={1}
      />
    );
    expect(screen.getByText('Step One')).toBeInTheDocument();
    expect(screen.getByText('Step Two')).toBeInTheDocument();
    expect(screen.getByText('Step Three')).toBeInTheDocument();
  });

  it('guides ReceivingPage through pending deliveries and 3-step verification', async () => {
    mockApiGet.mockImplementation((url: string) => {
      if (url === '/v1/receiving') return Promise.resolve({ data: [] });
      if (url.startsWith('/v1/purchases')) {
        return Promise.resolve({
          data: [
            {
              id: 'p1',
              supplierName: 'Daily Dairy',
              invoiceNumber: 'INV-101',
              status: 'confirmed',
              lineItems: [{ rawName: 'Paneer', quantity: 20, unit: 'kg' }],
            },
          ],
        });
      }
      return Promise.resolve({ data: [] });
    });

    render(
      <MemoryRouter>
        <ReceivingPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Pending Deliveries to Verify \(1\)/)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Verify Delivery' }));
    expect(screen.getByText('Guided Delivery Check')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Paneer')).toBeInTheDocument();
  });

  it('guides DayClosePage through 4 steps with Nothing to report option and review summary', async () => {
    mockApiGet.mockImplementation((url: string) => {
      if (url === '/v1/day-closes') return Promise.resolve({ data: [] });
      if (url === '/v1/dashboard/metrics') {
        return Promise.resolve({
          data: {
            activeBatchesCount: 12,
            kpis: { stockAlerts: { value: 2 }, weeklyWasteCost: { eventsCount: 1 } },
            needsAttention: [],
          },
        });
      }
      return Promise.resolve({ data: [] });
    });

    render(
      <MemoryRouter>
        <DayClosePage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Close the Day')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText('e.g. 42500'), { target: { value: '42000' } });
    fireEvent.click(screen.getByRole('button', { name: /Continue to Leftovers/i }));
    expect(screen.getByText('Important Leftovers')).toBeInTheDocument();
    expect(screen.getAllByText('Nothing to report').length).toBeGreaterThanOrEqual(1);
  });

  it('guides WasteEventsPage through 3-step waste modal and hides cost from staff', async () => {
    const staffPerms = new Set(['waste:view', 'waste:log']);
    mockUseAuth.mockReturnValue({
      activeOrg: { id: 'org1', name: 'Green Valley Bistro', currency: 'INR', timezone: 'Asia/Kolkata', role: 'staff' },
      hasPermission: (p: string) => staffPerms.has(p),
    });

    mockApiGet.mockImplementation((url: string) => {
      if (url.startsWith('/v1/waste-events')) return Promise.resolve({ data: [], pagination: { totalPages: 1 } });
      if (url.startsWith('/v1/ingredients')) {
        return Promise.resolve({
          data: [{ id: 'ing1', name: 'Tomatoes', category: 'Produce', baseUnit: 'kg', defaultUnitCost: 60 }],
        });
      }
      return Promise.resolve({ data: [] });
    });

    render(
      <MemoryRouter>
        <WasteEventsPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Waste & Leftovers')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Log Food Waste/i }));
    expect(screen.getByText('Select Item')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'ing1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    fireEvent.change(screen.getByPlaceholderText('e.g. 2.5'), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Review Waste' }));

    expect(screen.getByText(/Tomatoes/)).toBeInTheDocument();
    // Staff without reports:view / purchasing:view must NOT see estimated INR cost
    expect(screen.queryByText(/Estimated Cost Impact/)).not.toBeInTheDocument();
  });
});
