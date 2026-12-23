import type { EC2Client, RouteTable, Tag } from '@aws-sdk/client-ec2';
import { nameFromTags } from '../../ec2/ec2-mappers.js';
import { listEncryptionControls } from '../encryption-controls/encryption-controls-service.js';
import { listNetworkAcls, listRouteTables, routeTableForSubnet } from '../vpc-lookups.js';
import { listDeletionBlockers } from './vpc-delete-blockers.js';
import {
  listAttachedInternetGateways,
  listAttachedVpnGateways,
  listCarrierGateways,
  listEgressOnlyInternetGateways,
  listInstanceConnectEndpoints,
  listLiveNatGateways,
  listLiveVpcEndpoints,
  listNonDefaultSecurityGroups,
  listOpenPeeringConnections,
  listTransitGatewayAttachments,
  listVpcFlowLogs,
  listVpcSubnets,
} from './vpc-dependencies.js';
import { describeVpc } from './vpcs-service.js';

const LOCAL_TARGET = 'local';
const ATTACHED_STATE = 'attached';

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
  /** The gateways, peering connections and endpoints its routes send traffic to. */
  connectionIds: string[];
}

export type ResourceMapConnectionType =
  | 'internet-gateway'
  | 'egress-only-internet-gateway'
  | 'carrier-gateway'
  | 'nat-gateway'
  | 'virtual-private-gateway'
  | 'transit-gateway'
  | 'peering-connection'
  | 'vpc-endpoint';

export interface ResourceMapConnection {
  /** The route target. For a transit gateway, its own ID and not the attachment's. */
  id: string;
  name: string | null;
  type: ResourceMapConnectionType;
  state: string | null;
  /** The endpoint's service, for example com.amazonaws.us-east-1.s3. */
  serviceName: string | null;
}

/** What Delete VPC removes besides the map's resources. */
export interface ResourceMapOtherResources {
  /** Security groups other than "default"; the cascade deletes them. */
  securityGroups: number;
  /** Network ACLs other than the default one; they go with the VPC. */
  networkAcls: number;
  encryptionControls: number;
  /** EC2 Instance Connect endpoints; the cascade deletes them. */
  instanceConnectEndpoints: number;
  /** Flow logs of the VPC, its subnets and interfaces; the cascade deletes them. */
  flowLogs: number;
}

export interface VpcResourceMap {
  vpcId: string;
  subnets: ResourceMapSubnet[];
  routeTables: ResourceMapRouteTable[];
  connections: ResourceMapConnection[];
  otherResources: ResourceMapOtherResources;
  /** Why Delete VPC refuses, as sentences that name what the user has to remove first. */
  deletionBlockers: string[];
}

function routeTargetIds(table: RouteTable): string[] {
  const ids = (table.Routes ?? []).flatMap((route) =>
    [
      route.GatewayId,
      route.NatGatewayId,
      route.EgressOnlyInternetGatewayId,
      route.CarrierGatewayId,
      route.TransitGatewayId,
      route.VpcPeeringConnectionId,
    ].filter((id): id is string => id !== undefined && id !== LOCAL_TARGET),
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

interface ConnectionSource {
  id: string | undefined;
  tags: Tag[] | undefined;
  state: string | undefined;
  serviceName?: string;
}

function toConnections(
  type: ResourceMapConnectionType,
  sources: readonly ConnectionSource[],
): ResourceMapConnection[] {
  return sources.map((source) => ({
    id: source.id ?? '',
    name: nameFromTags(source.tags),
    type,
    state: source.state ?? null,
    serviceName: source.serviceName ?? null,
  }));
}

/** Everything the routes of the VPC can point to, in the order the map lists it. */
async function listConnections(client: EC2Client, vpcId: string): Promise<ResourceMapConnection[]> {
  const [
    internetGateways,
    egressOnlyGateways,
    carrierGateways,
    natGateways,
    vpnGateways,
    transitAttachments,
    peeringConnections,
    endpoints,
  ] = await Promise.all([
    listAttachedInternetGateways(client, vpcId),
    listEgressOnlyInternetGateways(client, vpcId),
    listCarrierGateways(client, vpcId),
    listLiveNatGateways(client, vpcId),
    listAttachedVpnGateways(client, vpcId),
    listTransitGatewayAttachments(client, vpcId),
    listOpenPeeringConnections(client, vpcId),
    listLiveVpcEndpoints(client, vpcId),
  ]);
  return [
    ...toConnections(
      'internet-gateway',
      internetGateways.map((gateway) => ({
        id: gateway.InternetGatewayId,
        tags: gateway.Tags,
        // An attachment reads "available" on the emulator; the console shows "Attached"
        state: ATTACHED_STATE,
      })),
    ),
    ...toConnections(
      'egress-only-internet-gateway',
      egressOnlyGateways.map((gateway) => ({
        id: gateway.EgressOnlyInternetGatewayId,
        tags: gateway.Tags,
        state: ATTACHED_STATE,
      })),
    ),
    ...toConnections(
      'carrier-gateway',
      carrierGateways.map((gateway) => ({
        id: gateway.CarrierGatewayId,
        tags: gateway.Tags,
        state: gateway.State,
      })),
    ),
    ...toConnections(
      'nat-gateway',
      natGateways.map((gateway) => ({
        id: gateway.NatGatewayId,
        tags: gateway.Tags,
        state: gateway.State,
      })),
    ),
    ...toConnections(
      'virtual-private-gateway',
      vpnGateways.map((gateway) => ({
        id: gateway.VpnGatewayId,
        tags: gateway.Tags,
        state: gateway.VpcAttachments?.find((attachment) => attachment.VpcId === vpcId)?.State,
      })),
    ),
    ...toConnections(
      'transit-gateway',
      transitAttachments.map((attachment) => ({
        id: attachment.TransitGatewayId,
        tags: attachment.Tags,
        state: attachment.State,
      })),
    ),
    ...toConnections(
      'peering-connection',
      peeringConnections.map((connection) => ({
        id: connection.VpcPeeringConnectionId,
        tags: connection.Tags,
        state: connection.Status?.Code,
      })),
    ),
    ...toConnections(
      'vpc-endpoint',
      endpoints.map((endpoint) => ({
        id: endpoint.VpcEndpointId,
        tags: endpoint.Tags,
        state: endpoint.State,
        serviceName: endpoint.ServiceName,
      })),
    ),
  ];
}

export async function getVpcResourceMap(client: EC2Client, vpcId: string): Promise<VpcResourceMap> {
  // Filters on a missing VPC answer empty lists, so the VPC is read first for the 404
  await describeVpc(client, vpcId);
  const [
    subnets,
    routeTables,
    connections,
    securityGroups,
    networkAcls,
    encryptionControls,
    instanceConnectEndpoints,
    flowLogs,
    deletionBlockers,
  ] = await Promise.all([
    listVpcSubnets(client, vpcId),
    listRouteTables(client, vpcId),
    listConnections(client, vpcId),
    listNonDefaultSecurityGroups(client, vpcId),
    listNetworkAcls(client, vpcId),
    listEncryptionControls(client, [vpcId]),
    listInstanceConnectEndpoints(client, vpcId),
    listVpcFlowLogs(client, vpcId),
    listDeletionBlockers(client, vpcId),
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
    connections,
    otherResources: {
      securityGroups: securityGroups.length,
      networkAcls: networkAcls.filter((acl) => !acl.IsDefault).length,
      encryptionControls: encryptionControls.length,
      instanceConnectEndpoints: instanceConnectEndpoints.length,
      flowLogs: flowLogs.length,
    },
    deletionBlockers,
  };
}
