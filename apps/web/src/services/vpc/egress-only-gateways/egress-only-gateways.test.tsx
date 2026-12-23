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
import { NETWORK_MOCKS, VPC_ID } from '../subnets/subnet-test-data';
import type { EgressOnlyGatewaySummary } from './egress-only-gateways-api';

const GATEWAYS_API = '/api/vpc/egress-only-internet-gateways';
const GATEWAY_ID = 'eigw-0aaa';
const LIST_PATH = '/vpc/egress-only-internet-gateways';

const GATEWAY: EgressOnlyGatewaySummary = {
  egressOnlyInternetGatewayId: GATEWAY_ID,
  name: 'ipv6-out',
  state: 'attached',
  vpcId: VPC_ID,
  tags: [{ key: 'Name', value: 'ipv6-out' }],
};

describe('Egress-only internet gateways', () => {
  it('should keep the success message when the list drops the deleted gateway', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    mockApi({
      [GATEWAYS_API]: () => ({ body: { egressOnlyInternetGateways: isDeleted ? [] : [GATEWAY] } }),
      [`DELETE ${GATEWAYS_API}/${GATEWAY_ID}`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
      '/api/services': lateRoute({ body: { services: [] } }),
    });
    renderApp(LIST_PATH);
    const row = (await screen.findByRole('link', { name: GATEWAY_ID })).closest('tr')!;
    expect(within(row).getByText('Attached')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: `Select ${GATEWAY_ID}` }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete egress-only internet gateway' }));
    const dialog = await screen.findByRole('dialog');

    // Act
    await user.type(within(dialog).getByPlaceholderText('delete'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(
      await screen.findByText(`Egress-only internet gateway ${GATEWAY_ID} was deleted.`),
    ).toBeInTheDocument();
    expect(await screen.findByText('No egress-only internet gateways')).toBeInTheDocument();
  });

  it('should ask for a VPC, then create the gateway and open it', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...NETWORK_MOCKS,
      [`POST ${GATEWAYS_API}`]: { status: 201, body: { egressOnlyInternetGateway: GATEWAY } },
      [`${GATEWAYS_API}/${GATEWAY_ID}`]: { body: { egressOnlyInternetGateway: GATEWAY } },
    });
    renderApp(`${LIST_PATH}/create`);
    const createButton = await screen.findByRole('button', {
      name: 'Create egress-only internet gateway',
    });

    // Act
    await user.click(createButton);
    expect(await screen.findByText('Select a VPC.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^VPC/ }));
    await user.click(await screen.findByRole('option', { name: new RegExp(VPC_ID) }));
    await user.click(createButton);

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: GATEWAY_ID })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', GATEWAYS_API)).toEqual([
      { vpcId: VPC_ID, tags: [] },
    ]);
  });

  it('should show the not-found state for a missing gateway', async () => {
    // Arrange
    mockApi({
      [`${GATEWAYS_API}/${GATEWAY_ID}`]: {
        status: 404,
        body: errorBody('InvalidEgressOnlyInternetGatewayId.NotFound', 'does not exist'),
      },
    });

    // Act
    renderApp(`${LIST_PATH}/${GATEWAY_ID}`);

    // Assert
    expect(await screen.findByText('Egress-only internet gateway not found')).toBeInTheDocument();
  });
});
