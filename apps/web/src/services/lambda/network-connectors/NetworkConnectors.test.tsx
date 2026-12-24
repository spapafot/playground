import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  getRequestBodies,
  mockApi,
  refuseOnceAsChanged,
  renderApp,
} from '../../../test/test-utils';
import { ACCOUNT_ID, roleArn } from '../lambda-test-data';
import type { NetworkConnectorDetail } from './network-connectors-api';

const NAME = 'egress';
const LIST_URL = '/api/lambda/network-connectors';
const CONNECTOR_URL = `${LIST_URL}/${NAME}`;
const connector: NetworkConnectorDetail = {
  name: NAME,
  arn: `arn:aws:lambda:us-east-1:${ACCOUNT_ID}:network-connector:nc-0000000000000001`,
  id: 'nc-0000000000000001',
  type: 'VPC_EGRESS',
  state: 'ACTIVE',
  stateReason: 'Update initiated',
  latestVersion: 2,
  lastModified: '2026-12-18T10:00:00.000Z',
  vpcId: 'vpc-1',
  subnetIds: ['subnet-1'],
  securityGroupIds: ['sg-1'],
  networkProtocol: 'IPv4',
  computeResourceType: 'MicroVm',
  operatorRoleArn: roleArn('egress-role'),
  versions: [
    { version: 2, state: 'ACTIVE', stateReason: 'Update initiated', lastModified: null },
    { version: 1, state: 'ACTIVE', stateReason: 'Initial creation', lastModified: null },
  ],
};
const NETWORK_ROUTES = {
  '/api/ec2/network/vpcs': {
    body: {
      vpcs: [{ vpcId: 'vpc-1', name: 'main', isDefault: true, cidrBlock: '10.0.0.0/16' }],
    },
  },
  '/api/ec2/network/subnets': {
    body: {
      subnets: [
        { subnetId: 'subnet-1', vpcId: 'vpc-1', name: null },
        { subnetId: 'subnet-2', vpcId: 'vpc-1', name: null },
      ],
    },
  },
  '/api/ec2/network/security-groups': {
    body: { securityGroups: [{ groupId: 'sg-1', vpcId: 'vpc-1', groupName: 'default' }] },
  },
};

describe('NetworkConnectorListPage', () => {
  it('should list the connectors and delete the selected one', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    mockApi({
      [LIST_URL]: () => ({ body: { networkConnectors: isDeleted ? [] : [connector] } }),
      [`DELETE ${CONNECTOR_URL}`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
    });
    renderApp('/lambda/network-connectors');
    expect(await screen.findByRole('link', { name: NAME })).toHaveAttribute(
      'href',
      '/lambda/network-connectors/egress',
    );
    expect(screen.getByText('VPC egress')).toBeVisible();

    // Act
    await user.click(screen.getByRole('radio', { name: `Select ${NAME}` }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete network connector' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText(`The network connector ${NAME} was deleted.`)).toBeVisible();
    expect(await screen.findByText('No network connectors')).toBeVisible();
  });
});

describe('NetworkConnectorDetailPage', () => {
  it('should show the settings and the versions, newest first', async () => {
    // Arrange
    mockApi({ [CONNECTOR_URL]: { body: { networkConnector: connector } } });

    // Act
    renderApp(`/lambda/network-connectors/${NAME}`);

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: NAME })).toBeVisible();
    // The side navigation has a MicroVMs section too
    expect(within(screen.getByRole('main')).getByText('MicroVMs')).toBeVisible();
    expect(screen.getByRole('link', { name: 'egress-role' })).toBeVisible();
    const versions = screen.getByRole('table', { name: 'Versions' });
    const rows = within(versions).getAllByRole('row');
    expect(rows[1]).toHaveTextContent('2');
    expect(rows[2]).toHaveTextContent('Initial creation');
  });

  it('should confirm the delete and return to the list', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    const fetchMock = mockApi({
      [CONNECTOR_URL]: () =>
        isDeleted
          ? { status: 404, body: { error: { code: 'NOT_FOUND', message: 'Not found' } } }
          : { body: { networkConnector: connector } },
      [LIST_URL]: { body: { networkConnectors: [] } },
      [`DELETE ${CONNECTOR_URL}`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
    });
    renderApp(`/lambda/network-connectors/${NAME}`);
    await user.click(await screen.findByRole('button', { name: 'Delete' }));

    // Act
    const dialog = screen.getByRole('dialog', { name: 'Delete network connector' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText(`The network connector ${NAME} was deleted.`)).toBeVisible();
    expect(await screen.findByText('No network connectors')).toBeVisible();
    // The page is up until the list has loaded, and must not ask for what is gone
    expect(getRequestBodies(fetchMock, 'GET', CONNECTOR_URL)).toHaveLength(1);
  });
});

