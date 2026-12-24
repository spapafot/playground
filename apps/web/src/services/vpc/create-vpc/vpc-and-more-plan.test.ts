import { describe, expect, it } from 'vitest';

import { previewResourceMapModel } from '../components/resource-map/preview-model';
import { planVpcAndMore, type VpcAndMoreLayout } from './vpc-and-more-plan';

function layout(overrides: Partial<VpcAndMoreLayout> = {}): VpcAndMoreLayout {
  return {
    namePrefix: 'project',
    zones: ['us-east-1a', 'us-east-1b'],
    publicSubnetCidrs: ['10.0.0.0/20', '10.0.16.0/20'],
    privateSubnetCidrs: ['10.0.128.0/20', '10.0.144.0/20'],
    natGateways: 'none',
    vpcEndpoints: 's3-gateway',
    ipv6: 'none',
    egressOnlyInternetGateway: false,
    ...overrides,
  };
}

describe('planVpcAndMore', () => {
  it('should generate the captured names for "project"', () => {
    // Act
    const plan = planVpcAndMore(layout());

    // Assert
    expect(plan.vpcName).toBe('project-vpc');
    expect(plan.subnets.map((subnet) => subnet.name)).toEqual([
      'project-subnet-public1-us-east-1a',
      'project-subnet-public2-us-east-1b',
      'project-subnet-private1-us-east-1a',
      'project-subnet-private2-us-east-1b',
    ]);
    expect(plan.routeTables.map((table) => table.name)).toEqual([
      'project-rtb-public',
      'project-rtb-private1-us-east-1a',
      'project-rtb-private2-us-east-1b',
    ]);
    expect(plan.connections.map((connection) => connection.name)).toEqual([
      'project-igw',
      'project-vpce-s3',
    ]);
  });

  it('should add one NAT gateway per AZ and route each private table to its AZ', () => {
    // Act
    const plan = planVpcAndMore(layout({ natGateways: 'zonal', vpcEndpoints: 'none' }));

    // Assert
    expect(plan.connections.map((connection) => connection.name)).toEqual([
      'project-igw',
      'project-nat-public1-us-east-1a',
      'project-nat-public2-us-east-1b',
    ]);
    expect(plan.routeTables.map((table) => [table.key, table.connectionKeys])).toEqual([
      ['rtb-public', ['igw']],
      ['rtb-private1', ['nat-us-east-1a']],
      ['rtb-private2', ['nat-us-east-1b']],
    ]);
  });

  it('should add the IPv6 routes and the egress-only gateway of the private tables', () => {
    // Act
    const plan = planVpcAndMore(
      layout({ ipv6: 'amazon', egressOnlyInternetGateway: true, vpcEndpoints: 'none' }),
    );

    // Assert: two local routes each, and both default routes of the public table
    expect(plan.routeTables.map((table) => [table.connectionKeys, table.routeCount])).toEqual([
      [['igw'], 4],
      [['eigw'], 3],
      [['eigw'], 3],
    ]);
    expect(plan.connections.map((connection) => connection.name)).toEqual([
      'project-igw',
      'project-eigw',
    ]);
  });

  it('should count the local, default and endpoint routes of each table', () => {
    // Act
    const plan = planVpcAndMore(layout({ natGateways: 'zonal' }));

    // Assert
    expect(plan.routeTables.map((table) => table.routeCount)).toEqual([2, 3, 3]);
  });

  it('should put the S3 endpoint on the public table when there are no private subnets', () => {
    // Act
    const plan = planVpcAndMore(layout({ privateSubnetCidrs: [] }));

    // Assert
    expect(plan.routeTables).toEqual([
      expect.objectContaining({ key: 'rtb-public', connectionKeys: ['igw', 'vpce-s3'] }),
    ]);
  });

  it('should leave out the internet gateway when there are no public subnets', () => {
    // Act
    const plan = planVpcAndMore(layout({ publicSubnetCidrs: [], natGateways: 'zonal' }));

    // Assert
    expect(plan.connections.map((connection) => connection.type)).toEqual(['vpc-endpoint']);
  });
});

describe('previewResourceMapModel', () => {
  it('should name the nodes by their type when auto-generation is off', () => {
    // Act
    const model = previewResourceMapModel(
      planVpcAndMore(layout({ namePrefix: null })),
      '10.0.0.0/16',
    );

    // Assert
    expect(model.vpc).toMatchObject({ label: 'VPC', detail: '10.0.0.0/16' });
    expect(model.zoneGroups[0]?.subnets.map((subnet) => subnet.label)).toEqual([
      'Public subnet',
      'Private subnet',
    ]);
    expect(model.routeTables.map((table) => table.label)).toEqual([
      'Public route table',
      'Private route table',
      'Private route table',
    ]);
    expect(model.connections.map((connection) => connection.label)).toEqual([
      'Internet gateway',
      'VPC endpoint',
    ]);
    // The label already is the type, so "Show details" adds no second "Internet gateway"
    expect(model.connections.map((connection) => connection.detail)).toEqual([null, null]);
  });

  it('should mark each subnet public or private for its zone badge', () => {
    // Act
    const model = previewResourceMapModel(planVpcAndMore(layout()), '10.0.0.0/16');

    // Assert
    expect(model.zoneGroups[0]?.subnets.map((subnet) => subnet.subnetKind)).toEqual([
      'public',
      'private',
    ]);
  });

  it('should wire the private subnets to their tables and the tables to the endpoint', () => {
    // Act
    const model = previewResourceMapModel(planVpcAndMore(layout()), '10.0.0.0/16');

    // Assert
    expect(model.edges).toContainEqual({ from: 'subnet-private1', to: 'rtb-private1' });
    expect(model.edges).toContainEqual({ from: 'rtb-private2', to: 'vpce-s3' });
    expect(model.edges).toContainEqual({ from: 'subnet-public2', to: 'rtb-public' });
  });
});
