import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { mockApi, renderApp } from '../../../test/test-utils';

describe('GettingStartedPage', () => {
  it('should show the welcome and the Begin your Lightsail journey section only', async () => {
    // Arrange
    mockApi({});

    // Act
    renderApp('/lightsail/getting-started');

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Welcome to Amazon Lightsail' }),
    ).toBeVisible();
    expect(
      screen.getByText(
        'Lightsail makes it easy to create and manage cloud resources like virtual private servers, containers, databases, and more, with simple, predictable monthly pricing.',
      ),
    ).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Begin your Lightsail journey' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Create an instance' })).toHaveAttribute(
      'href',
      '/lightsail/instances/create',
    );
    expect(screen.getByText(/Get started by creating your first Lightsail instance/)).toBeVisible();
    expect(screen.queryByText(/Register an Amazon Route 53 domain/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Free credits/)).not.toBeInTheDocument();
  });
});
