import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import {
  CONTAINER_SERVICES_API,
  SERVICE_NAME,
  testContainerService,
} from '../../containers/containers-test-data';
import { catalogRoutes, testInstance } from '../../lightsail-test-data';
import type { CertificateSummary } from '../../lightsail-types';
import {
  testWebAddress,
  WEB_ADDRESSES_API,
  webAddressApi,
} from '../../web-addresses/web-addresses-test-data';
import {
  BUCKETS_API,
  CERTIFICATES_API,
  DISTRIBUTION_BUNDLES_API,
  DISTRIBUTION_NAME,
  DISTRIBUTIONS_API,
  distributionApi,
  INSTANCES_API,
  LOAD_BALANCERS_API,
  testDistribution,
  testDistributionPlans,
  testLoadBalancer,
} from '../networking-test-data';
import type { DistributionSummary } from '../networking-types';

const PAGE = `/lightsail/networking/distributions/${DISTRIBUTION_NAME}`;

function testCertificate(overrides: Partial<CertificateSummary> = {}): CertificateSummary {
  return {
    name: 'lc-ls-net-cdn-cert',
    arn: 'arn:aws:lightsail:us-east-1:000000000000:Certificate/fa455d79',
    domainName: 'cdn.example.com',
    subjectAlternativeNames: ['static.example.com'],
    status: 'ISSUED',
    inUseResourceCount: 0,
    createdAt: '2026-11-21T14:19:45.434Z',
    issuedAt: '2026-11-21T14:19:45.934Z',
    notAfter: null,
    domainValidationRecords: [],
    tags: [],
    ...overrides,
  };
}

function originRoutes() {
  return {
    [INSTANCES_API]: { body: { instances: [testInstance()] } },
    [BUCKETS_API]: { body: { buckets: [] } },
    [LOAD_BALANCERS_API]: { body: { loadBalancers: [testLoadBalancer()] } },
  };
}

function pageRoutes(
  distribution: DistributionSummary = testDistribution(),
  extra: Parameters<typeof mockApi>[0] = {},
) {
  return {
    ...catalogRoutes,
    ...originRoutes(),
    [DISTRIBUTION_BUNDLES_API]: { body: { bundles: testDistributionPlans } },
    [distributionApi()]: { body: { distribution } },
    [distributionApi(DISTRIBUTION_NAME, '/cache-reset')]: { body: { cacheReset: null } },
    [CERTIFICATES_API]: {
      body: {
        certificates: [
          testCertificate(),
          testCertificate({ name: 'lc-ls-net-pending', status: 'PENDING_VALIDATION' }),
        ],
      },
    },
    ...extra,
  };
}

async function choose(user: ReturnType<typeof userEvent.setup>, label: RegExp, option: RegExp) {
  await user.click(screen.getByRole('button', { name: label }));
  await user.click(await screen.findByRole('option', { name: option }));
}