describe('CreateNetworkConnectorPage', () => {
  it('should create a connector for Web Functions with a new operator role', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...NETWORK_ROUTES,
      [`POST ${LIST_URL}`]: { status: 201, body: { networkConnector: connector } },
      [CONNECTOR_URL]: { body: { networkConnector: connector } },
    });
    renderApp('/lambda/network-connectors/create');
    await user.type(await screen.findByRole('textbox', { name: 'Name' }), NAME);

    // Act
    await user.click(screen.getByRole('button', { name: /^VPC/ }));
    await user.click(await screen.findByRole('option', { name: /vpc-1/ }));
    await user.click(screen.getByRole('button', { name: /^Subnets/ }));
    await user.click(await screen.findByRole('option', { name: /subnet-2/ }));
    await user.click(screen.getByRole('button', { name: /^Security groups/ }));
    await user.click(await screen.findByRole('option', { name: /sg-1/ }));
    await user.click(screen.getByRole('radio', { name: /Dual-stack/ }));
    await user.click(screen.getByRole('radio', { name: 'Web Functions only' }));
    await user.click(screen.getByRole('button', { name: 'Create network connector' }));

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: NAME })).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', LIST_URL)).toEqual([
      {
        name: NAME,
        operatorRole: { type: 'create' },
        subnetIds: ['subnet-2'],
        securityGroupIds: ['sg-1'],
        networkProtocol: 'DualStack',
        computeResourceType: 'WebFunction',
      },
    ]);
  });

  it('should ask for the name and the VPC before creating', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(NETWORK_ROUTES);
    renderApp('/lambda/network-connectors/create');

    // Act
    await user.click(await screen.findByRole('button', { name: 'Create network connector' }));

    // Assert
    expect(
      screen.getByText('Enter up to 64 letters, numbers, hyphens and underscores.'),
    ).toBeVisible();
    expect(screen.getByText('Choose a VPC.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', LIST_URL)).toHaveLength(0);
  });
});

describe('EditNetworkConnectorPage', () => {
  const LOADED_SETTINGS = {
    subnetIds: connector.subnetIds,
    securityGroupIds: connector.securityGroupIds,
    networkProtocol: connector.networkProtocol,
    computeResourceType: connector.computeResourceType,
  };

  it('should save the settings for both resource types', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...NETWORK_ROUTES,
      [CONNECTOR_URL]: { body: { networkConnector: connector } },
      [`PUT ${CONNECTOR_URL}`]: { status: 204 },
    });
    renderApp(`/lambda/network-connectors/${NAME}/edit`);

    // Act
    await user.click(await screen.findByRole('radio', { name: 'MicroVMs and Web Functions' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText(`The network connector ${NAME} was updated to a new version.`),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', CONNECTOR_URL)).toEqual([
      { computeResourceType: null, loaded: LOADED_SETTINGS },
    ]);
  });

  it('should keep the choice when the connector changed elsewhere, then replace it', async () => {
    // Arrange
    const user = userEvent.setup();
    let current = connector;
    const fetchMock = mockApi({
      ...NETWORK_ROUTES,
      [CONNECTOR_URL]: () => ({ body: { networkConnector: current } }),
      [`PUT ${CONNECTOR_URL}`]: refuseOnceAsChanged(
        () => {
          current = { ...connector, networkProtocol: 'DualStack' };
        },
        { status: 204 },
      ),
    });
    renderApp(`/lambda/network-connectors/${NAME}/edit`);
    await user.click(await screen.findByRole('radio', { name: 'MicroVMs and Web Functions' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(
      await screen.findByText(`The settings of ${NAME} changed since you opened this page`),
    ).toBeVisible();
    expect(screen.getByText(/It now uses subnet-1, sg-1, dual-stack addresses/)).toBeVisible();
    expect(screen.getByRole('radio', { name: 'MicroVMs and Web Functions' })).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    await screen.findByText(`The network connector ${NAME} was updated to a new version.`);
    expect(getRequestBodies(fetchMock, 'PUT', CONNECTOR_URL)).toEqual([
      { computeResourceType: null, loaded: LOADED_SETTINGS },
      {
        computeResourceType: null,
        networkProtocol: 'IPv4',
        loaded: { ...LOADED_SETTINGS, networkProtocol: 'DualStack' },
      },
    ]);
  });

  it('should send nothing when nothing changed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...NETWORK_ROUTES,
      [CONNECTOR_URL]: { body: { networkConnector: connector } },
    });
    renderApp(`/lambda/network-connectors/${NAME}/edit`);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: NAME })).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', CONNECTOR_URL)).toHaveLength(0);
  });
});
