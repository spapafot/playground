import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, mockApi, renderApp } from '../../../test/test-utils';
import { route53Paths } from '../route53-paths';

const ZONES_URL = '/api/route53/hosted-zones';
const CHECKS_URL = '/api/route53/health-checks';

describe('Route53DashboardPage', () => {
  it('should count the hosted zones and health checks and link to them', async () => {
    // Arrange
    mockApi({
      [ZONES_URL]: { body: { hostedZones: [] } },
      [CHECKS_URL]: { body: { healthChecks: [] } },
    });

    // Act
    renderApp(route53Paths.dashboard);

    // Assert
    expect(await screen.findByRole('link', { name: 'Hosted zones: 0' })).toHaveAttribute(
      'href',
      route53Paths.hostedZones,
    );
    expect(await screen.findByRole('link', { name: 'Health checks: 0' })).toHaveAttribute(
      'href',
      route53Paths.healthChecks,
    );
  });

  it('should name what could not be read, and read it again', async () => {
    // Arrange
    const user = userEvent.setup();
    const routes = {
      [ZONES_URL]: { body: { hostedZones: [] } },
      [CHECKS_URL]: { status: 500, body: errorBody('InternalError', 'The list is broken') },
    };
    mockApi(routes);
    renderApp(route53Paths.dashboard);
    expect(await screen.findByText(/The list is broken/)).toBeInTheDocument();

    // Act
    mockApi({ ...routes, [CHECKS_URL]: { body: { healthChecks: [] } } });
    await user.click(screen.getByRole('button', { name: 'Retry' }));

    // Assert
    expect(await screen.findByRole('link', { name: 'Health checks: 0' })).toBeInTheDocument();
    expect(screen.queryByText(/The list is broken/)).not.toBeInTheDocument();
  });
});
