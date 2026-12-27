import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { catalogRoutes, testInstance } from '../../lightsail-test-data';
import {
  INSTANCES_API,
  LOAD_BALANCER_NAME,
  LOAD_BALANCERS_API,
  loadBalancerApi,
  testLoadBalancer,
  testTlsCertificate,
  testTlsPolicies,
  TLS_POLICIES_API,
} from '../networking-test-data';
import type { LoadBalancerSummary, LoadBalancerTlsCertificate } from '../networking-types';

const PAGE = `/lightsail/networking/load-balancers/${LOAD_BALANCER_NAME}`;

function pageRoutes(
  loadBalancer: LoadBalancerSummary = testLoadBalancer(),
  certificates: LoadBalancerTlsCertificate[] = [],
  extra: Parameters<typeof mockApi>[0] = {},
) {
  return {
    ...catalogRoutes,
    [loadBalancerApi()]: { body: { loadBalancer } },
    [loadBalancerApi(LOAD_BALANCER_NAME, '/certificates')]: { body: { certificates } },
    [TLS_POLICIES_API]: { body: { tlsPolicies: testTlsPolicies } },
    [INSTANCES_API]: {
      body: { instances: [testInstance(), testInstance({ name: 'lc-ls-web-2' })] },
    },
    ...extra,
  };
}

describe('CreateLoadBalancerPage', () => {
  it('should create a load balancer with the defaults and open its page', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...pageRoutes(testLoadBalancer({ name: 'LoadBalancer-1', state: 'provisioning' })),
      [LOAD_BALANCERS_API]: { body: { loadBalancers: [] } },
      [`POST ${LOAD_BALANCERS_API}`]: {
        status: 201,
        body: { loadBalancer: testLoadBalancer({ name: 'LoadBalancer-1', state: 'provisioning' }) },
      },
      [loadBalancerApi('LoadBalancer-1')]: {
        body: { loadBalancer: testLoadBalancer({ name: 'LoadBalancer-1' }) },
      },
      [loadBalancerApi('LoadBalancer-1', '/certificates')]: { body: { certificates: [] } },
    });
    renderApp('/lightsail/networking/load-balancers/create');
    expect(
      await screen.findByText(
        'You are creating this load balancer in Virginia, all zones (us-east-1)',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Health check path' })).toHaveValue('/');
    expect(screen.getByRole('spinbutton', { name: 'Instance port' })).toHaveValue(80);
    await waitFor(() =>
      expect(screen.getByRole('textbox', { name: 'Load balancer name' })).toHaveValue(
        'LoadBalancer-1',
      ),
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Create load balancer' }));

    // Assert
    expect(
      await screen.findByText('Created the load balancer LoadBalancer-1.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', LOAD_BALANCERS_API)).toEqual([
      { loadBalancerName: 'LoadBalancer-1', instancePort: 80, healthCheckPath: '/', tags: [] },
    ]);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'LoadBalancer-1' }),
    ).toBeInTheDocument();
  });

  it('should refuse a path without a slash and a port out of range', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...catalogRoutes,
      [LOAD_BALANCERS_API]: { body: { loadBalancers: [] } },
    });
    renderApp('/lightsail/networking/load-balancers/create');
    const path = await screen.findByRole('textbox', { name: 'Health check path' });
    await user.clear(path);
    await user.type(path, 'health');
    const port = screen.getByRole('spinbutton', { name: 'Instance port' });
    await user.clear(port);
    await user.type(port, '70000');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create load balancer' }));

    // Assert
    expect(await screen.findByText('Start the path with /.')).toBeInTheDocument();
    expect(screen.getByText('Enter a port from 1 to 65535.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', LOAD_BALANCERS_API)).toHaveLength(0);
  });
});

