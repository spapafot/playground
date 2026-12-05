import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { vpcPaths } from '../vpc-paths';
import {
  createInternetGateway,
  createResourceMap,
  createVpcDetail,
  INTERNET_GATEWAYS_API,
  VPC_ID,
  vpcApi,
} from './vpc-test-data';

const ATTACHMENT_API = `${INTERNET_GATEWAYS_API}/igw-0free/attachment`;

describe('AttachVpcInternetGatewayPage', () => {
  it('should list the detached gateways and attach the chosen one', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [INTERNET_GATEWAYS_API]: {
        body: {
          internetGateways: [
            createInternetGateway(),
            createInternetGateway({
              internetGatewayId: 'igw-0used',
              name: null,
              state: 'attached',
              vpcId: 'vpc-0other',
            }),
          ],
        },
      },
      [`POST ${ATTACHMENT_API}`]: { status: 204 },
      [vpcApi(VPC_ID)]: { body: { vpc: createVpcDetail() } },
      [vpcApi(VPC_ID, '/resource-map')]: { body: { resourceMap: createResourceMap() } },
    });
    renderApp(vpcPaths.attachVpcInternetGateway(VPC_ID));
    await screen.findByRole('heading', { level: 1, name: 'Attach internet gateway' });

    // Act
    await user.click(screen.getByRole('button', { name: /Internet gateway/ }));
    expect(screen.queryByRole('option', { name: /igw-0used/ })).toBeNull();
    await user.click(await screen.findByRole('option', { name: 'igw-0free | lc-vpc-a-spare' }));
    await user.click(screen.getByRole('button', { name: 'Attach internet gateway' }));

    // Assert
    expect(
      await screen.findByText(`Internet gateway igw-0free successfully attached to ${VPC_ID}`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', ATTACHMENT_API)).toEqual([{ vpcId: VPC_ID }]);
  });

  it('should ask for a gateway before attaching', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [INTERNET_GATEWAYS_API]: { body: { internetGateways: [createInternetGateway()] } },
    });
    renderApp(vpcPaths.attachVpcInternetGateway(VPC_ID));
    await screen.findByRole('heading', { level: 1, name: 'Attach internet gateway' });

    // Act
    await user.click(screen.getByRole('button', { name: 'Attach internet gateway' }));

    // Assert
    expect(await screen.findByText('Select an internet gateway.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', ATTACHMENT_API)).toEqual([]);
  });

  it('should explain and disable the form when the VPC already has a gateway', async () => {
    // Arrange
    mockApi({
      [INTERNET_GATEWAYS_API]: {
        body: {
          internetGateways: [
            createInternetGateway({
              internetGatewayId: 'igw-0mine',
              state: 'attached',
              vpcId: VPC_ID,
            }),
          ],
        },
      },
    });

    // Act
    renderApp(vpcPaths.attachVpcInternetGateway(VPC_ID));

    // Assert
    expect(await screen.findByText('This VPC already has an internet gateway')).toBeVisible();
    expect(
      screen.getByText(`igw-0mine is attached to ${VPC_ID}. A VPC can have one internet gateway.`),
    ).toBeVisible();
    expect(screen.getByRole('button', { name: 'Attach internet gateway' })).toBeDisabled();
  });
});
