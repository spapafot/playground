import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { testStaticIp } from '../../instances/instances-test-data';
import { catalogRoutes, testInstance } from '../../lightsail-test-data';
import { INSTANCES_API, STATIC_IPS_API, staticIpApi } from '../networking-test-data';

const NAME = 'StaticIp-2';

async function chooseOption(label: string, option: string) {
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: new RegExp(`^${label}`) }));
  await user.click(await screen.findByRole('option', { name: new RegExp(`^${option}`) }));
}

describe('CreateStaticIpPage', () => {
  function mockCreateForm(extra: Parameters<typeof mockApi>[0] = {}) {
    return mockApi({
      ...catalogRoutes,
      [STATIC_IPS_API]: { body: { staticIps: [testStaticIp({ name: 'StaticIp-1' })] } },
      [INSTANCES_API]: {
        body: {
          instances: [
            testInstance(),
            testInstance({ name: 'lc-ls-web-static', isStaticIp: true }),
            testInstance({ name: 'lc-ls-web-ipv6', ipAddressType: 'ipv6', publicIpAddress: null }),
          ],
        },
      },
      [`POST ${STATIC_IPS_API}`]: { status: 201, body: { staticIp: testStaticIp({ name: NAME }) } },
      [`POST ${staticIpApi(NAME, '/attach')}`]: { status: 204 },
      [staticIpApi(NAME)]: { body: { staticIp: testStaticIp({ name: NAME }) } },
      ...extra,
    });
  }

  it('should create a static IP with the first free name and attach it to the chosen instance', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateForm();
    renderApp('/lightsail/networking/static-ips/create');
    expect(
      await screen.findByText('You are creating this static IP in Virginia, all zones (us-east-1)'),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole('textbox', { name: 'Static IP name' })).toHaveValue(NAME),
    );
    await user.click(
      screen.getByRole('checkbox', { name: 'Attach this static IP to an instance' }),
    );
    await user.click(screen.getByRole('button', { name: /^Instance/ }));

    // Assert
    expect(screen.queryByRole('option', { name: /lc-ls-web-static/ })).toBeNull();
    expect(screen.queryByRole('option', { name: /lc-ls-web-ipv6/ })).toBeNull();

    // Act
    await user.click(await screen.findByRole('option', { name: /^lc-ls-web-1/ }));
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(
      await screen.findByText(`Created the static IP ${NAME} and attached it to lc-ls-web-1.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', STATIC_IPS_API)).toEqual([{ staticIpName: NAME }]);
    expect(getRequestBodies(fetchMock, 'POST', staticIpApi(NAME, '/attach'))).toEqual([
      { instanceName: 'lc-ls-web-1' },
    ]);
    expect(await screen.findByRole('heading', { level: 1, name: NAME })).toBeInTheDocument();
  });

  it('should refuse a taken name and a missing instance without calling the API', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateForm();
    renderApp('/lightsail/networking/static-ips/create');
    const nameInput = await screen.findByRole('textbox', { name: 'Static IP name' });
    await waitFor(() => expect(nameInput).toHaveValue(NAME));
    await user.clear(nameInput);
    await user.type(nameInput, 'StaticIp-1');
    await user.click(
      screen.getByRole('checkbox', { name: 'Attach this static IP to an instance' }),
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(
      await screen.findByText('A static IP named StaticIp-1 already exists.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Choose an instance.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', STATIC_IPS_API)).toHaveLength(0);
  });
});

describe('StaticIpPage', () => {
  it('should show the address and attach the static IP to an instance', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...catalogRoutes,
      [staticIpApi('lc-ls-ip')]: { body: { staticIp: testStaticIp() } },
      [INSTANCES_API]: { body: { instances: [testInstance()] } },
      [`POST ${staticIpApi('lc-ls-ip', '/attach')}`]: { status: 204 },
    });
    renderApp('/lightsail/networking/static-ips/lc-ls-ip');
    expect(await screen.findByRole('heading', { level: 1, name: 'lc-ls-ip' })).toBeInTheDocument();
    expect(
      await screen.findByRole('button', { name: 'Copy Static IP address' }),
    ).toBeInTheDocument();
    expect(screen.getByText('This static IP is not attached to an instance.')).toBeInTheDocument();

    // Act
    await chooseOption('Instance', 'lc-ls-web-1');
    await user.click(screen.getByRole('button', { name: 'Attach' }));

    // Assert
    expect(
      await screen.findByText('Attached the static IP lc-ls-ip to lc-ls-web-1.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', staticIpApi('lc-ls-ip', '/attach'))).toEqual([
      { instanceName: 'lc-ls-web-1' },
    ]);
  });

  it('should detach an attached static IP after confirmation', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...catalogRoutes,
      [staticIpApi('lc-ls-ip')]: {
        body: { staticIp: testStaticIp({ isAttached: true, attachedTo: 'lc-ls-web-1' }) },
      },
      [`POST ${staticIpApi('lc-ls-ip', '/detach')}`]: { status: 204 },
    });
    renderApp('/lightsail/networking/static-ips/lc-ls-ip');
    await user.click(await screen.findByRole('button', { name: 'Detach' }));

    // Act
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Detach' }));

    // Assert
    expect(
      await screen.findByText('Detached the static IP lc-ls-ip from lc-ls-web-1.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', staticIpApi('lc-ls-ip', '/detach'))).toHaveLength(1);
  });

  it('should show the hint and the refusal when deleting an attached static IP', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      ...catalogRoutes,
      [staticIpApi('lc-ls-ip')]: {
        body: { staticIp: testStaticIp({ isAttached: true, attachedTo: 'lc-ls-web-1' }) },
      },
      [`DELETE ${staticIpApi('lc-ls-ip')}`]: {
        status: 409,
        body: errorBody(
          'OperationFailureException',
          'The static IP lc-ls-ip is attached to lc-ls-web-1. Detach it before you delete it.',
        ),
      },
    });
    renderApp('/lightsail/networking/static-ips/lc-ls-ip?tab=delete');
    expect(await screen.findByText('Detach the static IP first')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Delete static IP' }));

    // Act
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(
      await screen.findByText(
        'The static IP lc-ls-ip is attached to lc-ls-web-1. Detach it before you delete it.',
      ),
    ).toBeInTheDocument();
  });

  it('should delete a detached static IP and return to Networking', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...catalogRoutes,
      [staticIpApi('lc-ls-ip')]: { body: { staticIp: testStaticIp() } },
      [`DELETE ${staticIpApi('lc-ls-ip')}`]: { status: 204 },
      [STATIC_IPS_API]: { body: { staticIps: [] } },
      '/api/lightsail/load-balancers': { body: { loadBalancers: [] } },
      '/api/lightsail/distributions': { body: { distributions: [] } },
    });
    renderApp('/lightsail/networking/static-ips/lc-ls-ip?tab=delete');
    await user.click(await screen.findByRole('button', { name: 'Delete static IP' }));

    // Act
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Deleted the static IP lc-ls-ip.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', staticIpApi('lc-ls-ip'))).toHaveLength(1);
    expect(
      await screen.findByRole('heading', { name: 'Connect your project!' }),
    ).toBeInTheDocument();
  });

  it('should show not found for a missing static IP', async () => {
    // Arrange
    mockApi({
      ...catalogRoutes,
      [staticIpApi('lc-ls-gone')]: {
        status: 404,
        body: errorBody('NotFoundException', 'The specified resource lc-ls-gone does not exist'),
      },
    });

    // Act
    renderApp('/lightsail/networking/static-ips/lc-ls-gone');

    // Assert
    expect(await screen.findByText('Static IP not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View networking' })).toBeInTheDocument();
  });
});