describe('CreateDistributionPage', () => {
  function mockCreateForm(extra: Parameters<typeof mockApi>[0] = {}) {
    return mockApi({
      ...pageRoutes(testDistribution({ name: 'Distribution-1', status: 'InProgress' })),
      [DISTRIBUTIONS_API]: { body: { distributions: [] } },
      [`POST ${DISTRIBUTIONS_API}`]: {
        status: 201,
        body: { distribution: testDistribution({ name: 'Distribution-1', status: 'InProgress' }) },
      },
      [distributionApi('Distribution-1')]: {
        body: { distribution: testDistribution({ name: 'Distribution-1' }) },
      },
      [distributionApi('Distribution-1', '/cache-reset')]: { body: { cacheReset: null } },
      ...extra,
    });
  }

  it('should create a distribution for an instance with the chosen preset, plan and override', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateForm();
    renderApp('/lightsail/networking/distributions/create');
    await screen.findByRole('heading', { level: 2, name: /Choose your origin/ });
    await waitFor(() =>
      expect(screen.getByRole('textbox', { name: 'Distribution name' })).toHaveValue(
        'Distribution-1',
      ),
    );
    await choose(user, /^Origin Origin Choose/, /^lc-ls-web-1/);
    await choose(user, /^Origin protocol policy/, /^HTTPS only/);
    await user.click(screen.getByRole('radio', { name: /^Best for dynamic content/ }));
    await user.click(screen.getByRole('button', { name: 'Add override' }));
    await user.type(screen.getByRole('textbox', { name: 'Path 1' }), 'static/*');
    const wafBefore = screen.getByRole('checkbox', { name: /^Enable WAF/ });
    const isWafOffered = !wafBefore.hasAttribute('disabled');
    await user.click(screen.getByRole('radio', { name: /^\$5 USD per month/ }));
    await user.click(screen.getByRole('checkbox', { name: /^Enable WAF/ }));
    await user.click(screen.getByRole('radio', { name: /^IPv4/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Create distribution' }));

    // Assert
    expect(isWafOffered).toBe(false);
    expect(await screen.findByText('Created the distribution Distribution-1.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', DISTRIBUTIONS_API)).toEqual([
      {
        distributionName: 'Distribution-1',
        origin: { name: 'lc-ls-web-1', regionName: 'us-east-1', protocolPolicy: 'https-only' },
        defaultCacheBehavior: { behavior: 'cache' },
        cacheBehaviorSettings: {
          defaultTTL: 0,
          minimumTTL: 0,
          maximumTTL: 31_536_000,
          allowedHTTPMethods: 'GET,HEAD,OPTIONS,PUT,PATCH,POST,DELETE',
          cachedHTTPMethods: 'GET,HEAD',
          forwardedCookies: { option: 'all', cookiesAllowList: [] },
          forwardedHeaders: { option: 'none', headersAllowList: [] },
          forwardedQueryStrings: { option: true, queryStringsAllowList: [] },
        },
        cacheBehaviors: [{ path: 'static/*', behavior: 'cache' }],
        bundleId: 'medium_1_0',
        isWafEnabled: true,
        ipAddressType: 'ipv4',
        tags: [],
      },
    ]);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Distribution-1' }),
    ).toBeInTheDocument();
  });

  it('should reach an IPv6-only instance over IPv6', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateForm({
      [INSTANCES_API]: {
        body: { instances: [testInstance({ ipAddressType: 'ipv6', publicIpAddress: null })] },
      },
    });
    renderApp('/lightsail/networking/distributions/create');
    await screen.findByRole('heading', { level: 2, name: /Choose your origin/ });

    // Act
    await choose(user, /^Origin Origin Choose/, /^lc-ls-web-1/);
    await user.click(screen.getByRole('button', { name: /^Origin IP address type/ }));
    const ipv4Option = await screen.findByRole('option', { name: /^IPv4-only/ });
    const isIpv4Disabled = ipv4Option.getAttribute('aria-disabled');
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Create distribution' }));

    // Assert
    expect(isIpv4Disabled).toBe('true');
    await screen.findByText('Created the distribution Distribution-1.');
    expect(getRequestBodies(fetchMock, 'POST', DISTRIBUTIONS_API)).toMatchObject([
      { origin: { name: 'lc-ls-web-1', ipAddressType: 'ipv6' } },
    ]);
  });

  it.each([
    ['go back to IPv4 for a dual-stack instance', false, 'ipv4'],
    ['keep the IP address type that the user chose', true, 'ipv6'],
  ])('should %s after an IPv6-only one', async (_title, isTypeChosen, ipAddressType) => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateForm({
      [INSTANCES_API]: {
        body: {
          instances: [
            testInstance({ ipAddressType: 'ipv6', publicIpAddress: null }),
            testInstance({ name: 'lc-ls-dual', ipAddressType: 'dualstack' }),
          ],
        },
      },
    });
    renderApp('/lightsail/networking/distributions/create');
    await screen.findByRole('heading', { level: 2, name: /Choose your origin/ });
    if (isTypeChosen) await choose(user, /^Origin IP address type/, /^IPv6-only/);
    await choose(user, /^Origin Origin Choose/, /^lc-ls-web-1/);

    // Act
    await choose(user, /^Origin Origin lc-ls-web-1/, /^lc-ls-dual/);
    await user.click(screen.getByRole('button', { name: 'Create distribution' }));

    // Assert
    await screen.findByText('Created the distribution Distribution-1.');
    expect(getRequestBodies(fetchMock, 'POST', DISTRIBUTIONS_API)).toMatchObject([
      { origin: { name: 'lc-ls-dual', ipAddressType } },
    ]);
  });

  it('should create a web address with the distribution once its name is right', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateForm();
    renderApp('/lightsail/networking/distributions/create');
    await screen.findByRole('heading', { level: 2, name: /Choose your origin/ });
    await choose(user, /^Origin Origin Choose/, /^lc-ls-web-1/);
    await user.click(screen.getByRole('checkbox', { name: /^Add a web address/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Create distribution' }));
    const missingName = screen.getByText('Enter a web address name.');
    await user.type(screen.getByRole('textbox', { name: 'Web address name' }), 'mysite');
    await user.click(screen.getByRole('button', { name: 'Create distribution' }));

    // Assert
    expect(missingName).not.toBeInTheDocument();
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', DISTRIBUTIONS_API)).toMatchObject([
        { webAddressName: 'mysite' },
      ]),
    );
  });

  it('should ask for an origin before calling the API', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateForm();
    renderApp('/lightsail/networking/distributions/create');
    await screen.findByRole('heading', { level: 2, name: /Choose your origin/ });
    await user.click(screen.getByRole('radio', { name: 'Load balancer' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Create distribution' }));

    // Assert
    expect(await screen.findByText('Choose a load balancer.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', DISTRIBUTIONS_API)).toHaveLength(0);
  });

  it('should show the emulator message when the create fails, until a later try works', async () => {
    // Arrange
    const user = userEvent.setup();
    let isOriginMissing = true;
    mockCreateForm({
      [`POST ${DISTRIBUTIONS_API}`]: () =>
        isOriginMissing
          ? {
              status: 404,
              body: errorBody('NotFoundException', 'The origin does not exist: lc-ls-web-1'),
            }
          : { status: 201, body: { distribution: testDistribution({ name: 'Distribution-1' }) } },
    });
    renderApp('/lightsail/networking/distributions/create');
    await screen.findByRole('heading', { level: 2, name: /Choose your origin/ });
    await choose(user, /^Origin Origin Choose/, /^lc-ls-web-1/);

    // Act
    await user.click(screen.getByRole('button', { name: 'Create distribution' }));

    // Assert
    expect(await screen.findByText('The origin does not exist: lc-ls-web-1')).toBeInTheDocument();

    // Act
    isOriginMissing = false;
    await user.click(screen.getByRole('button', { name: 'Create distribution' }));

    // Assert
    expect(await screen.findByText('Created the distribution Distribution-1.')).toBeInTheDocument();
    expect(screen.queryByText('The origin does not exist: lc-ls-web-1')).not.toBeInTheDocument();
  });
});

