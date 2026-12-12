import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Sidebar } from '../components/layout/Sidebar';
import { NgoSidebar } from '../components/layout/NgoSidebar';
import { Breadcrumb } from '../components/ui/Breadcrumb';
import { PageHeader } from '../components/ui/PageHeader';
import { Navbar } from '../components/layout/Navbar';

const mockUseAuth = vi.fn();

vi.mock('../features/auth/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('../lib/api', () => ({
  api: {
    get: vi.fn().mockResolvedValue({
      meta: { totalItemsInQueue: 2, totalLowStockAlerts: 1, totalUnusualConsumptionAlerts: 0 },
      unreadCount: 3,
    }),
  },
}));

describe('Phase 2: Navigation Simplification & Design System', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders all 9 plain-English restaurant groups for owner and collapses/expands on click', () => {
    mockUseAuth.mockReturnValue({
      hasPermission: () => true,
      activeOrg: { id: 'org1', name: 'Green Valley Bistro', organizationType: 'restaurant', role: 'owner' },
    });

    render(
      <MemoryRouter initialEntries={['/app/purchases']}>
        <Sidebar isOpen={true} />
      </MemoryRouter>
    );

    for (const group of [
      'Home',
      'Stock',
      'Purchasing',
      'Daily Operations',
      'Food Recovery',
      'Insights',
      'Safety',
      'Reports',
      'Administration',
    ]) {
      expect(screen.getByText(group)).toBeInTheDocument();
    }

    // Active route /app/purchases auto-expands Purchasing group
    expect(screen.getByText('Deliveries & Bills')).toBeInTheDocument();
    expect(screen.getByText('Check a Delivery')).toBeInTheDocument();

    // Plain-English labels visible in expanded Stock group
    expect(screen.getByText('Count Stock')).toBeInTheDocument();

    // Collapse Purchasing group on click
    fireEvent.click(screen.getByRole('button', { name: /Purchasing/i }));
    expect(screen.queryByText('Deliveries & Bills')).not.toBeInTheDocument();
  });

  it('enforces role-based navigation visibility for kitchen staff', () => {
    const staffPerms = new Set(['dashboard:view', 'waste:view', 'safety:view']);
    mockUseAuth.mockReturnValue({
      hasPermission: (perm: string) => staffPerms.has(perm),
      activeOrg: { id: 'org1', name: 'Green Valley Bistro', organizationType: 'restaurant', role: 'staff' },
    });

    render(
      <MemoryRouter initialEntries={['/app/dashboard']}>
        <Sidebar isOpen={true} />
      </MemoryRouter>
    );

    expect(screen.getByText('Home')).toBeInTheDocument();
    expect(screen.getByText('Daily Operations')).toBeInTheDocument();
    expect(screen.queryByText('Administration')).not.toBeInTheDocument();
    expect(screen.queryByText('Purchasing')).not.toBeInTheDocument();
    expect(screen.queryByText('Reports')).not.toBeInTheDocument();
  });

  it('renders 6 streamlined NGO portal links without restaurant navigation', () => {
    render(
      <MemoryRouter initialEntries={['/ngo/available']}>
        <NgoSidebar isOpen={true} />
      </MemoryRouter>
    );

    for (const label of ['Home', 'Food Nearby', 'Requests', 'Pickups', 'History', 'Profile']) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }

    expect(screen.queryByText('Count Stock')).not.toBeInTheDocument();
    expect(screen.queryByText('Suppliers')).not.toBeInTheDocument();
    expect(screen.queryByText('Where Money Leaks')).not.toBeInTheDocument();
  });

  it('renders Breadcrumb on deeper restaurant and NGO pages and hides on root dashboard', () => {
    render(
      <MemoryRouter initialEntries={['/app/dashboard']}>
        <Breadcrumb />
      </MemoryRouter>
    );
    expect(screen.queryByRole('navigation', { name: 'Breadcrumb' })).not.toBeInTheDocument();
    cleanup();

    render(
      <MemoryRouter initialEntries={['/app/spot-counts']}>
        <Breadcrumb />
      </MemoryRouter>
    );
    expect(screen.getByText('Stock')).toBeInTheDocument();
    expect(screen.getByText('Count Stock')).toBeInTheDocument();
    cleanup();

    render(
      <MemoryRouter initialEntries={['/ngo/collections/abc123']}>
        <Breadcrumb isNgo />
      </MemoryRouter>
    );
    expect(screen.getByText('Pickups')).toBeInTheDocument();
    expect(screen.getByText('Live Collection Tracking')).toBeInTheDocument();
  });

  it('renders PageHeader with plain-English title, technical subtitle, and actions', () => {
    render(
      <PageHeader
        title="Count Stock"
        description="Verify physical stock without expected-quantity bias."
        technicalSubtitle="Blind Spot-Count"
        actions={<button type="button">Start Count</button>}
      />
    );
    expect(screen.getByText('Count Stock')).toBeInTheDocument();
    expect(screen.getByText('Blind Spot-Count')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start Count' })).toBeInTheDocument();
  });

  it('renders Navbar with global search, + New quick actions, notification bell, and sign out', () => {
    const onLogout = vi.fn();
    mockUseAuth.mockReturnValue({
      hasPermission: () => true,
      activeOrg: { id: 'org1', name: 'Green Valley Bistro', organizationType: 'restaurant', role: 'owner' },
    });

    render(
      <MemoryRouter initialEntries={['/app/dashboard']}>
        <Navbar
          onToggleSidebar={vi.fn()}
          currentUser={{ id: 'u1', name: 'Chef Aarav', email: 'demo@freshloop.io' } as any}
          activeOrg={{ id: 'org1', name: 'Green Valley Bistro', organizationType: 'restaurant', role: 'owner' } as any}
          organizations={[{ id: 'org1', name: 'Green Valley Bistro', organizationType: 'restaurant', role: 'owner' } as any]}
          onSelectOrg={vi.fn()}
          onLogout={onLogout}
        />
      </MemoryRouter>
    );

    const searchInput = screen.getByLabelText('Global quick search');
    fireEvent.focus(searchInput);
    fireEvent.change(searchInput, { target: { value: 'Bill Snap' } });
    expect(screen.getByText('Deliveries & Bills')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Quick New Action' }));
    expect(screen.getByText('Record Delivery / Bill')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(onLogout).toHaveBeenCalledTimes(1);
  });
});
