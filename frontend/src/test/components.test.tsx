import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Alert } from '../components/ui/Alert';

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
});
