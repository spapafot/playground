import type {
  EC2Client,
  InternetGateway,
  NatGateway,
  RouteTable,
  VpcEndpoint,
} from '@aws-sdk/client-ec2';
import { nameFromTags } from '../../ec2/ec2-mappers.js';
import { listRouteTables, routeTableForSubnet } from '../vpc-lookups.js';
import {
  listActiveInstances,
  listAttachedInternetGateways,
  listLiveNatGateways,
  listLiveVpcEndpoints,
  listNonDefaultSecurityGroups,
  listOtherNetworkInterfaces,
  listVpcSubnets,
} from './vpc-dependencies.js';
import { describeVpc } from './vpcs-service.js';

const CONNECTION_ID_PREFIXES = ['igw-', 'nat-', 'vpce-'];

export interface ResourceMapSubnet {
  subnetId: string;
  name: string | null;
  availabilityZone: string | null;
  availabilityZoneId: string | null;
  cidrBlock: string | null;
  /** The explicit route table, or the VPC's main one. */
  routeTableId: string | null;
  explicitRouteTable: boolean;
}

export interface ResourceMapRouteTable {
  routeTableId: string;
  name: string | null;
  main: boolean;
  routeCount: number;
  /** The internet gateways, NAT gateways and endpoints its routes send traffic to. */
  connectionIds: string[];
}

export type ResourceMapConnectionType = 'internet-gateway' | 'nat-gateway' | 'vpc-endpoint';

export interface ResourceMapConnection {
  id: string;
  name: string | null;
  type: ResourceMapConnectionType;
  state: string | null;
  /** The endpoint's service, for example com.amazonaws.us-east-1.s3. */
  serviceName: string | null;
}

/** What Delete VPC removes besides the map's resources, and what makes it refuse. */
export interface ResourceMapOtherResources {
  /** Security groups other than "default"; the cascade deletes them. */
  securityGroups: number;
  /** Instances that are not terminated; they block the delete. */
  instances: number;
  /** Interfaces not attached to an instance; they block the delete. */
  networkInterfaces: number;
}

export interface VpcResourceMap {
  vpcId: string;
  subnets: ResourceMapSubnet[];
  routeTables: ResourceMapRouteTable[];
  connections: ResourceMapConnection[];
  otherResources: ResourceMapOtherResources;
}

function routeTargetIds(table: RouteTable): string[] {
  const ids = (table.Routes ?? []).flatMap((route) =>
    [route.GatewayId, route.NatGatewayId].filter(
      (id): id is string =>
        id !== undefined && CONNECTION_ID_PREFIXES.some((prefix) => id.startsWith(prefix)),
    ),
  );
  return [...new Set(ids)];
}

function toRouteTable(table: RouteTable): ResourceMapRouteTable {
  return {
    routeTableId: table.RouteTableId ?? '',
    name: nameFromTags(table.Tags),
    main: (table.Associations ?? []).some((association) => association.Main),
    routeCount: table.Routes?.length ?? 0,
    connectionIds: routeTargetIds(table),
  };
}

function toConnections(
  gateways: readonly InternetGateway[],
  natGateways: readonly NatGateway[],
  endpoints: readonly VpcEndpoint[],
): ResourceMapConnection[] {
  return [
    ...gateways.map((gateway) => ({
      id: gateway.InternetGatewayId ?? '',
      name: nameFromTags(gateway.Tags),
      type: 'internet-gateway' as const,
      // An attachment reads "available" on the emulator; the console shows "Attached"
      state: 'attached',
      serviceName: null,
    })),
    ...natGateways.map((gateway) => ({
      id: gateway.NatGatewayId ?? '',
      name: nameFromTags(gateway.Tags),
      type: 'nat-gateway' as const,
      state: gateway.State ?? null,
      serviceName: null,
    })),
    ...endpoints.map((endpoint) => ({
      id: endpoint.VpcEndpointId ?? '',
      name: nameFromTags(endpoint.Tags),
      type: 'vpc-endpoint' as const,
      state: endpoint.State ?? null,
      serviceName: endpoint.ServiceName ?? null,
    })),
  ];
}

export async function getVpcResourceMap(client: EC2Client, vpcId: string): Promise<VpcResourceMap> {
  // Filters on a missing VPC answer empty lists, so the VPC is read first for the 404
  await describeVpc(client, vpcId);
  const [
    subnets,
    routeTables,
    gateways,
    natGateways,
    endpoints,
    securityGroups,
    instances,
    networkInterfaces,
  ] = await Promise.all([
    listVpcSubnets(client, vpcId),
    listRouteTables(client, vpcId),
    listAttachedInternetGateways(client, vpcId),
    listLiveNatGateways(client, vpcId),
    listLiveVpcEndpoints(client, vpcId),
    listNonDefaultSecurityGroups(client, vpcId),
    listActiveInstances(client, vpcId),
    listOtherNetworkInterfaces(client, vpcId),
  ]);
  return {
    vpcId,
    subnets: subnets.map((subnet) => {
      const subnetId = subnet.SubnetId ?? '';
      const { table, explicit } = routeTableForSubnet(routeTables, subnetId, vpcId);
      return {
        subnetId,
        name: nameFromTags(subnet.Tags),
        availabilityZone: subnet.AvailabilityZone ?? null,
        availabilityZoneId: subnet.AvailabilityZoneId ?? null,
        cidrBlock: subnet.CidrBlock ?? null,
        routeTableId: table?.RouteTableId ?? null,
        explicitRouteTable: explicit,
      };
    }),
    routeTables: routeTables.map(toRouteTable),
    connections: toConnections(gateways, natGateways, endpoints),
    otherResources: {
      securityGroups: securityGroups.length,
      instances: instances.length,
      networkInterfaces: networkInterfaces.length,
    },
  };
}
