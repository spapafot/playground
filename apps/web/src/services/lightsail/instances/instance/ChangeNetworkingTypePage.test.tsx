import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { doubleClickNext } from '../../../../test/double-click';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { catalogRoutes } from '../../lightsail-test-data';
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
    '/api/lightsail/load-balancers': { body: { loadBalancers: [] } },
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
