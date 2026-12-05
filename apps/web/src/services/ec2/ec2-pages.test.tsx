import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { mockApi, renderApp } from '../../test/test-utils';
import { ec2Paths } from './ec2-paths';

// Only the shell's part of the EC2 pages is checked here (redirect, title, breadcrumbs, side
// navigation); each area's own tests cover its page content
describe('EC2 pages', () => {
  it('should open the Instances list from the service root', async () => {
    // Arrange
    mockApi({});

    // Act
    renderApp('/ec2');

    // Assert
    await waitFor(() => expect(document.title).toBe('Instances | EC2 | us-east-1'));
    const breadcrumbs = within(screen.getByRole('navigation', { name: 'Breadcrumbs' }));
    expect(breadcrumbs.getByRole('link', { name: 'EC2' })).toBeInTheDocument();
  });

  it('should show the EC2 side navigation with its sections', async () => {
    // Arrange
    mockApi({});

    // Act
    renderApp(ec2Paths.volumes);

    // Assert
    const sideNavigation = within(
      await screen.findByRole('navigation', { name: 'Service navigation' }),
    );
    expect(sideNavigation.getByRole('link', { name: 'EC2' })).toBeInTheDocument();
    expect(sideNavigation.getByText('Elastic Block Store')).toBeInTheDocument();
    expect(sideNavigation.getByRole('link', { name: 'Volumes' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });
});