describe('DistributionPage', () => {
  it('should show the domain with the note and disable the distribution', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      pageRoutes(testDistribution(), { [`PATCH ${distributionApi()}`]: { status: 204 } }),
    );
    renderApp(PAGE);
    expect(await screen.findByRole('button', { name: 'Copy Default domain' })).toBeInTheDocument();
    expect(screen.getByText('No content delivery in the emulator')).toBeInTheDocument();
    expect(await screen.findByText('$2.50 USD per month, 50 GB transfer')).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', { name: 'Disable distribution' }));

    // Assert
    expect(
      await screen.findByText(`Disabling the distribution ${DISTRIBUTION_NAME}.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', distributionApi())).toEqual([{ isEnabled: false }]);
  });

  it('should warn when the instance lost the address that the distribution connects to', async () => {
    // Arrange
    mockApi(
      pageRoutes(undefined, {
        [INSTANCES_API]: {
          body: { instances: [testInstance({ ipAddressType: 'ipv6', publicIpAddress: null })] },
        },
      }),
    );

    // Act
    renderApp(`${PAGE}?tab=origin`);

    // Assert
    expect(
      await screen.findByText(
        "lc-ls-web-1 has no IPv4 address. The distribution can't reach it like this.",
      ),
    ).toBeVisible();
  });

  it('should change the origin to a load balancer', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      pageRoutes(testDistribution(), { [`PATCH ${distributionApi()}`]: { status: 204 } }),
    );
    renderApp(`${PAGE}?tab=origin`);
    await screen.findByRole('heading', { name: 'Current origin' });
    expect(screen.getByRole('link', { name: 'lc-ls-web-1' })).toHaveAttribute(
      'href',
      '/lightsail/instances/lc-ls-web-1',
    );
    await user.click(screen.getByRole('radio', { name: 'Load balancer' }));
    await choose(user, /^Origin Origin Choose/, /^lc-ls-net-lb/);

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText(
        `The distribution ${DISTRIBUTION_NAME} now uses lc-ls-net-lb as its origin.`,
      ),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', distributionApi())).toEqual([
      {
        origin: { name: 'lc-ls-net-lb', regionName: 'us-east-1', protocolPolicy: 'http-only' },
        loaded: { origin: testDistribution().origin },
      },
    ]);
  });

  it('should change the origin to a container service, which takes no protocol', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      pageRoutes(testDistribution(), {
        [CONTAINER_SERVICES_API]: { body: { containerServices: [testContainerService()] } },
        [`PATCH ${distributionApi()}`]: { status: 204 },
      }),
    );
    renderApp(`${PAGE}?tab=origin`);
    await user.click(await screen.findByRole('radio', { name: 'Container service' }));

    // Act
    await user.click(screen.getByRole('button', { name: /^Origin/ }));
    await user.click(await screen.findByRole('option', { name: new RegExp(SERVICE_NAME) }));
    const hasProtocol = screen.queryByRole('button', { name: /^Origin protocol policy/ }) !== null;
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(hasProtocol).toBe(false);
    expect(
      await screen.findByText(new RegExp(`now uses ${SERVICE_NAME} as its origin`)),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', distributionApi())).toMatchObject([
      { origin: { name: SERVICE_NAME, regionName: 'us-east-1' } },
    ]);
  });

  it('should keep the chosen protocol when the origin changed elsewhere, and save it then', async () => {
    // Arrange
    const user = userEvent.setup();
    const before = testDistribution();
    const origin = { ...testDistribution().origin!, name: 'lc-ls-other', responseTimeout: 55 };
    const fetchMock = mockApi(
      pageRoutes(
        before,
        changedElsewhere({
          read: `GET ${distributionApi()}`,
          save: `PATCH ${distributionApi()}`,
          before: { distribution: before },
          after: { distribution: { ...before, origin } },
        }),
      ),
    );
    renderApp(`${PAGE}?tab=origin`);
    await screen.findByRole('heading', { name: 'Change origin' });
    await choose(user, /^Origin protocol policy/, /^HTTPS only/);

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText('The origin changed since you opened this page'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Saving again replaces lc-ls-other \(Instance, HTTP only, IPv4-only\)\./),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Origin protocol policy/ })).toHaveTextContent(
      'HTTPS only',
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByText(
      `The distribution ${DISTRIBUTION_NAME} now uses lc-ls-web-1 as its origin.`,
    );
    const input = { name: 'lc-ls-web-1', regionName: 'us-east-1', protocolPolicy: 'https-only' };
    expect(getRequestBodies(fetchMock, 'PATCH', distributionApi())).toEqual([
      { origin: input, loaded: { origin: before.origin } },
      { origin: input, loaded: { origin } },
    ]);
  });

  it('should save the changed TTL, and after a change elsewhere also the TTL next to it', async () => {
    // Arrange
    const user = userEvent.setup();
    const before = testDistribution();
    const after = testDistribution({
      cacheBehaviorSettings: { ...before.cacheBehaviorSettings!, maximumTTL: 600 },
      cacheBehaviors: [{ path: 'api/*', behavior: 'dont-cache' }],
    });
    const fetchMock = mockApi(
      pageRoutes(
        before,
        changedElsewhere({
          read: `GET ${distributionApi()}`,
          save: `PATCH ${distributionApi()}`,
          before: { distribution: before },
          after: { distribution: after },
        }),
      ),
    );
    renderApp(`${PAGE}?tab=caching`);
    const save = await screen.findByRole('button', { name: 'Save changes' });
    expect(save).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Cache settings' }));
    const defaultTtl = screen.getByRole('spinbutton', { name: /^Default TTL/ });
    await user.clear(defaultTtl);
    await user.type(defaultTtl, '300');

    // Act
    await user.click(save);

    // Assert
    expect(
      await screen.findByText('The caching changed since you opened this page'),
    ).toBeInTheDocument();
    expect(defaultTtl).toHaveValue(300);
    expect(await screen.findByRole('textbox', { name: 'Path 1' })).toHaveValue('api/*');
    expect(
      screen.getByText(
        /replaces these: Default TTL \(seconds\): 86400; Maximum TTL \(seconds\): 600\./,
      ),
    ).toBeInTheDocument();

    // Act
    await user.click(save);

    // Assert
    await screen.findByText(`Saved the caching of ${DISTRIBUTION_NAME}.`);
    const stored = ({
      defaultCacheBehavior,
      cacheBehaviorSettings,
      cacheBehaviors,
    }: DistributionSummary) => ({
      defaultCacheBehavior,
      cacheBehaviorSettings,
      cacheBehaviors,
    });
    expect(getRequestBodies(fetchMock, 'PATCH', distributionApi())).toEqual([
      { cacheBehaviorSettings: { defaultTTL: 300 }, loaded: stored(before) },
      {
        cacheBehaviorSettings: { defaultTTL: 300, maximumTTL: 31_536_000 },
        loaded: stored(after),
      },
    ]);
  });

  it('should save the caching with the default behavior and an override, then reset the cache', async () => {
    // Arrange
    const user = userEvent.setup();
    const resetApi = distributionApi(DISTRIBUTION_NAME, '/cache-reset');
    const fetchMock = mockApi(
      pageRoutes(testDistribution(), {
        [`PATCH ${distributionApi()}`]: { status: 204 },
        [`POST ${resetApi}`]: {
          status: 201,
          body: { cacheReset: { status: 'InProgress', createdAt: '2026-11-21T14:19:20.137Z' } },
        },
      }),
    );
    renderApp(`${PAGE}?tab=caching`);
    expect(await screen.findByText('The cache has not been reset yet.')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /^Cache nothing/ }));
    await user.click(screen.getByRole('button', { name: 'Add override' }));
    await user.type(screen.getByRole('textbox', { name: 'Path 1' }), 'images/*');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText(`Saved the caching of ${DISTRIBUTION_NAME}.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', distributionApi())).toEqual([
      {
        defaultCacheBehavior: { behavior: 'dont-cache' },
        cacheBehaviors: [{ path: 'images/*', behavior: 'cache' }],
        loaded: {
          defaultCacheBehavior: testDistribution().defaultCacheBehavior,
          cacheBehaviorSettings: testDistribution().cacheBehaviorSettings,
          cacheBehaviors: [],
        },
      },
    ]);

    // Act
    await user.click(screen.getByRole('button', { name: 'Reset cache' }));

    // Assert
    expect(
      await screen.findByText(`Resetting the cache of ${DISTRIBUTION_NAME}.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', resetApi)).toHaveLength(1);
  });

  it('should attach only an issued certificate and detach the attached one', async () => {
    // Arrange
    const user = userEvent.setup();
    const certificateApi = distributionApi(DISTRIBUTION_NAME, '/certificate');
    const fetchMock = mockApi(
      pageRoutes(testDistribution(), { [`POST ${certificateApi}`]: { status: 204 } }),
    );
    renderApp(`${PAGE}?tab=domains`);
    await screen.findByRole('heading', { name: 'Custom domains' });
    await user.click(screen.getByRole('button', { name: /^Certificate/ }));

    // Assert
    expect(screen.queryByRole('option', { name: /lc-ls-net-pending/ })).toBeNull();

    // Act
    await user.click(await screen.findByRole('option', { name: /^lc-ls-net-cdn-cert/ }));
    await user.click(screen.getByRole('button', { name: 'Attach' }));

    // Assert
    expect(
      await screen.findByText(
        `Attached the certificate lc-ls-net-cdn-cert to ${DISTRIBUTION_NAME}.`,
      ),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', certificateApi)).toEqual([
      { certificateName: 'lc-ls-net-cdn-cert' },
    ]);
  });

  it('should show the attached certificate with its domains', async () => {
    // Arrange
    mockApi(
      pageRoutes(
        testDistribution({
          certificateName: 'lc-ls-net-cdn-cert',
          alternativeDomainNames: ['cdn.example.com', 'static.example.com'],
        }),
      ),
    );

    // Act
    renderApp(`${PAGE}?tab=domains`);

    // Assert
    expect(await screen.findByText('cdn.example.com, static.example.com')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Detach certificate' })).toBeInTheDocument();
  });

  it('should attach an unattached web address', async () => {
    // Arrange
    const user = userEvent.setup();
    const attachApi = webAddressApi('mysite', '/attach');
    const fetchMock = mockApi(
      pageRoutes(testDistribution(), {
        [WEB_ADDRESSES_API]: {
          body: {
            webAddresses: [testWebAddress(), testWebAddress({ name: 'shop', state: 'ATTACHED' })],
          },
        },
        [`POST ${attachApi}`]: { status: 204 },
      }),
    );
    renderApp(`${PAGE}?tab=domains`);
    await user.click(await screen.findByRole('button', { name: /^Select web address/ }));

    // Act
    await user.click(await screen.findByRole('option', { name: 'mysite.amazonlightsail.com' }));
    await user.dblClick(screen.getByRole('button', { name: 'Attach web address' }));

    // Assert
    expect(
      await screen.findByText(`Attaching mysite.amazonlightsail.com to ${DISTRIBUTION_NAME}.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', attachApi)).toEqual([
      { distributionName: DISTRIBUTION_NAME },
    ]);
  });

  describe('with a web address', () => {
    const webAddress = { name: 'mysite', state: 'Attached', errorDetails: null };
    const withWebAddress = testDistribution({ webAddress });
    const attachedWebAddress = testWebAddress({
      state: 'ATTACHED',
      attachedResource: { arn: 'arn:cdn', name: DISTRIBUTION_NAME },
    });
    const routes = pageRoutes(withWebAddress, {
      [WEB_ADDRESSES_API]: { body: { webAddresses: [attachedWebAddress] } },
      [`POST ${webAddressApi('mysite', '/detach')}`]: { status: 204 },
    });

    it('should detach it, and offer no certificate until then', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(routes);
      renderApp(`${PAGE}?tab=domains`);
      const customDomainsText = await screen.findByText(
        /uses the web address mysite\.amazonlightsail\.com\. Detach it to use custom domains/,
      );
      const detachButton = screen.getByRole('button', { name: 'Detach web address' });
      await waitFor(() => expect(detachButton).toBeEnabled());

      // Act
      await user.click(detachButton);
      const dialog = await screen.findByRole('dialog');
      await user.click(within(dialog).getByRole('button', { name: 'Detach' }));

      // Assert
      expect(customDomainsText).toBeInTheDocument();
      expect(await screen.findByText(/^Detaching mysite/)).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', webAddressApi('mysite', '/detach'))).toEqual([
        { loaded: { resourceArn: 'arn:cdn' } },
      ]);
    });

    it('should say in the dialog that it was detached elsewhere', async () => {
      // Arrange
      const user = userEvent.setup();
      let isDetached = false;
      const detachApi = webAddressApi('mysite', '/detach');
      mockApi({
        ...routes,
        [distributionApi()]: () => ({
          body: { distribution: isDetached ? testDistribution() : withWebAddress },
        }),
        [WEB_ADDRESSES_API]: () => ({
          body: { webAddresses: [isDetached ? testWebAddress() : attachedWebAddress] },
        }),
        [`POST ${detachApi}`]: () => {
          isDetached = true;
          return { status: 409, body: errorBody('ChangedSinceOpened', 'It changed.') };
        },
      });
      renderApp(`${PAGE}?tab=domains`);
      const detachButton = await screen.findByRole('button', { name: 'Detach web address' });
      await waitFor(() => expect(detachButton).toBeEnabled());

      // Act
      await user.click(detachButton);
      const dialog = await screen.findByRole('dialog');
      await user.click(within(dialog).getByRole('button', { name: 'Detach' }));

      // Assert
      const text = await within(dialog).findByText(/^Nothing was detached\./);
      expect(text).toHaveTextContent('It is not attached to a distribution now.');
      expect(await screen.findByRole('button', { name: 'Attach web address' })).toBeVisible();
      expect(dialog).toBeVisible();
    });

    it('should not offer to delete the distribution', async () => {
      // Arrange
      mockApi(routes);

      // Act
      renderApp(`${PAGE}?tab=delete`);

      // Assert
      const button = await screen.findByRole('button', { name: /^Delete distribution/ });
      expect(button).toHaveAttribute('aria-disabled', 'true');
    });
  });

  it('should offer no web address while a certificate is attached', async () => {
    // Arrange
    mockApi(pageRoutes(testDistribution({ certificateName: 'lc-ls-net-cdn-cert' })));

    // Act
    renderApp(`${PAGE}?tab=domains`);

    // Assert
    expect(await screen.findByText(/^This distribution uses custom domains\./)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Attach web address' })).not.toBeInTheDocument();
  });

  it('should turn off IPv6 networking', async () => {
    // Arrange
    const user = userEvent.setup();
    const ipAddressTypeApi = distributionApi(DISTRIBUTION_NAME, '/ip-address-type');
    const fetchMock = mockApi(
      pageRoutes(testDistribution(), { [`PUT ${ipAddressTypeApi}`]: { status: 204 } }),
    );
    renderApp(`${PAGE}?tab=networking`);

    // Act
    await user.click(await screen.findByRole('checkbox', { name: 'IPv6 networking' }));

    // Assert
    expect(
      await screen.findByText(`Turned off IPv6 networking for ${DISTRIBUTION_NAME}.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', ipAddressTypeApi)).toEqual([
      { ipAddressType: 'ipv4' },
    ]);
  });

  it('should change the plan, and lock it once it was changed', async () => {
    // Arrange
    const user = userEvent.setup();
    const bundleApi = distributionApi(DISTRIBUTION_NAME, '/bundle');
    const fetchMock = mockApi(
      pageRoutes(testDistribution(), { [`PUT ${bundleApi}`]: { status: 204 } }),
    );
    renderApp(`${PAGE}?tab=plan`);
    const tiles = await screen.findByRole('radiogroup', { name: 'Distribution plan' });
    await user.click(await within(tiles).findByRole('radio', { name: /^\$10 USD per month/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Change plan' }));

    // Assert
    expect(
      await screen.findByText(`Changed the plan of ${DISTRIBUTION_NAME}.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', bundleApi)).toEqual([
      { bundleId: 'large_1_0', loaded: { isWafEnabled: false, ruleGroups: [] } },
    ]);
  });

  it('should not call the plan unchanged when only WAF failed', async () => {
    // Arrange
    const user = userEvent.setup();
    const message = 'The plan was changed, but WAF is as it was.';
    mockApi(
      pageRoutes(testDistribution(), {
        [`PUT ${distributionApi(DISTRIBUTION_NAME, '/bundle')}`]: {
          status: 500,
          body: errorBody('ServiceException', message),
        },
      }),
    );
    renderApp(`${PAGE}?tab=plan`);
    const tiles = await screen.findByRole('radiogroup', { name: 'Distribution plan' });
    await user.click(await within(tiles).findByRole('radio', { name: /^\$10 USD per month/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Change plan' }));

    // Assert
    expect(await screen.findByText('The change of the plan was not completed')).toBeVisible();
    expect(screen.getByText(message)).toBeVisible();
  });

  it('should say which protection a smaller plan turns off, and again after a change elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    const bundleApi = distributionApi(DISTRIBUTION_NAME, '/bundle');
    const withRuleGroups = (...names: string[]) => ({
      distribution: testDistribution({
        bundleId: 'large_1_0',
        waf: {
          isEnabled: true,
          ruleGroups: names.map((name) => ({
            name,
            atpConfig: null,
            acfpConfig: null,
            botControlConfig: null,
          })),
        },
      }),
    });
    const [core, linux, php] = [
      'AWSManagedRulesCommonRuleSet',
      'AWSManagedRulesLinuxRuleSet',
      'AWSManagedRulesPHPRuleSet',
    ];
    const fetchMock = mockApi(
      pageRoutes(
        testDistribution(),
        changedElsewhere({
          read: distributionApi(),
          save: `PUT ${bundleApi}`,
          before: withRuleGroups(core, linux),
          after: withRuleGroups(core, linux, php),
        }),
      ),
    );
    renderApp(`${PAGE}?tab=plan`);
    const tiles = await screen.findByRole('radiogroup', { name: 'Distribution plan' });

    // Act
    await user.click(await within(tiles).findByRole('radio', { name: /^\$2.50 USD per month/ }));
    const smallestPlanText = await screen.findByText(/This plan does not include WAF/);
    expect(smallestPlanText).toHaveTextContent('Core rule set, Linux operating system');
    await user.click(within(tiles).getByRole('radio', { name: /^\$5 USD per month/ }));
    expect(await screen.findByText(/need the largest plan/)).toHaveTextContent(
      'stop blocking requests: Linux operating system. The others stay on.',
    );
    await user.click(screen.getByRole('button', { name: 'Change plan' }));
    expect(await screen.findByText('WAF changed since you opened this page')).toBeInTheDocument();
    await screen.findByText(/requests: Linux operating system, PHP application/);
    await user.click(screen.getByRole('button', { name: 'Change plan' }));

    // Assert
    expect(
      await screen.findByText(`Changed the plan of ${DISTRIBUTION_NAME}.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', bundleApi)).toEqual([
      {
        bundleId: 'medium_1_0',
        wafToTurnOff: [linux],
        loaded: { isWafEnabled: true, ruleGroups: [core, linux] },
      },
      {
        bundleId: 'medium_1_0',
        wafToTurnOff: [linux, php],
        loaded: { isWafEnabled: true, ruleGroups: [core, linux, php] },
      },
    ]);
  });

  it('should show not found for a missing distribution', async () => {
    // Arrange
    mockApi({
      ...catalogRoutes,
      [distributionApi()]: {
        status: 404,
        body: errorBody('NotFoundException', 'The specified resource does not exist'),
      },
    });

    // Act
    renderApp(PAGE);

    // Assert
    expect(await screen.findByText('Distribution not found')).toBeInTheDocument();
  });
});
