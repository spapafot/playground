import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import type { HttpVpcLink, RestVpcLink, VpcLinkNetwork } from './vpc-links-types';

const LINKS_API = '/api/apigateway/vpc-links';
const NLB_ARN =
  'arn:aws:elasticloadbalancing:us-east-1:000000000000:loadbalancer/net/pets-nlb/50dc6c495c0c9188';

const restLink: RestVpcLink = {
  id: 'vl0001',
  name: 'pets-link',
  description: 'Reaches the pets service',
  targetArns: [NLB_ARN],
  status: 'AVAILABLE',
  statusMessage: null,
};

const httpLink: HttpVpcLink = {
  id: 'abc123',
  name: 'orders-link',
  subnetIds: ['subnet-0a1b2c'],
  securityGroupIds: [],
  status: 'AVAILABLE',
  statusMessage: null,
  createdDate: '2026-11-14T10:00:00.000Z',
};

const network: VpcLinkNetwork = {
  loadBalancers: [{ arn: NLB_ARN, name: 'pets-nlb', type: 'network', scheme: 'internal' }],
  subnets: [
    { id: 'subnet-0a1b2c', vpcId: 'vpc-0011', availabilityZone: 'us-east-1a', name: 'private-a' },
  ],
  securityGroups: [{ id: 'sg-0abc', vpcId: 'vpc-0011', name: 'default' }],
};

function mockVpcLinkApi() {
  return mockApi({
    [`${LINKS_API}/rest`]: { body: { vpcLinks: [restLink] } },
    [`${LINKS_API}/http`]: { body: { vpcLinks: [httpLink] } },
    [`${LINKS_API}/network`]: { body: { network } },
    [`POST ${LINKS_API}/rest`]: { status: 201, body: { vpcLink: restLink } },
    [`POST ${LINKS_API}/http`]: { status: 201, body: { vpcLink: httpLink } },
    [`PATCH ${LINKS_API}/rest/vl0001`]: { body: { vpcLink: restLink } },
    [`DELETE ${LINKS_API}/http/abc123`]: { status: 204 },
  });
}

describe('VPC links page', () => {
  it('should list the links of both API types', async () => {
    // Arrange
    mockVpcLinkApi();

    // Act
    renderApp('/apigateway/vpc-links');

    // Assert
    expect(await screen.findByText('pets-link')).toBeInTheDocument();
    expect(await screen.findByText('orders-link')).toBeInTheDocument();
    expect(screen.getByText(NLB_ARN)).toBeInTheDocument();
    expect(screen.getByText('subnet-0a1b2c')).toBeInTheDocument();
  });

  it('should rename a REST VPC link and change its description', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockVpcLinkApi();
    renderApp('/apigateway/vpc-links');
    await user.click(await screen.findByRole('radio', { name: /pets-link/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Edit REST VPC link' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.clear(dialog.getByRole('textbox', { name: 'Name' }));
    await user.type(dialog.getByRole('textbox', { name: 'Name' }), 'pets-private');
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Successfully updated VPC link pets-private.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', `${LINKS_API}/rest/vl0001`)).toEqual([
      { name: 'pets-private', description: 'Reaches the pets service' },
    ]);
  });

  it('should delete an HTTP VPC link and keep the success message', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockVpcLinkApi();
    renderApp('/apigateway/vpc-links');
    await user.click(await screen.findByRole('radio', { name: /orders-link/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete HTTP VPC link' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.type(dialog.getByRole('textbox'), 'delete');
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('VPC link orders-link was deleted.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', `${LINKS_API}/http/abc123`)).toHaveLength(1);
  });
});

describe('Create VPC link page', () => {
  it('should create a REST VPC link to the chosen load balancer', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockVpcLinkApi();
    renderApp('/apigateway/vpc-links/create');
    await screen.findByRole('heading', { name: 'Create VPC link' });

    // Act
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'inventory-link');
    await user.click(screen.getByRole('button', { name: /Target NLB/ }));
    await user.click(await screen.findByRole('option', { name: /pets-nlb/ }));
    await user.click(screen.getByRole('button', { name: 'Create VPC link' }));

    // Assert
    expect(await screen.findByText('Successfully created VPC link inventory-link.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', `${LINKS_API}/rest`)).toEqual([
      { name: 'inventory-link', description: '', targetArns: [NLB_ARN], tags: {} },
    ]);
  });

  it('should ask for a subnet and refuse a taken name for an HTTP VPC link', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockVpcLinkApi();
    renderApp('/apigateway/vpc-links/create');
    await screen.findByRole('heading', { name: 'Create VPC link' });

    // Act
    await user.click(screen.getByRole('radio', { name: /VPC link for HTTP APIs/ }));
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'orders-link');
    await user.click(screen.getByRole('button', { name: 'Create VPC link' }));

    // Assert
    expect(await screen.findByText('A VPC link named orders-link already exists.')).toBeVisible();
    expect(screen.getByText('Choose at least one subnet.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', `${LINKS_API}/http`)).toHaveLength(0);
  });
});
