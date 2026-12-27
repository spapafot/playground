import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { doubleClickNext } from '../../../../test/double-click';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { DOMAINS_API, testDomain, testEntry, ZONE } from '../../domains/domains-test-data';
import { catalogRoutes } from '../../lightsail-test-data';
import {
  DISTRIBUTIONS_API,
  LOAD_BALANCERS_API,
  testDistribution,
  testLoadBalancer,
} from '../../networking/networking-test-data';
import {
  INSTANCE_NAME,
  instanceApi,
  testInstanceDetail,
  testStaticIp,
} from '../instances-test-data';
import type { InstanceDetail } from '../instances-types';

const PAGE = `/lightsail/instances/${INSTANCE_NAME}/networking-type`;
const TYPE_PATH = instanceApi(INSTANCE_NAME, '/ip-address-type');
const STATIC_IPS_API = '/api/lightsail/static-ips';

function mockPage(readInstance: () => InstanceDetail, extra: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    ...catalogRoutes,
    [instanceApi()]: () => ({ body: { instance: readInstance() } }),
    [instanceApi(INSTANCE_NAME, '/ports')]: { body: { ports: [] } },
    [STATIC_IPS_API]: { body: { staticIps: [] } },
    [LOAD_BALANCERS_API]: { body: { loadBalancers: [] } },
    [DISTRIBUTIONS_API]: { body: { distributions: [] } },
    [DOMAINS_API]: { body: { domains: [] } },
    ...extra,
  });
}

const next = () => screen.getByRole('button', { name: 'Next' });

