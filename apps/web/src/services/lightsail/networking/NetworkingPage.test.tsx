import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, mockApi, renderApp } from '../../../test/test-utils';
import { testStaticIp } from '../instances/instances-test-data';
import { catalogRoutes } from '../lightsail-test-data';
import {
  DISTRIBUTIONS_API,
  LOAD_BALANCERS_API,
  STATIC_IPS_API,
  testDistribution,
  testLoadBalancer,
} from './networking-test-data';

const PAGE = '/lightsail/networking';
const FILTER = 'Filter by name, location, tag, or type';

function mockNetworking(staticIps: unknown[], loadBalancers: unknown[], distributions: unknown[]) {
  return mockApi({
    ...catalogRoutes,
    [STATIC_IPS_API]: { body: { staticIps } },
    [LOAD_BALANCERS_API]: { body: { loadBalancers } },
    [DISTRIBUTIONS_API]: { body: { distributions } },
  });
}

describe('NetworkingPage', () => {
  it('should show the captured landing without networking resources', async () => {
    // Arrange
    mockNetworking([], [], []);

    // Act
    renderApp(PAGE);

    // Assert
    expect(
      await screen.findByRole('heading', { name: 'Connect your project!' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'A static IP is a fixed, public IP address that you can attach to an instance.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Create static IP' })).toHaveAttribute(
      'href',
      '/lightsail/networking/static-ips/create',
    );
    expect(screen.getByRole('link', { name: 'Create distribution' })).toHaveAttribute(
      'href',
      '/lightsail/networking/distributions/create',
    );
    expect(screen.getByRole('link', { name: 'Create load balancer' })).toHaveAttribute(
      'href',
      '/lightsail/networking/load-balancers/create',
    );
    expect(screen.getByRole('searchbox', { name: FILTER })).toBeInTheDocument();
  });

  it('should list static IPs, load balancers and distributions', async () => {
    // Arrange
    mockNetworking(
      [testStaticIp({ name: 'lc-ls-net-ip', isAttached: true, attachedTo: 'lc-ls-web-1' })],
      [
        testLoadBalancer({
          instanceHealthSummary: [
            { instanceName: 'lc-ls-web-1', health: 'initial', reason: 'Lb.RegistrationInProgress' },
          ],
        }),
      ],
      [testDistribution({ isEnabled: false })],
    );

    // Act
    renderApp(PAGE);

    // Assert
    const staticIps = await screen.findByRole('table', { name: 'Static IPs' });
    expect(within(staticIps).getByRole('link', { name: 'lc-ls-net-ip' })).toHaveAttribute(
      'href',
      '/lightsail/networking/static-ips/lc-ls-net-ip',
    );
    expect(within(staticIps).getByRole('link', { name: 'lc-ls-web-1' })).toHaveAttribute(
      'href',
      '/lightsail/instances/lc-ls-web-1',
    );
    const loadBalancers = screen.getByRole('table', { name: 'Load balancers' });
    expect(
      within(loadBalancers).getByText('lc-ls-net-lb-d7a8d25046.us-east-1.lb.lightsail.local'),
    ).toBeInTheDocument();
    expect(within(loadBalancers).getByText('Active')).toBeInTheDocument();
    expect(within(loadBalancers).getByText('1 instance')).toBeInTheDocument();
    const distributions = screen.getByRole('table', { name: 'Distributions' });
    expect(
      within(distributions).getByText('dab477b6c8a6df.cdn.lightsail.local'),
    ).toBeInTheDocument();
    expect(within(distributions).getByText('Disabled')).toBeInTheDocument();
    expect(within(distributions).getByText('lc-ls-web-1 (Instance)')).toBeInTheDocument();
  });

  it('should filter every section by type and clear the filter', async () => {
    // Arrange
    const user = userEvent.setup();
    mockNetworking(
      [testStaticIp({ name: 'lc-ls-net-ip' })],
      [testLoadBalancer()],
      [testDistribution()],
    );
    renderApp(PAGE);
    await screen.findByRole('table', { name: 'Static IPs' });

    // Act
    await user.type(screen.getByRole('searchbox', { name: FILTER }), 'load balancer');

    // Assert
    expect(screen.getAllByText('1 match').length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: 'lc-ls-net-lb' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'lc-ls-net-ip' })).toBeNull();
    expect(screen.getByText('No static IPs match the filter.')).toBeInTheDocument();

    // Act
    await user.click(screen.getAllByRole('button', { name: 'Clear filter' })[0]!);

    // Assert
    expect(screen.getByRole('link', { name: 'lc-ls-net-ip' })).toBeInTheDocument();
  });

  it('should show the error with Retry when a list fails', async () => {
    // Arrange
    mockApi({
      ...catalogRoutes,
      [STATIC_IPS_API]: { body: { staticIps: [] } },
      [LOAD_BALANCERS_API]: {
        status: 503,
        body: errorBody('EMULATOR_UNREACHABLE', 'Cannot reach the emulator'),
      },
      [DISTRIBUTIONS_API]: { body: { distributions: [] } },
    });

    // Act
    renderApp(PAGE);

    // Assert
    expect(await screen.findByText('Failed to load load balancers')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });

  it('should keep showing the lists that loaded when another one fails', async () => {
    // Arrange
    mockApi({
      ...catalogRoutes,
      [STATIC_IPS_API]: { body: { staticIps: [testStaticIp({ name: 'lc-ls-net-ip' })] } },
      [LOAD_BALANCERS_API]: {
        status: 503,
        body: errorBody('EMULATOR_UNREACHABLE', 'Cannot reach the emulator'),
      },
      [DISTRIBUTIONS_API]: { body: { distributions: [testDistribution()] } },
    });

    // Act
    renderApp(PAGE);

    // Assert
    expect(await screen.findByText('Failed to load load balancers')).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Static IPs' })).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Distributions' })).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: 'Load balancers' })).toBeNull();
  });
});
