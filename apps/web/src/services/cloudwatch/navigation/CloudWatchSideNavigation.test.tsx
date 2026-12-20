import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { mockApi, renderApp } from '../../../test/test-utils';
import { cloudwatchPaths } from '../cloudwatch-paths';
import {
  cloudwatchApiUrls,
  createDashboardDetail,
  createDashboardSummary,
} from '../cloudwatch-test-data';
import { FAVORITE_DASHBOARDS_KEY } from '../dashboards/dashboard-favorites';
import { RECENT_DASHBOARDS_KEY } from './recent-dashboards';

function listRoutes() {
  return {
    [cloudwatchApiUrls.dashboards]: {
      body: { dashboards: [createDashboardSummary('orders'), createDashboardSummary('billing')] },
    },
    [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
  };
}

function sideNavigation() {
  return within(screen.getByRole('navigation', { name: 'Service navigation' }));
}

describe('CloudWatchSideNavigation', () => {
  it('should show a hint when no dashboard is starred or visited', async () => {
    // Arrange
    mockApi(listRoutes());

    // Act
    renderApp(cloudwatchPaths.dashboards);

    // Assert
    const hint = await sideNavigation().findByRole('link', {
      name: 'Star or open a dashboard to list it here',
    });
    expect(hint).toHaveAttribute('href', '/cloudwatch/dashboards?tab=custom');
    expect(hint).not.toHaveAttribute('aria-current');
    expect(sideNavigation().getByRole('link', { name: 'Dashboards' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('should list favorites and recently visited dashboards above Dashboards, each once', async () => {
    // Arrange
    window.localStorage.setItem(FAVORITE_DASHBOARDS_KEY, '["orders"]');
    window.localStorage.setItem(RECENT_DASHBOARDS_KEY, '["billing","orders"]');
    mockApi(listRoutes());

    // Act
    renderApp(cloudwatchPaths.dashboards);

    // Assert
    const navigation = sideNavigation();
    expect(await navigation.findByText('Favorites and recents')).toBeVisible();
    expect(navigation.getByText('Favorites')).toBeVisible();
    expect(navigation.getByText('Recently visited')).toBeVisible();
    const dashboardLinks = navigation
      .getAllByRole('link')
      .map((link) => link.getAttribute('href'))
      .filter((href) => href?.startsWith('/cloudwatch/dashboards/'));
    // A starred dashboard stays out of Recently visited: Cloudscape needs every href once
    expect(dashboardLinks).toEqual([
      '/cloudwatch/dashboards/orders',
      '/cloudwatch/dashboards/billing',
    ]);
    expect(navigation.queryByText('Star or open a dashboard to list it here')).toBeNull();
  });

  it('should leave out Recently visited when every visited dashboard is starred', async () => {
    // Arrange
    window.localStorage.setItem(FAVORITE_DASHBOARDS_KEY, '["orders"]');
    window.localStorage.setItem(RECENT_DASHBOARDS_KEY, '["orders"]');
    mockApi(listRoutes());

    // Act
    renderApp(cloudwatchPaths.dashboards);

    // Assert
    const navigation = sideNavigation();
    expect(await navigation.findByText('Favorites')).toBeVisible();
    expect(navigation.queryByText('Recently visited')).toBeNull();
    expect(navigation.getAllByRole('link', { name: 'orders' })).toHaveLength(1);
  });

  it('should add a dashboard to the recents when its page loads it', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      ...listRoutes(),
      [cloudwatchApiUrls.dashboard('orders')]: {
        body: { dashboard: createDashboardDetail('orders', { widgets: [] }) },
      },
    });

    // Act
    renderApp(cloudwatchPaths.dashboard('orders'));

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: 'orders' })).toBeVisible();
    const recent = await sideNavigation().findByRole('link', { name: 'orders' });
    expect(recent).toHaveAttribute('href', '/cloudwatch/dashboards/orders');
    expect(window.localStorage.getItem(RECENT_DASHBOARDS_KEY)).toBe('["orders"]');
    // "Dashboards" stays the active link on a dashboard's own page
    expect(sideNavigation().getByRole('link', { name: 'Dashboards' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await user.click(recent);
    expect(screen.getByRole('heading', { level: 1, name: 'orders' })).toBeVisible();
  });
});