describe('ChangeNetworkingTypePage', () => {
  it('should move a dual-stack instance to IPv6-only and say what the emulator keeps', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPage(() => testInstanceDetail(), {
      [`PUT ${TYPE_PATH}`]: { status: 204 },
    });
    renderApp(PAGE);

    // Act
    expect(await screen.findByRole('radio', { name: /^IPv6-only/ })).toBeChecked();
    expect(screen.getByRole('radio', { name: /^Dual-stack/ })).toBeDisabled();
    await user.click(next());
    await user.click(next());
    expect(screen.getByText('Dual-stack to IPv6-only')).toBeVisible();
    expect(screen.getByText('The public and the private IPv4 address are removed.')).toBeVisible();
    expect(screen.getByText(/for \$5 USD per month\. Here its plan and price stay/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Confirm changes' }));

    // Assert
    expect(
      await screen.findByText(`Changed the networking type of ${INSTANCE_NAME} to IPv6-only.`),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', TYPE_PATH)).toEqual([
      { ipAddressType: 'ipv6', loaded: 'dualstack' },
    ]);
  });

  it('should change nothing for a double click on "Next" before the review', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPage(() => testInstanceDetail(), {
      [`PUT ${TYPE_PATH}`]: { status: 204 },
    });
    renderApp(PAGE);
    await screen.findByRole('radio', { name: /^IPv6-only/ });
    await user.click(next());

    // Act
    await doubleClickNext('Confirm changes');

    // Assert
    expect(await screen.findByRole('button', { name: 'Confirm changes' })).toBeEnabled();
    expect(getRequestBodies(fetchMock, 'PUT', TYPE_PATH)).toEqual([]);
  });

  it('should ask to detach the static IP before a change to IPv6-only', async () => {
    // Arrange
    const user = userEvent.setup();
    mockPage(() => testInstanceDetail({ isStaticIp: true }), {
      [STATIC_IPS_API]: {
        body: { staticIps: [testStaticIp({ isAttached: true, attachedTo: INSTANCE_NAME })] },
      },
    });
    renderApp(PAGE);
    await screen.findByRole('radio', { name: /^IPv6-only/ });

    // Act
    await user.click(next());
    await user.click(next());

    // Assert
    expect(screen.getByText('Detach the static IP lc-ls-ip first.')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Confirm changes' })).not.toBeInTheDocument();
  });

  it('should go on once the static IP was detached in another tab', async () => {
    // Arrange
    const user = userEvent.setup();
    let isAttached = true;
    mockPage(() => testInstanceDetail(), {
      [STATIC_IPS_API]: () => ({
        body: {
          staticIps: [testStaticIp({ isAttached, attachedTo: isAttached ? INSTANCE_NAME : null })],
        },
      }),
    });
    renderApp(PAGE);
    await screen.findByRole('radio', { name: /^IPv6-only/ });
    await user.click(next());
    expect(screen.getByText('A static IP is attached')).toBeVisible();
    isAttached = false;

    // Act
    await user.click(next());
    await waitFor(() =>
      expect(screen.queryByText('A static IP is attached')).not.toBeInTheDocument(),
    );
    await user.click(next());

    // Assert
    expect(screen.getByRole('button', { name: 'Confirm changes' })).toBeVisible();
  });

  it('should name what uses the IPv4 address before a change to IPv6-only', async () => {
    // Arrange
    const user = userEvent.setup();
    const instance = testInstanceDetail();
    const origin = { ...testDistribution().origin!, name: INSTANCE_NAME };
    mockPage(() => instance, {
      [DISTRIBUTIONS_API]: {
        body: {
          distributions: [
            testDistribution({ name: 'cdn-ipv4', origin }),
            testDistribution({
              name: 'cdn-dual',
              origin: { ...origin, ipAddressType: 'dualstack' },
            }),
            testDistribution({ name: 'cdn-other', origin: { ...origin, name: 'another' } }),
          ],
        },
      },
      [DOMAINS_API]: {
        body: {
          domains: [
            testDomain({
              entries: [
                testEntry({ id: '1', target: instance.publicIpAddress! }),
                testEntry({ id: '2', name: `api.${ZONE}`, target: '192.0.2.10' }),
              ],
            }),
          ],
        },
      },
      [LOAD_BALANCERS_API]: {
        body: {
          loadBalancers: [
            testLoadBalancer({
              name: 'lb-1',
              instanceHealthSummary: [
                { instanceName: INSTANCE_NAME, health: 'healthy', reason: null },
              ],
            }),
          ],
        },
      },
    });
    renderApp(PAGE);
    await screen.findByRole('radio', { name: /^IPv6-only/ });

    // Act
    await user.click(next());

    // Assert
    expect(screen.getByText('These use the IPv4 address that is removed')).toBeVisible();
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual(
      expect.arrayContaining([
        'The distribution cdn-ipv4 connects to this instance over IPv4.',
        `The A record www.${ZONE} in the DNS zone ${ZONE} points to ${instance.publicIpAddress}.`,
      ]),
    );
    expect(screen.queryByText('cdn-dual')).not.toBeInTheDocument();
    expect(screen.queryByText('cdn-other')).not.toBeInTheDocument();
    expect(screen.queryByText(new RegExp(`api.${ZONE}`))).not.toBeInTheDocument();
    expect(screen.getByText('The instance stays attached to lb-1.')).toBeVisible();
  });

  it('should explain when the application needs a public IPv4 address', async () => {
    // Arrange
    const user = userEvent.setup();
    mockPage(() => testInstanceDetail({ blueprintId: 'wordpress' }));
    renderApp(PAGE);

    // Act
    expect(
      await screen.findByText("Wordpress isn't compatible with an IPv6-only instance plan."),
    ).toBeVisible();
    await user.click(next());

    // Assert
    expect(screen.getByText('This instance has no other networking type.')).toBeVisible();
  });

  it('should start again from the current type when it was changed elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    let instance = testInstanceDetail();
    let isOutdated = true;
    const fetchMock = mockPage(() => instance, {
      [`PUT ${TYPE_PATH}`]: () => {
        if (!isOutdated) return { status: 204 };
        isOutdated = false;
        instance = testInstanceDetail({ ipAddressType: 'ipv6' });
        return {
          status: 409,
          body: errorBody('ChangedSinceOpened', 'The networking type changed. Nothing was saved.'),
        };
      },
    });
    renderApp(PAGE);
    await screen.findByRole('radio', { name: /^IPv6-only/ });
    await user.click(next());
    await user.click(next());

    // Act
    await user.click(screen.getByRole('button', { name: 'Confirm changes' }));

    // Assert
    expect(await screen.findByText('The current networking type is IPv6-only.')).toBeVisible();
    // The error itself and its announcement for screen readers
    expect(screen.getAllByText(/Nothing was saved/)[0]).toBeVisible();
    expect(screen.getByRole('radio', { name: /^Dual-stack/ })).toBeChecked();
    await user.click(next());
    await user.click(next());
    await user.click(screen.getByRole('button', { name: 'Confirm changes' }));
    await screen.findByText(`Changed the networking type of ${INSTANCE_NAME} to Dual-stack.`);
    expect(getRequestBodies(fetchMock, 'PUT', TYPE_PATH)).toEqual([
      { ipAddressType: 'ipv6', loaded: 'dualstack' },
      { ipAddressType: 'dualstack', loaded: 'ipv6' },
    ]);
  });
});
