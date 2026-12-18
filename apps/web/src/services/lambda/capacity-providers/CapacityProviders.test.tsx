import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { ACCOUNT_ID, functionArn, roleArn } from '../lambda-test-data';
import type { CapacityProviderDetail } from './capacity-providers-api';

const NAME = 'orders-fleet';
const LIST_URL = '/api/lambda/capacity-providers';
const PROVIDER_URL = `${LIST_URL}/${NAME}`;
const MAX_VCPUS = 100;
const provider: CapacityProviderDetail = {
  name: NAME,
  arn: `arn:aws:lambda:us-east-1:${ACCOUNT_ID}:capacity-provider:${NAME}`,
  state: 'Active',
  subnetIds: ['subnet-1'],
  securityGroupIds: ['sg-1'],
  operatorRoleArn: roleArn('operator'),
  architecture: 'x86_64',
  allowedInstanceTypes: [],
  excludedInstanceTypes: ['t3.*'],
  maxVCpuCount: MAX_VCPUS,
  targetCpuUtilization: null,
  kmsKeyArn: null,
  lastModified: '2026-11-14T10:00:00.000Z',
  functionVersions: [{ functionArn: `${functionArn('orders-api')}:1`, state: 'Active' }],
};
const NETWORK_ROUTES = {
  '/api/ec2/network/vpcs': {
    body: {
      vpcs: [{ vpcId: 'vpc-1', name: 'main', isDefault: true, cidrBlock: '10.0.0.0/16' }],
    },
  },
  '/api/ec2/network/subnets': {
    body: { subnets: [{ subnetId: 'subnet-1', vpcId: 'vpc-1', name: null }] },
  },
  '/api/ec2/network/security-groups': {
    body: { securityGroups: [{ groupId: 'sg-1', vpcId: 'vpc-1', groupName: 'default' }] },
  },
};

describe('CapacityProviderListPage', () => {
  it('should delete the selected capacity provider and confirm it', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    mockApi({
      [LIST_URL]: () => ({ body: { capacityProviders: isDeleted ? [] : [provider] } }),
      [`DELETE ${PROVIDER_URL}`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
    });
    renderApp('/lambda/capacity-providers');

    // Act
    await user.click(await screen.findByRole('radio', { name: `Select ${NAME}` }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete capacity provider' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText(new RegExp(`${NAME}.*deleted`))).toBeVisible();
    expect(await screen.findByText('No capacity providers')).toBeVisible();
  });
});

describe('CapacityProviderDetailPage', () => {
  it('should show the instance rules and the function versions', async () => {
    // Arrange
    mockApi({ [PROVIDER_URL]: { body: { capacityProvider: provider } } });

    // Act
    renderApp(`/lambda/capacity-providers/${NAME}`);

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: NAME })).toBeVisible();
    expect(screen.getByText('All except t3.*')).toBeVisible();
    const versions = screen.getByRole('table', { name: 'Function versions' });
    expect(within(versions).getByRole('link', { name: 'orders-api' })).toHaveAttribute(
      'href',
      '/lambda/functions/orders-api',
    );
  });
});

describe('CreateCapacityProviderPage', () => {
  it('should create a capacity provider in a VPC with a new operator role', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...NETWORK_ROUTES,
      [`POST ${LIST_URL}`]: { status: 201, body: { capacityProvider: provider } },
      [PROVIDER_URL]: { body: { capacityProvider: provider } },
    });
    renderApp('/lambda/capacity-providers/create');
    await user.type(await screen.findByRole('textbox', { name: 'Name' }), NAME);

    // Act
    await user.click(screen.getByRole('button', { name: /^VPC/ }));
    await user.click(await screen.findByRole('option', { name: /vpc-1/ }));
    await user.click(screen.getByRole('button', { name: /^Subnets/ }));
    await user.click(await screen.findByRole('option', { name: /subnet-1/ }));
    await user.click(screen.getByRole('button', { name: /^Security groups/ }));
    await user.click(await screen.findByRole('option', { name: /sg-1/ }));
    await user.click(screen.getByRole('radio', { name: /Allow only specific instance types/ }));
    await user.type(
      screen.getByRole('textbox', { name: 'Allowed instance types' }),
      'm8i.*, c8i.large',
    );
    await user.click(screen.getByRole('button', { name: 'Create capacity provider' }));

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: NAME })).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', LIST_URL)).toEqual([
      {
        name: NAME,
        subnetIds: ['subnet-1'],
        securityGroupIds: ['sg-1'],
        operatorRole: { type: 'create' },
        architecture: 'x86_64',
        allowedInstanceTypes: ['m8i.*', 'c8i.large'],
        excludedInstanceTypes: [],
        targetCpuUtilization: null,
        tags: {},
      },
    ]);
  });

  it('should ask for the name and the VPC', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(NETWORK_ROUTES);
    renderApp('/lambda/capacity-providers/create');

    // Act
    await user.click(await screen.findByRole('button', { name: 'Create capacity provider' }));

    // Assert
    expect(screen.getByText('Choose a VPC.')).toBeVisible();
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveAccessibleDescription(
      /Enter a name of 1 to 140/,
    );
    expect(getRequestBodies(fetchMock, 'POST', LIST_URL)).toEqual([]);
  });
});

describe('EditCapacityProviderPage', () => {
  it('should save a CPU target', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [PROVIDER_URL]: { body: { capacityProvider: provider } },
      [`PATCH ${PROVIDER_URL}`]: { body: { capacityProvider: provider } },
    });
    renderApp(`/lambda/capacity-providers/${NAME}/edit`);

    // Act
    await user.click(await screen.findByRole('radio', { name: /Manual/ }));
    const target = screen.getByRole('spinbutton', { name: 'Target CPU utilization (%)' });
    await user.clear(target);
    await user.type(target, '60');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText(`The capacity provider ${NAME} was updated.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', PROVIDER_URL)).toEqual([
      { maxVCpuCount: MAX_VCPUS, targetCpuUtilization: 60 },
    ]);
  });
});
