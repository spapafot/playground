import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, lateRoute, mockApi, renderApp } from '../../../test/test-utils';
import { NETWORK_MOCKS, VPC_ID } from '../subnets/subnet-test-data';
import { createVpcDetail } from '../vpcs/vpc-test-data';
import type { VirtualPrivateGatewaySummary } from './virtual-private-gateways-api';

const GATEWAYS_API = '/api/vpc/virtual-private-gateways';
const GATEWAY_ID = 'vgw-0aaa';
const LIST_PATH = '/vpc/virtual-private-gateways';

function gateway(
  overrides: Partial<VirtualPrivateGatewaySummary> = {},
): VirtualPrivateGatewaySummary {
  return {
    virtualPrivateGatewayId: GATEWAY_ID,
    name: 'hub',
    state: 'available',
    type: 'ipsec.1',
    vpcId: null,
    attachmentState: 'detached',
    amazonSideAsn: 64512,
    tags: [{ key: 'Name', value: 'hub' }],
    ...overrides,
  };
}
const ATTACHED = gateway({ vpcId: VPC_ID, attachmentState: 'attached' });

async function openActions(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('radio', { name: `Select ${GATEWAY_ID}` }));
  await user.click(screen.getByRole('button', { name: 'Actions' }));
}

describe('Virtual private gateways', () => {
  it('should ask for a valid custom ASN, then create the gateway and open it', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`POST ${GATEWAYS_API}`]: { status: 201, body: { virtualPrivateGateway: gateway() } },
      [`${GATEWAYS_API}/${GATEWAY_ID}`]: { body: { virtualPrivateGateway: gateway() } },
    });
    renderApp(`${LIST_PATH}/create`);
    await user.click(await screen.findByRole('radio', { name: 'Custom ASN' }));
    const asn = screen.getByRole('textbox', { name: 'Enter custom ASN' });
    const createButton = screen.getByRole('button', { name: 'Create virtual private gateway' });

    // Act
    await user.type(asn, '65535');
    await user.click(createButton);
    expect(
      await screen.findByText(
        'Enter a whole number from 64512 to 65534, or from 4200000000 to 4294967294.',
      ),
    ).toBeInTheDocument();
    await user.clear(asn);
    await user.type(asn, '64555');
    await user.click(createButton);

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: GATEWAY_ID })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', GATEWAYS_API)).toEqual([
      { amazonSideAsn: 64555, tags: [] },
    ]);
  });

  it('should attach the gateway to a VPC without one', async () => {
    // Arrange
    const user = userEvent.setup();
    const other = gateway({
      virtualPrivateGatewayId: 'vgw-0bbb',
      vpcId: 'vpc-0default',
      attachmentState: 'attached',
    });
    const fetchMock = mockApi({
      ...NETWORK_MOCKS,
      [GATEWAYS_API]: { body: { virtualPrivateGateways: [gateway(), other] } },
      [`${GATEWAYS_API}/${GATEWAY_ID}`]: { body: { virtualPrivateGateway: gateway() } },
      [`PUT ${GATEWAYS_API}/${GATEWAY_ID}/attachment`]: { status: 204 },
    });
    renderApp(LIST_PATH);
    await openActions(user);
    await user.click(screen.getByRole('menuitem', { name: 'Attach to VPC' }));
    const attachButton = await screen.findByRole('button', {
      name: 'Attach virtual private gateway',
    });

    // Act
    await user.click(attachButton);
    expect(await screen.findByText('Select a VPC.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Available VPCs/ }));
    await screen.findByRole('option', { name: new RegExp(VPC_ID) });
    expect(screen.queryByRole('option', { name: /vpc-0default/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('option', { name: new RegExp(VPC_ID) }));
    await user.click(attachButton);

    // Assert
    expect(
      await screen.findByText(`Virtual private gateway ${GATEWAY_ID} was attached to ${VPC_ID}.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${GATEWAYS_API}/${GATEWAY_ID}/attachment`)).toEqual([
      { vpcId: VPC_ID },
    ]);
  });

  it('should detach an attached gateway, which cannot be deleted before', async () => {
    // Arrange
    const user = userEvent.setup();
    let current = ATTACHED;
    mockApi({
      [GATEWAYS_API]: () => ({ body: { virtualPrivateGateways: [current] } }),
      [`DELETE ${GATEWAYS_API}/${GATEWAY_ID}/attachment`]: () => {
        current = gateway();
        return { status: 204 };
      },
      '/api/services': lateRoute({ body: { services: [] } }),
    });
    renderApp(LIST_PATH);
    await openActions(user);
    expect(
      screen.getByRole('menuitem', { name: /Delete virtual private gateway/ }),
    ).toHaveAccessibleDescription(`Detach it from ${VPC_ID} first.`);

    // Act
    await user.click(screen.getByRole('menuitem', { name: 'Detach from VPC' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Detach from VPC' }));
    await user.click(dialog.getByRole('button', { name: 'Detach virtual private gateway' }));

    // Assert
    expect(
      await screen.findByText(`Virtual private gateway ${GATEWAY_ID} was detached from ${VPC_ID}.`),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole('link', { name: VPC_ID })).not.toBeInTheDocument(),
    );
  });
});

describe('Attach virtual private gateway, from a VPC', () => {
  const VPC_API = `/api/vpc/vpcs/${VPC_ID}`;
  const ATTACH_PATH = `/vpc/vpcs/${VPC_ID}/attach-virtual-private-gateway`;

  it('should attach a detached gateway and leave out a deleted one', async () => {
    // Arrange
    const user = userEvent.setup();
    const deleted = gateway({ virtualPrivateGatewayId: 'vgw-0ddd', state: 'deleted' });
    const fetchMock = mockApi({
      [VPC_API]: { body: { vpc: createVpcDetail({ vpcId: VPC_ID }) } },
      [GATEWAYS_API]: { body: { virtualPrivateGateways: [gateway(), deleted] } },
      [`PUT ${GATEWAYS_API}/${GATEWAY_ID}/attachment`]: { status: 204 },
    });
    renderApp(ATTACH_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: /^Virtual private gateway/ }));
    await screen.findByRole('option', { name: new RegExp(GATEWAY_ID) });
    expect(screen.queryByRole('option', { name: /vgw-0ddd/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('option', { name: new RegExp(GATEWAY_ID) }));
    await user.click(screen.getByRole('button', { name: 'Attach virtual private gateway' }));

    // Assert
    expect(
      await screen.findByText(`Virtual private gateway ${GATEWAY_ID} was attached to ${VPC_ID}.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${GATEWAYS_API}/${GATEWAY_ID}/attachment`)).toEqual([
      { vpcId: VPC_ID },
    ]);
  });

  it('should say so when the VPC already has a gateway', async () => {
    // Arrange
    mockApi({
      [VPC_API]: { body: { vpc: createVpcDetail({ vpcId: VPC_ID }) } },
      [GATEWAYS_API]: { body: { virtualPrivateGateways: [ATTACHED] } },
    });

    // Act
    renderApp(ATTACH_PATH);

    // Assert
    expect(
      await screen.findByText('This VPC already has a virtual private gateway'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: GATEWAY_ID })).toBeInTheDocument();
  });
});
