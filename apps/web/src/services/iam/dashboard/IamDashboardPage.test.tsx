import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { errorBody, mockApi, renderApp } from '../../../test/test-utils';
import { iamApiUrls } from '../iam-test-data';

describe('IamDashboardPage', () => {
  it('should link each resource count to its list', async () => {
    // Arrange
    mockApi({
      [iamApiUrls.summary]: { body: { summary: { users: 2, groups: 1, roles: 3, policies: 4 } } },
    });

    // Act
    renderApp('/iam/dashboard');

    // Assert
    expect(await screen.findByRole('link', { name: 'Roles (3)' })).toHaveAttribute(
      'href',
      '/iam/roles',
    );
    expect(screen.getByRole('link', { name: 'User groups (1)' })).toHaveAttribute(
      'href',
      '/iam/groups',
    );
    expect(screen.getByRole('link', { name: 'Users (2)' })).toHaveAttribute('href', '/iam/users');
    expect(screen.getByRole('link', { name: 'Policies (4)' })).toHaveAttribute(
      'href',
      '/iam/policies',
    );
    expect(screen.getByRole('button', { name: 'Copy Account ID' })).toBeInTheDocument();
  });

  it('should open from the service root', async () => {
    // Arrange
    mockApi({
      [iamApiUrls.summary]: { body: { summary: { users: 0, groups: 0, roles: 0, policies: 0 } } },
    });

    // Act
    renderApp('/iam');

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: /IAM Dashboard/ })).toBeVisible();
  });

  it('should show the error with a Retry button', async () => {
    // Arrange
    mockApi({
      [iamApiUrls.summary]: { status: 503, body: errorBody('EMULATOR_UNREACHABLE', 'Down.') },
    });

    // Act
    renderApp('/iam/dashboard');

    // Assert
    expect(await screen.findByText('Failed to load IAM resources')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });
});
