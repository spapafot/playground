import { describe, expect, it } from 'vitest';

import type { VpcResourceMap } from '../../vpcs/vpcs-types';
import {
  buildResourceMapModel,
  connectedNodeIds,
  isEdgeHighlighted,
  modelFromVpcResourceMap,
  type ResourceMapInput,
  subnetCount,
} from './resource-map-model';

function node(id: string) {
  return { id, label: id, detail: null, href: null };
}

/**
 * vpc -> sub-a1, sub-a2 (us-east-1a), sub-b1 (us-east-1b)
 * sub-a1 -> rtb-public -> igw
 * sub-a2, sub-b1 -> rtb-private -> nat, vpce
 * rtb-orphan (no subnets) -> vpce
 */
function input(): ResourceMapInput {
  return {
    vpc: node('vpc'),
    subnets: [
      { ...node('sub-b1'), zone: 'us-east-1b', routeTableId: 'rtb-private' },
      { ...node('sub-a1'), zone: 'us-east-1a', routeTableId: 'rtb-public' },
      { ...node('sub-a2'), zone: 'us-east-1a', routeTableId: 'rtb-private' },
    ],
    routeTables: [
      { ...node('rtb-public'), connectionIds: ['igw'] },
      { ...node('rtb-private'), connectionIds: ['nat', 'vpce', 'pcx-unknown'] },
      { ...node('rtb-orphan'), connectionIds: ['vpce'] },
    ],
    connections: [node('igw'), node('nat'), node('vpce')],
  };
}

describe('buildResourceMapModel', () => {
  it('should group the subnets by zone in zone order with the zone letter', () => {
    // Act
    const model = buildResourceMapModel(input());

    // Assert
    expect(
      model.zoneGroups.map((group) => [
        group.zone,
        group.zoneLetter,
        group.subnets.map((s) => s.id),
      ]),
    ).toEqual([
      ['us-east-1a', 'a', ['sub-a1', 'sub-a2']],
      ['us-east-1b', 'b', ['sub-b1']],
    ]);
    expect(subnetCount(model)).toBe(3);
  });

  it('should connect the VPC to each subnet, each subnet to its table, and tables to targets', () => {
    // Act
    const model = buildResourceMapModel(input());

    // Assert
    expect(model.edges).toEqual([
      { from: 'vpc', to: 'sub-b1' },
      { from: 'vpc', to: 'sub-a1' },
      { from: 'vpc', to: 'sub-a2' },
      { from: 'sub-b1', to: 'rtb-private' },
      { from: 'sub-a1', to: 'rtb-public' },
      { from: 'sub-a2', to: 'rtb-private' },
      { from: 'rtb-public', to: 'igw' },
      { from: 'rtb-private', to: 'nat' },
      { from: 'rtb-private', to: 'vpce' },
      { from: 'rtb-orphan', to: 'vpce' },
    ]);
  });
});

describe('connectedNodeIds', () => {
  it('should highlight the VPC, the route table and its connections for a subnet', () => {
    // Arrange
    const model = buildResourceMapModel(input());

    // Act
    const highlighted = connectedNodeIds(model, 'sub-a2');

    // Assert
    expect([...highlighted].sort()).toEqual(['nat', 'rtb-private', 'sub-a2', 'vpc', 'vpce']);
  });

  it('should highlight the subnets and the VPC upstream of a route table', () => {
    // Arrange
    const model = buildResourceMapModel(input());

    // Act
    const highlighted = connectedNodeIds(model, 'rtb-private');

    // Assert
    expect([...highlighted].sort()).toEqual([
      'nat',
      'rtb-private',
      'sub-a2',
      'sub-b1',
      'vpc',
      'vpce',
    ]);
  });

  it('should highlight every route table that targets a connection', () => {
    // Arrange
    const model = buildResourceMapModel(input());

    // Act
    const highlighted = connectedNodeIds(model, 'vpce');

    // Assert
    expect([...highlighted].sort()).toEqual([
      'rtb-orphan',
      'rtb-private',
      'sub-a2',
      'sub-b1',
      'vpc',
      'vpce',
    ]);
  });

  it('should highlight only the edges inside the chain', () => {
    // Arrange
    const model = buildResourceMapModel(input());
    const highlighted = connectedNodeIds(model, 'sub-a1');

    // Act
    const edges = model.edges.filter((edge) => isEdgeHighlighted(edge, highlighted));

    // Assert
    expect(edges).toEqual([
      { from: 'vpc', to: 'sub-a1' },
      { from: 'sub-a1', to: 'rtb-public' },
      { from: 'rtb-public', to: 'igw' },
    ]);
  });
});

describe('modelFromVpcResourceMap', () => {
  const resourceMap: VpcResourceMap = {
    vpcId: 'vpc-0aaa',
    subnets: [
      {
        subnetId: 'subnet-0aaa',
        name: null,
        availabilityZone: 'us-east-1a',
        availabilityZoneId: 'use1-az1',
        cidrBlock: '10.200.0.0/20',
        routeTableId: 'rtb-0aaa',
        explicitRouteTable: false,
      },
    ],
    routeTables: [
      { routeTableId: 'rtb-0aaa', name: 'main', main: true, routeCount: 1, connectionIds: [] },
    ],
    connections: [
      {
        id: 'igw-0aaa',
        name: null,
        type: 'internet-gateway',
        state: 'attached',
        serviceName: null,
      },
      { id: 'nat-0aaa', name: 'nat', type: 'nat-gateway', state: 'available', serviceName: null },
    ],
    otherResources: {
      securityGroups: 0,
      networkAcls: 0,
      encryptionControls: 0,
      instanceConnectEndpoints: 0,
      flowLogs: 0,
    },
    deletionBlockers: [],
  };

  it('should label nodes by name or ID with their detail lines and links', () => {
    // Act
    const model = modelFromVpcResourceMap(
      { vpcId: 'vpc-0aaa', name: 'app', cidrBlock: '10.200.0.0/16' },
      resourceMap,
    );

    // Assert
    expect(model.vpc).toEqual({
      id: 'vpc-0aaa',
      column: 'vpc',
      label: 'app',
      detail: '10.200.0.0/16',
      href: null,
    });
    expect(model.zoneGroups[0]?.subnets[0]).toMatchObject({
      label: 'subnet-0aaa',
      detail: '10.200.0.0/20',
      href: '/vpc/subnets/subnet-0aaa',
    });
    expect(model.routeTables[0]).toMatchObject({
      label: 'main',
      detail: '1 route',
      href: '/vpc/route-tables/rtb-0aaa',
    });
    expect(model.connections.map(({ label, detail, href }) => ({ label, detail, href }))).toEqual([
      { label: 'igw-0aaa', detail: 'Internet gateway', href: '/vpc/internet-gateways/igw-0aaa' },
      { label: 'nat', detail: 'NAT gateway', href: '/vpc/nat-gateways/nat-0aaa' },
    ]);
  });

  it('should link the VPC node when a page outside the details asks for it', () => {
    // Act
    const model = modelFromVpcResourceMap(
      { vpcId: 'vpc-0aaa', name: null, cidrBlock: null },
      resourceMap,
      '/vpc/vpcs/vpc-0aaa',
    );

    // Assert
    expect(model.vpc).toMatchObject({ label: 'vpc-0aaa', href: '/vpc/vpcs/vpc-0aaa' });
  });
});
