import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import { AuthProvider } from '../features/auth/AuthContext';
import { AppLayout } from '../components/layout/AppLayout';
import { NgoLayout } from '../components/layout/NgoLayout';
import LandingPage from '../pages/LandingPage';

const mockGet = vi.fn();
const mockPost = vi.fn();

vi.mock('../lib/api', async () => {
  const actual: any = await vi.importActual('../lib/api');
  return {
    ...actual,
    api: {
      get: (...args: any[]) => mockGet(...args),
      post: (...args: any[]) => mockPost(...args),
      patch: vi.fn(),
    },
  };
});

function LocationProbe() {
  const loc = useLocation();
  return <div data-testid="location-pathname">{loc.pathname}</div>;
}

describe('Sign-out navigation: redirects both Restaurant and NGO portals to public homepage (/)', () => {
  beforeEach(() => {
    mockGet.mockReset();
    mockPost.mockReset();
    localStorage.clear();
  });

  it('logs out from Restaurant Portal, clears session, and redirects to / with portal entry options', async () => {
    localStorage.setItem('freshloop_org_id', 'rest_org_1');
    mockGet.mockImplementation((url: string) => {
      if (url === '/v1/auth/me') {
        return Promise.resolve({
          user: { id: 'u1', name: 'Chef Gordon', email: 'chef@freshloop.io' },
          organizations: [
            {
              id: 'rest_org_1',
              name: 'Green Valley Bistro',
              slug: 'green-valley',
              organizationType: 'restaurant',
              verificationStatus: 'verified',
              role: 'owner',
              currency: 'INR',
              timezone: 'Asia/Kolkata',
              settings: { reminderLeadDays: 3 },
            },
          ],
        });
      }
      return Promise.resolve({ data: [] });
    });
    mockPost.mockResolvedValue({ success: true });

    render(
      <MemoryRouter initialEntries={['/app/dashboard']}>
        <AuthProvider>
          <LocationProbe />
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<div>Login Page</div>} />
            <Route path="/app" element={<AppLayout />}>
              <Route path="dashboard" element={<div>Restaurant Dashboard</div>} />
            </Route>
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Restaurant Dashboard')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTitle('Sign out'));

    await waitFor(() => {
      expect(mockPost).toHaveBeenCalledWith('/v1/auth/logout');
      expect(screen.getByTestId('location-pathname').textContent).toBe('/');
    });

    expect(localStorage.getItem('freshloop_org_id')).toBeNull();
    expect(screen.getByText('Restaurant Workspace')).toBeInTheDocument();
    expect(screen.getByText('NGO Portal')).toBeInTheDocument();
    expect(screen.getByText('Sign In')).toBeInTheDocument();
    expect(screen.queryByText('Login Page')).not.toBeInTheDocument();
  });

  it('logs out from NGO Portal, clears session, and redirects to /', async () => {
    localStorage.setItem('freshloop_org_id', 'ngo_org_1');
    mockGet.mockImplementation((url: string) => {
      if (url === '/v1/auth/me') {
        return Promise.resolve({
          user: { id: 'u2', name: 'Ananya Rao', email: 'ngo@freshloop.io' },
          organizations: [
            {
              id: 'ngo_org_1',
              name: 'Hope Community Kitchen',
              slug: 'hope-kitchen',
              organizationType: 'ngo',
              verificationStatus: 'verified',
              role: 'owner',
              currency: 'INR',
              timezone: 'Asia/Kolkata',
              settings: { reminderLeadDays: 3 },
            },
          ],
        });
      }
      return Promise.resolve({ data: [] });
    });
    mockPost.mockResolvedValue({ success: true });

    render(
      <MemoryRouter initialEntries={['/ngo/dashboard']}>
        <AuthProvider>
          <LocationProbe />
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<div>Login Page</div>} />
            <Route path="/ngo" element={<NgoLayout />}>
              <Route path="dashboard" element={<div>NGO Dashboard</div>} />
            </Route>
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('NGO Dashboard')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTitle('Sign out'));

    await waitFor(() => {
      expect(mockPost).toHaveBeenCalledWith('/v1/auth/logout');
      expect(screen.getByTestId('location-pathname').textContent).toBe('/');
    });

    expect(localStorage.getItem('freshloop_org_id')).toBeNull();
    expect(screen.getByText('Restaurant Workspace')).toBeInTheDocument();
    expect(screen.getByText('NGO Portal')).toBeInTheDocument();
    expect(screen.queryByText('Login Page')).not.toBeInTheDocument();
  });
});
