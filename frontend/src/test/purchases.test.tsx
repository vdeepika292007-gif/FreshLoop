import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import PurchasesPage from '../pages/PurchasesPage';

const mockGet = vi.fn();
const mockPost = vi.fn();

vi.mock('../lib/api', async () => {
  const actual: any = await vi.importActual('../lib/api');
  return {
    ...actual,
    api: {
      get: (...args: any[]) => mockGet(...args),
      post: (...args: any[]) => mockPost(...args),
    },
    downloadAuthorizedFile: vi.fn(),
  };
});

vi.mock('../features/auth/AuthContext', () => ({
  useAuth: () => ({
    activeOrg: {
      id: 'org1',
      name: 'Green Valley Bistro',
      role: 'owner',
      currency: 'INR',
      timezone: 'Asia/Kolkata',
    },
    hasPermission: () => true,
  }),
}));

describe('Purchasing & Invoices Workflow (PurchasesPage)', () => {
  beforeEach(() => {
    mockGet.mockReset();
    mockPost.mockReset();
  });

  it('loads suppliers and ingredients with limit=100, allows searchable selection, validates fields, and saves draft', async () => {
    mockGet.mockImplementation((url: string) => {
      if (url.startsWith('/v1/purchases')) {
        return Promise.resolve({ data: [] });
      }
      if (url.startsWith('/v1/ingredients')) {
        expect(url).toContain('limit=100');
        return Promise.resolve({
          data: [
            { id: 'ing1', name: 'Basmati Rice', category: 'Grains', baseUnit: 'kg', defaultUnitCost: 95 },
            { id: 'ing2', name: 'Fresh Tomatoes', category: 'Produce', baseUnit: 'kg', defaultUnitCost: 40 },
          ],
          pagination: { pages: 1 },
        });
      }
      if (url.startsWith('/v1/suppliers')) {
        return Promise.resolve({
          data: [
            { id: 'sup1', name: 'FreshFarms Produce', phone: '+91-9876543210', category: 'Produce' },
            { id: 'sup2', name: 'Royal Grains Co', phone: '+91-9123456780', category: 'Grains' },
          ],
        });
      }
      return Promise.resolve({ data: [] });
    });

    mockPost.mockResolvedValue({ data: { id: 'pur1' } });

    render(
      <MemoryRouter>
        <PurchasesPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('No purchases recorded')).toBeInTheDocument();
    });

    fireEvent.click(screen.getAllByRole('button', { name: /New Purchase/i })[0]);

    // Validation check: submitting empty form shows field-level errors
    fireEvent.click(screen.getByRole('button', { name: /Save Draft/i }));
    expect(screen.getByText(/Select an existing supplier or enter a supplier name/i)).toBeInTheDocument();
    expect(screen.getByText(/Invoice number is required/i)).toBeInTheDocument();
    expect(screen.getByText(/Quantity must be greater than 0/i)).toBeInTheDocument();

    // Search & select supplier
    const supplierInput = screen.getByLabelText('Supplier Search or Name');
    fireEvent.focus(supplierInput);
    fireEvent.change(supplierInput, { target: { value: 'FreshFarms' } });
    fireEvent.click(screen.getByText('FreshFarms Produce'));
    expect(screen.getByText(/\+91-9876543210/)).toBeInTheDocument();

    // Search & select ingredient
    const ingInput = screen.getByLabelText('Match Ingredient Line 1');
    fireEvent.focus(ingInput);
    fireEvent.change(ingInput, { target: { value: 'Basmati' } });
    fireEvent.click(screen.getByText('Basmati Rice'));
    expect(screen.getByText('Matched: Basmati Rice')).toBeInTheDocument();

    // Fill invoice number and quantity (rate auto-filled from defaultUnitCost)
    fireEvent.change(screen.getByPlaceholderText('e.g. INV-2026-001'), {
      target: { value: 'INV-2026-101' },
    });
    const qtyInputs = screen.getAllByRole('spinbutton');
    fireEvent.change(qtyInputs[0], { target: { value: '25' } });

    fireEvent.click(screen.getByRole('button', { name: /Save Draft/i }));

    await waitFor(() => {
      expect(mockPost).toHaveBeenCalledWith(
        '/v1/purchases',
        expect.objectContaining({
          supplierId: 'sup1',
          supplierName: 'FreshFarms Produce',
          invoiceNumber: 'INV-2026-101',
          lineItems: [
            expect.objectContaining({
              ingredientId: 'ing1',
              rawName: 'Basmati Rice',
              quantity: 25,
              unit: 'kg',
              rate: 95,
            }),
          ],
        })
      );
    });
  });

  it('handles empty suppliers/ingredients and partial API failure gracefully', async () => {
    mockGet.mockImplementation((url: string) => {
      if (url.startsWith('/v1/purchases')) return Promise.resolve({ data: [] });
      if (url.startsWith('/v1/ingredients')) return Promise.resolve({ data: [], pagination: { pages: 1 } });
      if (url.startsWith('/v1/suppliers')) return Promise.reject(new Error('Suppliers service unavailable'));
      return Promise.resolve({ data: [] });
    });

    render(
      <MemoryRouter>
        <PurchasesPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Suppliers service unavailable/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getAllByRole('button', { name: /New Purchase/i })[0]);
    fireEvent.focus(screen.getByLabelText('Supplier Search or Name'));
    expect(screen.getByText(/No suppliers recorded for this organization yet/i)).toBeInTheDocument();

    fireEvent.focus(screen.getByLabelText('Match Ingredient Line 1'));
    expect(screen.getByText(/No ingredients in this organization's catalogue yet/i)).toBeInTheDocument();
  });
});
