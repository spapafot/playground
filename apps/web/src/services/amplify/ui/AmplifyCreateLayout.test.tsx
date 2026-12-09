import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import { AmplifyCreateLayout } from './AmplifyCreateLayout';

const STEPS = [{ label: 'Choose source' }, { label: 'App settings' }, { label: 'Review' }];

function renderCreateLayout(currentStep: number) {
  return render(
    <MemoryRouter>
      <AmplifyCreateLayout steps={STEPS} currentStep={currentStep}>
        <h1>Form</h1>
      </AmplifyCreateLayout>
    </MemoryRouter>,
  );
}

function stepItems(): HTMLElement[] {
  return within(screen.getByRole('navigation', { name: 'Steps' })).getAllByRole('listitem');
}

describe('AmplifyCreateLayout', () => {
  it('should show completed, current and upcoming steps', () => {
    // Arrange / Act
    renderCreateLayout(1);

    // Assert
    const [first, second, third] = stepItems();
    expect(first).toHaveAttribute('data-state', 'completed');
    expect(first).toHaveTextContent('Choose source, completed');
    expect(first?.querySelector('[data-icon="check"]')).not.toBeNull();
    expect(second).toHaveAttribute('aria-current', 'step');
    expect(second).toHaveAttribute('data-state', 'current');
    expect(third).toHaveAttribute('data-state', 'upcoming');
    expect(third).toHaveTextContent('3');
    expect(third).not.toHaveAttribute('aria-current');
  });

  it('should mark only the first step current on the first page', () => {
    // Arrange / Act
    renderCreateLayout(0);

    // Assert
    expect(stepItems().map((item) => item.getAttribute('data-state'))).toEqual([
      'current',
      'upcoming',
      'upcoming',
    ]);
  });

  it('should show All apps and Create new app as the breadcrumbs', () => {
    // Arrange / Act
    renderCreateLayout(0);

    // Assert
    expect(screen.getByRole('link', { name: 'All apps' })).toHaveAttribute('href', '/amplify/apps');
    expect(screen.getByText('Create new app').closest('[aria-current="page"]')).not.toBeNull();
    expect(screen.getByRole('heading', { name: 'Form' })).toBeInTheDocument();
  });
});
