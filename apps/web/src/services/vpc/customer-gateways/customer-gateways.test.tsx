import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  getRequestBodies,
  lateRoute,
  mockApi,
  renderApp,
} from '../../../test/test-utils';
import type { CustomerGatewaySummary } from './customer-gateways-api';

const GATEWAYS_API = '/api/vpc/customer-gateways';
const GATEWAY_ID = 'cgw-0aaa';
const LIST_PATH = '/vpc/customer-gateways';

const GATEWAY: CustomerGatewaySummary = {
  customerGatewayId: GATEWAY_ID,
  name: 'office',
  state: 'available',
  type: 'ipsec.1',
  bgpAsn: '65010',
  ipAddress: '203.0.113.10',
  certificateArn: null,
  deviceName: 'office-router',
  tags: [{ key: 'Name', value: 'office' }],
};

describe('Customer gateways', () => {
  it('should keep the success message when the list drops the deleted gateway', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    mockApi({
      [GATEWAYS_API]: () => ({ body: { customerGateways: isDeleted ? [] : [GATEWAY] } }),
      [`DELETE ${GATEWAYS_API}/${GATEWAY_ID}`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
      '/api/services': lateRoute({ body: { services: [] } }),
    });
    renderApp(LIST_PATH);
    const row = (await screen.findByRole('link', { name: GATEWAY_ID })).closest('tr')!;
    expect(within(row).getByText('203.0.113.10')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: `Select ${GATEWAY_ID}` }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete customer gateway' }));
    const dialog = await screen.findByRole('dialog');

    // Act
    await user.type(within(dialog).getByPlaceholderText('delete'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(
      await screen.findByText(`Customer gateway ${GATEWAY_ID} was deleted.`),
    ).toBeInTheDocument();
    expect(await screen.findByText('No customer gateways')).toBeInTheDocument();
  });

  it('should disable the actions of a deleted gateway that is still listed', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [GATEWAYS_API]: { body: { customerGateways: [{ ...GATEWAY, state: 'deleted' }] } },
    });
    renderApp(LIST_PATH);
    await user.click(await screen.findByRole('radio', { name: `Select ${GATEWAY_ID}` }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Actions' }));

    // Assert
    expect(screen.getByRole('menuitem', { name: /Delete customer gateway/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('should check the fields, then create the gateway and open it', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`POST ${GATEWAYS_API}`]: { status: 201, body: { customerGateway: GATEWAY } },
      [`${GATEWAYS_API}/${GATEWAY_ID}`]: { body: { customerGateway: GATEWAY } },
    });
    renderApp(`${LIST_PATH}/create`);
    const createButton = await screen.findByRole('button', { name: 'Create customer gateway' });
    const asn = screen.getByRole('textbox', { name: 'BGP ASN' });
    const address = screen.getByRole('textbox', { name: 'IP address' });

    // Act
    await user.clear(asn);
    await user.type(asn, '4294967295');
    await user.type(screen.getByRole('textbox', { name: /^Certificate ARN/ }), 'office');
    await user.click(createButton);
    expect(
      await screen.findByText('Enter a whole number from 1 to 4294967294.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Enter the ARN of an ACM certificate.')).toBeInTheDocument();
    await user.clear(asn);
    await user.type(asn, '65010');
    await user.clear(screen.getByRole('textbox', { name: /^Certificate ARN/ }));
    expect(
      screen.getByText('Enter an IP address such as 203.0.113.10, or a certificate ARN below.'),
    ).toBeInTheDocument();
    const noDevices = ['127.0.0.1', 'fe80::1', '0.0.0.0', '::', '224.0.0.1', '255.255.255.255'];
    for (const noDevice of noDevices) {
      await user.type(address, noDevice);
      expect(
        screen.getByText(
          'Enter the address of a device, not a loopback, link-local, multicast or reserved address.',
        ),
      ).toBeInTheDocument();
      await user.clear(address);
    }
    await user.type(address, '203.0.113.10');
    await user.type(screen.getByRole('textbox', { name: /^Device/ }), 'office-router');
    await user.click(createButton);

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: GATEWAY_ID })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', GATEWAYS_API)).toEqual([
      { bgpAsn: 65010, ipAddress: '203.0.113.10', deviceName: 'office-router', tags: [] },
    ]);
  });

  it('should show the not-found state for a missing gateway', async () => {
    // Arrange
    mockApi({
      [`${GATEWAYS_API}/${GATEWAY_ID}`]: {
        status: 404,
        body: errorBody('InvalidCustomerGatewayID.NotFound', 'does not exist'),
      },
    });

    // Act
    renderApp(`${LIST_PATH}/${GATEWAY_ID}`);

    // Assert
    expect(await screen.findByText('Customer gateway not found')).toBeInTheDocument();
  });
});
