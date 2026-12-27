import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, lateRoute, mockApi, renderApp } from '../../../test/test-utils';
import { createSubnet, NETWORK_MOCKS, SUBNET_ID, VPC_ID } from '../subnets/subnet-test-data';
import {
  attachment,
  ATTACHMENT_ID,
  attachmentDetail,
  ATTACHMENTS_API,
  transitGateway,
  TRANSIT_GATEWAY_ID,
  TRANSIT_GATEWAYS_API,
} from '../transit-gateways/transit-gateway-test-data';

const LIST_PATH = '/vpc/transit-gateway-attachments';
const DETAILS_PATH = `${LIST_PATH}/${ATTACHMENT_ID}`;
const ATTACHMENT_API = `${ATTACHMENTS_API}/${ATTACHMENT_ID}`;
const SUBNET_MOCKS = {
  ...NETWORK_MOCKS,
  [`/api/vpc/subnets?vpcId=${VPC_ID}`]: {
    body: {
      subnets: [
        createSubnet(),
        createSubnet({
          subnetId: 'subnet-0bbb',
          availabilityZone: 'us-east-1b',
          availabilityZoneId: 'use1-az2',
        }),
      ],
    },
  },
};

async function openActions(user: ReturnType<typeof userEvent.setup>, id: string) {
  await user.click(await screen.findByRole('radio', { name: `Select ${id}` }));
  await user.click(screen.getByRole('button', { name: 'Actions' }));
}

describe('Transit gateway attachments list', () => {
  it('should keep the success message when the list drops the deleted attachment', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    mockApi({
      [ATTACHMENTS_API]: () => ({
        body: { transitGatewayAttachments: isDeleted ? [] : [attachment()] },
      }),
      [`DELETE ${ATTACHMENT_API}`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
      '/api/services': lateRoute({ body: { services: [] } }),
    });
    renderApp(LIST_PATH);
    await openActions(user, ATTACHMENT_ID);
    await user.click(screen.getByRole('menuitem', { name: 'Delete transit gateway attachment' }));
    const dialog = within(await screen.findByRole('dialog'));

    // Act
    await user.type(dialog.getByPlaceholderText('delete'), 'delete');
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(
      await screen.findByText(`Transit gateway attachment ${ATTACHMENT_ID} was deleted.`),
    ).toBeInTheDocument();
  });

  it('should not change an attachment that is not for a VPC', async () => {
    // Arrange
    const user = userEvent.setup();
    const peering = attachment({ resourceType: 'peering', resourceId: 'tgw-0bbb' });
    mockApi({ [ATTACHMENTS_API]: { body: { transitGatewayAttachments: [peering] } } });
    renderApp(LIST_PATH);

    // Act
    await openActions(user, ATTACHMENT_ID);

    // Assert
    expect(
      screen.getByRole('menuitem', { name: /Delete transit gateway attachment/ }),
    ).toHaveAccessibleDescription('Only VPC attachments can be changed here.');
    expect(screen.getByRole('cell', { name: 'Peering connection' })).toBeInTheDocument();
  });

  it('should only show the attachment of a VPN connection', async () => {
    // Arrange
    const user = userEvent.setup();
    const vpn = attachment({ resourceType: 'vpn', resourceId: 'vpn-0aaa' });
    mockApi({ [ATTACHMENTS_API]: { body: { transitGatewayAttachments: [vpn] } } });
    renderApp(LIST_PATH);

    // Act
    await openActions(user, ATTACHMENT_ID);

    // Assert
    expect(
      screen.getByRole('menuitem', { name: /Delete transit gateway attachment/ }),
    ).toHaveAccessibleDescription(
      'The attachment belongs to its VPN connection, and is deleted with it.',
    );
    expect(screen.getByRole('menuitem', { name: /Manage tags/ })).toHaveAccessibleDescription(
      "The emulator can't tag the attachment of a VPN connection.",
    );
    expect(screen.getByRole('link', { name: 'vpn-0aaa' })).toHaveAttribute(
      'href',
      '/vpc/vpn-connections/vpn-0aaa',
    );
  });
});

describe('Create transit gateway attachment', () => {
  it('should attach the VPC of the URL with one subnet', async () => {
    // Arrange
    const user = userEvent.setup();
    const deleted = transitGateway({ transitGatewayId: 'tgw-0ddd', state: 'deleted' });
    const fetchMock = mockApi({
      ...SUBNET_MOCKS,
      [TRANSIT_GATEWAYS_API]: { body: { transitGateways: [transitGateway(), deleted] } },
      [`POST ${ATTACHMENTS_API}`]: {
        status: 201,
        body: { transitGatewayAttachment: attachmentDetail() },
      },
      [ATTACHMENT_API]: { body: { transitGatewayAttachment: attachmentDetail() } },
    });
    renderApp(`${LIST_PATH}/create?vpcId=${VPC_ID}`);
    const createButton = await screen.findByRole('button', {
      name: 'Create transit gateway attachment',
    });

    // Act
    await user.click(createButton);
    expect(await screen.findByText('Select a transit gateway.')).toBeInTheDocument();
    expect(screen.getByText('Select at least one subnet.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Transit gateway ID/ }));
    await screen.findByRole('option', { name: new RegExp(TRANSIT_GATEWAY_ID) });
    expect(screen.queryByRole('option', { name: /tgw-0ddd/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('option', { name: new RegExp(TRANSIT_GATEWAY_ID) }));
    await user.click(await screen.findByRole('checkbox', { name: 'Select us-east-1a' }));
    await user.click(screen.getByRole('checkbox', { name: /^Appliance Mode support/ }));
    await user.click(createButton);

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: ATTACHMENT_ID }),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', ATTACHMENTS_API)).toEqual([
      {
        transitGatewayId: TRANSIT_GATEWAY_ID,
        vpcId: VPC_ID,
        subnetIds: [SUBNET_ID],
        dnsSupport: true,
        securityGroupReferencing: false,
        ipv6Support: false,
        applianceModeSupport: true,
        tags: [],
      },
    ]);
  });
});

describe('Modify transit gateway attachment', () => {
  it('should show the not-found state for a deleted attachment', async () => {
    // Arrange
    mockApi({
      [ATTACHMENT_API]: {
        body: { transitGatewayAttachment: attachmentDetail({ state: 'deleted' }) },
      },
    });

    // Act
    renderApp(`${DETAILS_PATH}/modify`);

    // Assert
    expect(await screen.findByText('Transit gateway attachment not found')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument();
  });

  it('should start from the saved subnets and options', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...SUBNET_MOCKS,
      [ATTACHMENT_API]: { body: { transitGatewayAttachment: attachmentDetail() } },
      [`PATCH ${ATTACHMENT_API}`]: { status: 204 },
    });
    renderApp(`${DETAILS_PATH}/modify`);
    expect(await screen.findByRole('checkbox', { name: 'Select us-east-1a' })).toBeChecked();

    // Act
    await user.click(screen.getByRole('checkbox', { name: 'Select us-east-1b' }));
    await user.click(screen.getByRole('checkbox', { name: /^DNS support/ }));
    await user.click(screen.getByRole('checkbox', { name: /^IPv6 support/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(
      await screen.findByText(
        'The VPC has no IPv6 CIDR block. Add one to the VPC, or clear IPv6 support.',
      ),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: /^IPv6 support/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText(`Transit gateway attachment ${ATTACHMENT_ID} was modified.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', ATTACHMENT_API)).toEqual([
      { subnetIds: { add: ['subnet-0bbb'], remove: [] }, dnsSupport: false },
    ]);
  });
});