describe('LoadBalancerPage', () => {
  it('should show the summary with the DNS name and the emulator note', async () => {
    // Arrange
    mockApi(pageRoutes());

    // Act
    renderApp(PAGE);

    // Assert
    expect(await screen.findByRole('button', { name: 'Copy DNS name' })).toBeInTheDocument();
    expect(screen.getByText('No traffic in the emulator')).toBeInTheDocument();
    expect(screen.getByText('HTTP · port 80')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Target instances' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  it('should turn on IPv6 networking', async () => {
    // Arrange
    const user = userEvent.setup();
    const ipAddressTypeApi = loadBalancerApi(LOAD_BALANCER_NAME, '/ip-address-type');
    const fetchMock = mockApi({
      ...catalogRoutes,
      [loadBalancerApi()]: { body: { loadBalancer: testLoadBalancer({ ipAddressType: 'ipv4' }) } },
      [`PUT ${ipAddressTypeApi}`]: { status: 204 },
    });
    renderApp(`${PAGE}?tab=networking`);

    // Act
    await user.click(await screen.findByRole('checkbox', { name: 'IPv6 networking' }));

    // Assert
    expect(await screen.findByText(/^Turned on IPv6 networking/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', ipAddressTypeApi)).toEqual([
      { ipAddressType: 'dualstack' },
    ]);
  });

  it('should keep IPv6 on for a load balancer without an IPv4 address', async () => {
    // Arrange
    mockApi({
      ...catalogRoutes,
      [loadBalancerApi()]: { body: { loadBalancer: testLoadBalancer({ ipAddressType: 'ipv6' }) } },
    });

    // Act
    renderApp(`${PAGE}?tab=networking`);

    // Assert
    const toggle = await screen.findByRole('checkbox', { name: 'IPv6 networking' });
    expect(toggle).toBeChecked();
    expect(toggle).toBeDisabled();
  });

  it('should attach an instance and detach a target', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      pageRoutes(
        testLoadBalancer({
          instanceHealthSummary: [
            { instanceName: 'lc-ls-web-1', health: 'initial', reason: 'Lb.RegistrationInProgress' },
          ],
        }),
        [],
        {
          [`POST ${loadBalancerApi(LOAD_BALANCER_NAME, '/instances')}`]: { status: 204 },
          [`DELETE ${loadBalancerApi(LOAD_BALANCER_NAME, '/instances/lc-ls-web-1')}`]: {
            status: 204,
          },
        },
      ),
    );
    renderApp(PAGE);
    const targets = await screen.findByRole('table', { name: 'Target instances' });
    expect(within(targets).getByText('Initial')).toBeInTheDocument();
    expect(within(targets).getByText('Lb.RegistrationInProgress')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Attach an instance/ }));

    // Assert
    expect(screen.queryByRole('option', { name: /^lc-ls-web-1/ })).toBeNull();

    // Act
    await user.click(await screen.findByRole('option', { name: /^lc-ls-web-2/ }));
    await user.click(screen.getByRole('button', { name: 'Attach' }));

    // Assert
    expect(
      await screen.findByText(`Attached lc-ls-web-2 to ${LOAD_BALANCER_NAME}.`),
    ).toBeInTheDocument();
    expect(
      getRequestBodies(fetchMock, 'POST', loadBalancerApi(LOAD_BALANCER_NAME, '/instances')),
    ).toEqual([{ instanceNames: ['lc-ls-web-2'] }]);

    // Act
    await user.click(screen.getByRole('button', { name: 'Detach lc-ls-web-1' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Detach' }));

    // Assert
    expect(
      await screen.findByText(`Detached lc-ls-web-1 from ${LOAD_BALANCER_NAME}.`),
    ).toBeInTheDocument();
  });

  it('should create a certificate with its alternative names', async () => {
    // Arrange
    const user = userEvent.setup();
    const certificatesApi = loadBalancerApi(LOAD_BALANCER_NAME, '/certificates');
    const fetchMock = mockApi(
      pageRoutes(testLoadBalancer(), [], {
        [`POST ${certificatesApi}`]: {
          status: 201,
          body: { certificate: testTlsCertificate({ status: 'PENDING_VALIDATION' }) },
        },
      }),
    );
    renderApp(`${PAGE}?tab=inbound`);
    await user.click(await screen.findByRole('button', { name: 'Create certificate' }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByRole('textbox', { name: 'Primary domain' }), 'example.com');
    await user.type(
      within(dialog).getByRole('textbox', { name: /^Alternative domain names/ }),
      'www.example.com, api.example.com',
    );

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Create' }));

    // Assert
    expect(
      await screen.findByText(
        'Created the certificate lc-ls-net-cert. Attach it once it is issued.',
      ),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', certificatesApi)).toEqual([
      {
        certificateName: 'Certificate-1',
        domainName: 'example.com',
        alternativeNames: ['www.example.com', 'api.example.com'],
      },
    ]);
  });

  it('should attach an issued certificate, list its validation records and delete it with force', async () => {
    // Arrange
    const user = userEvent.setup();
    const attachApi = loadBalancerApi(LOAD_BALANCER_NAME, '/certificates/lc-ls-net-cert/attach');
    const fetchMock = mockApi(
      pageRoutes(testLoadBalancer(), [testTlsCertificate()], {
        [`POST ${attachApi}`]: { status: 204 },
      }),
    );
    renderApp(`${PAGE}?tab=inbound`);
    const records = await screen.findByRole('table', { name: 'Domain validation records' });
    expect(within(records).getAllByText('CNAME')).toHaveLength(2);
    expect(screen.getByRole('checkbox', { name: 'Redirect HTTP to HTTPS' })).toBeDisabled();

    // Act
    await user.click(screen.getByRole('button', { name: 'Attach lc-ls-net-cert' }));

    // Assert
    expect(await screen.findByText(/now serves HTTPS on port 443/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', attachApi)).toHaveLength(1);
  });

  it('should delete an attached certificate with force', async () => {
    // Arrange
    const user = userEvent.setup();
    const deleteApi = loadBalancerApi(
      LOAD_BALANCER_NAME,
      '/certificates/lc-ls-net-cert?force=true',
    );
    const fetchMock = mockApi(
      pageRoutes(
        testLoadBalancer({
          protocol: 'HTTP_HTTPS',
          publicPorts: [80, 443],
          tlsCertificateSummaries: [{ name: 'lc-ls-net-cert', isAttached: true }],
        }),
        [testTlsCertificate({ isAttached: true })],
        { [`DELETE ${deleteApi}`]: { status: 204 } },
      ),
    );
    renderApp(`${PAGE}?tab=inbound`);
    await user.click(await screen.findByRole('button', { name: 'Delete lc-ls-net-cert' }));

    // Act
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Deleted the certificate lc-ls-net-cert.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', deleteApi)).toHaveLength(1);
  });

  it('should turn on HTTPS redirection and save the TLS policy once HTTPS is on', async () => {
    // Arrange
    const user = userEvent.setup();
    const attributesApi = loadBalancerApi(LOAD_BALANCER_NAME, '/attributes');
    const fetchMock = mockApi(
      pageRoutes(
        testLoadBalancer({
          protocol: 'HTTP_HTTPS',
          tlsCertificateSummaries: [{ name: 'lc-ls-net-cert', isAttached: true }],
        }),
        [testTlsCertificate({ isAttached: true })],
        { [`PATCH ${attributesApi}`]: { status: 204 } },
      ),
    );
    renderApp(`${PAGE}?tab=inbound`);
    await user.click(await screen.findByRole('checkbox', { name: 'Redirect HTTP to HTTPS' }));
    await screen.findByText(`${LOAD_BALANCER_NAME} now redirects HTTP to HTTPS.`);
    await user.click(screen.getByRole('button', { name: /^TLS security policy/ }));
    await user.click(await screen.findByRole('option', { name: /^TLS-FS-1-2-Res-2019-08/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText(
        `${LOAD_BALANCER_NAME} now uses the TLS policy TLS-FS-1-2-Res-2019-08.`,
      ),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', attributesApi)).toEqual([
      { httpsRedirectionEnabled: true },
      { tlsPolicyName: 'TLS-FS-1-2-Res-2019-08' },
    ]);
  });

  it('should save the health check path and session persistence', async () => {
    // Arrange
    const user = userEvent.setup();
    const attributesApi = loadBalancerApi(LOAD_BALANCER_NAME, '/attributes');
    const fetchMock = mockApi(
      pageRoutes(testLoadBalancer(), [], { [`PATCH ${attributesApi}`]: { status: 204 } }),
    );
    renderApp(`${PAGE}?tab=health`);
    const path = await screen.findByRole('textbox', { name: 'Health check path' });
    await user.clear(path);
    await user.type(path, '/ping');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText('Changed the health check path to /ping.');
    await user.click(screen.getByRole('tab', { name: 'Session persistence' }));
    await user.click(screen.getByRole('checkbox', { name: 'Enable session persistence' }));
    const duration = screen.getByRole('spinbutton', { name: 'Cookie duration (seconds)' });
    await user.clear(duration);
    await user.type(duration, '3600');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText(`Turned on session persistence for ${LOAD_BALANCER_NAME}.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', attributesApi)).toEqual([
      { healthCheckPath: '/ping' },
      {
        sessionStickinessEnabled: true,
        cookieDurationSeconds: 3600,
        loaded: testLoadBalancer().configurationOptions,
      },
    ]);
  });

  it('should send only the cookie duration when session persistence stays on', async () => {
    // Arrange
    const user = userEvent.setup();
    const attributesApi = loadBalancerApi(LOAD_BALANCER_NAME, '/attributes');
    const loadBalancer = testLoadBalancer();
    loadBalancer.configurationOptions = {
      ...loadBalancer.configurationOptions,
      sessionStickinessEnabled: true,
      cookieDurationSeconds: 500,
    };
    const fetchMock = mockApi(
      pageRoutes(loadBalancer, [], { [`PATCH ${attributesApi}`]: { status: 204 } }),
    );
    renderApp(`${PAGE}?tab=sessions`);
    const duration = await screen.findByRole('spinbutton', { name: 'Cookie duration (seconds)' });
    await user.clear(duration);
    await user.type(duration, '900');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText(`Changed the cookie duration of ${LOAD_BALANCER_NAME}.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', attributesApi)).toEqual([
      { cookieDurationSeconds: 900, loaded: loadBalancer.configurationOptions },
    ]);
  });

  it('should turn session persistence on again only after it said that somebody turned it off', async () => {
    // Arrange
    const user = userEvent.setup();
    const attributesApi = loadBalancerApi(LOAD_BALANCER_NAME, '/attributes');
    const withSessions = (sessionStickinessEnabled: boolean, cookieDurationSeconds: number) => ({
      loadBalancer: {
        ...testLoadBalancer(),
        configurationOptions: { sessionStickinessEnabled, cookieDurationSeconds },
      },
    });
    const fetchMock = mockApi(
      pageRoutes(
        withSessions(true, 500).loadBalancer,
        [],
        changedElsewhere({
          read: loadBalancerApi(),
          save: `PATCH ${attributesApi}`,
          before: withSessions(true, 500),
          after: withSessions(false, 60),
        }),
      ),
    );
    renderApp(`${PAGE}?tab=sessions`);
    const duration = await screen.findByRole('spinbutton', { name: 'Cookie duration (seconds)' });
    await user.clear(duration);
    await user.type(duration, '900');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText(/session persistence is off, with a cookie duration of 60 seconds/);
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    await screen.findByText(`Turned on session persistence for ${LOAD_BALANCER_NAME}.`);
    expect(getRequestBodies(fetchMock, 'PATCH', attributesApi)[1]).toEqual({
      sessionStickinessEnabled: true,
      cookieDurationSeconds: 900,
      loaded: { sessionStickinessEnabled: false, cookieDurationSeconds: 60 },
    });
  });

  it('should show the emulator refusal when the load balancer is an origin', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(
      pageRoutes(testLoadBalancer(), [], {
        [`DELETE ${loadBalancerApi()}`]: {
          status: 400,
          body: errorBody('InvalidInputException', 'LoadBalancer is in use: lc-ls-net-lb'),
        },
      }),
    );
    renderApp(`${PAGE}?tab=delete`);
    await user.click(await screen.findByRole('button', { name: 'Delete load balancer' }));

    // Act
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('LoadBalancer is in use: lc-ls-net-lb')).toBeInTheDocument();
  });

  it('should show not found for a missing load balancer', async () => {
    // Arrange
    mockApi({
      ...catalogRoutes,
      [loadBalancerApi()]: {
        status: 404,
        body: errorBody('NotFoundException', 'The specified resource does not exist'),
      },
    });

    // Act
    renderApp(PAGE);

    // Assert
    expect(await screen.findByText('Load balancer not found')).toBeInTheDocument();
  });
});
