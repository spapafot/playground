import {
  CreateInstanceConnectEndpointCommand,
  CreateVpcEndpointCommand,
  DeleteInstanceConnectEndpointCommand,
  DeleteVpcEndpointsCommand,
  DescribeInstanceConnectEndpointsCommand,
  DescribeVpcEndpointsCommand,
  type EC2Client,
  type Ec2InstanceConnectEndpoint,
  type IpAddressType,
  ModifyInstanceConnectEndpointCommand,
  ModifyVpcEndpointCommand,
  paginateDescribeInstanceConnectEndpoints,
  paginateDescribeVpcEndpoints,
  type VpcEndpoint,
} from '@aws-sdk/client-ec2';
import { type Ec2Tag, nameFromTags, toIsoTime, toTags } from '../../ec2/ec2-mappers.js';
import { editedList, type ListEdit, pendingEdit } from '../list-edits.js';
import { assertUnchanged } from '../stale-edits.js';
import { assertAllDeleted, invalidInputError, notFoundError } from '../vpc-errors.js';
import { collect } from '../vpc-pages.js';
import { nameTagSpecifications } from '../vpc-tags.js';

/** EC2's endpoint types, plus EC2 Instance Connect endpoints, which the console lists with them. */
export type EndpointType = 'Gateway' | 'Interface' | 'GatewayLoadBalancer' | 'InstanceConnect';

const INSTANCE_CONNECT_TYPE: EndpointType = 'InstanceConnect';
const INSTANCE_CONNECT_ID_PREFIX = 'eice-';

export interface EndpointSummary {
  endpointId: string;
  name: string | null;
  endpointType: string | null;
  /** "available"; Instance Connect endpoints have their own, such as "create-complete". */
  state: string | null;
  stateMessage: string | null;
  /** null for an Instance Connect endpoint. */
  serviceName: string | null;
  vpcId: string | null;
  subnetIds: string[];
  routeTableIds: string[];
  securityGroupIds: string[];
  networkInterfaceIds: string[];
  ipAddressType: string | null;
  privateDnsEnabled: boolean;
  dnsNames: string[];
  policyDocument: string | null;
  /** null for the types without the setting. */
  preserveClientIp: boolean | null;
  createdAt: string | null;
  tags: Ec2Tag[];
}

export function toEndpointSummary(endpoint: VpcEndpoint): EndpointSummary {
  const dnsNames = (endpoint.DnsEntries ?? []).flatMap((entry) => entry.DnsName ?? []);
  return {
    endpointId: endpoint.VpcEndpointId ?? '',
    name: nameFromTags(endpoint.Tags),
    endpointType: endpoint.VpcEndpointType ?? null,
    state: endpoint.State ?? null,
    stateMessage: endpoint.LastError?.Message ?? null,
    serviceName: endpoint.ServiceName ?? null,
    vpcId: endpoint.VpcId ?? null,
    subnetIds: endpoint.SubnetIds ?? [],
    routeTableIds: endpoint.RouteTableIds ?? [],
    securityGroupIds: (endpoint.Groups ?? []).flatMap((group) => group.GroupId ?? []),
    networkInterfaceIds: endpoint.NetworkInterfaceIds ?? [],
    ipAddressType: endpoint.IpAddressType ?? null,
    privateDnsEnabled: endpoint.PrivateDnsEnabled ?? false,
    // The emulator points every name at itself, so they are all the same
    dnsNames: [...new Set(dnsNames)],
    policyDocument: endpoint.PolicyDocument ?? null,
    preserveClientIp: null,
    createdAt: toIsoTime(endpoint.CreationTimestamp),
    tags: toTags(endpoint.Tags),
  };
}

export function toInstanceConnectSummary(endpoint: Ec2InstanceConnectEndpoint): EndpointSummary {
  return {
    endpointId: endpoint.InstanceConnectEndpointId ?? '',
    name: nameFromTags(endpoint.Tags),
    endpointType: INSTANCE_CONNECT_TYPE,
    state: endpoint.State ?? null,
    stateMessage: endpoint.StateMessage ?? null,
    serviceName: null,
    vpcId: endpoint.VpcId ?? null,
    subnetIds: endpoint.SubnetId ? [endpoint.SubnetId] : [],
    routeTableIds: [],
    securityGroupIds: endpoint.SecurityGroupIds ?? [],
    networkInterfaceIds: endpoint.NetworkInterfaceIds ?? [],
    ipAddressType: endpoint.IpAddressType ?? null,
    privateDnsEnabled: false,
    dnsNames: endpoint.DnsName ? [endpoint.DnsName] : [],
    policyDocument: null,
    preserveClientIp: endpoint.PreserveClientIp ?? false,
    createdAt: toIsoTime(endpoint.CreatedAt),
    tags: toTags(endpoint.Tags),
  };
}

function isInstanceConnect(endpointId: string): boolean {
  return endpointId.startsWith(INSTANCE_CONNECT_ID_PREFIX);
}

/** Every endpoint, with the deleted Instance Connect ones the emulator still lists. */
export async function listEndpoints(client: EC2Client): Promise<EndpointSummary[]> {
  const [endpoints, instanceConnectEndpoints] = await Promise.all([
    collect(paginateDescribeVpcEndpoints({ client }, {}), (page) => page.VpcEndpoints),
    collect(
      paginateDescribeInstanceConnectEndpoints({ client }, {}),
      (page) => page.InstanceConnectEndpoints,
    ),
  ]);
  return [
    ...endpoints.map(toEndpointSummary),
    ...instanceConnectEndpoints.map(toInstanceConnectSummary),
  ];
}

export async function getEndpoint(client: EC2Client, endpointId: string): Promise<EndpointSummary> {
  if (isInstanceConnect(endpointId)) {
    const output = await client.send(
      new DescribeInstanceConnectEndpointsCommand({ InstanceConnectEndpointIds: [endpointId] }),
    );
    const endpoint = output.InstanceConnectEndpoints?.[0];
    if (endpoint) return toInstanceConnectSummary(endpoint);
  } else {
    const output = await client.send(
      new DescribeVpcEndpointsCommand({ VpcEndpointIds: [endpointId] }),
    );
    const endpoint = output.VpcEndpoints?.[0];
    if (endpoint) return toEndpointSummary(endpoint);
  }
  throw notFoundError('InvalidVpcEndpointId.NotFound', 'endpoint', endpointId);
}

interface CreateEndpointCommon {
  name?: string;
  tags: Ec2Tag[];
}

interface CreateServiceEndpointCommon extends CreateEndpointCommon {
  vpcId: string;
  serviceName: string;
  /** Full access when it is left out. */
  policyDocument?: string;
}

export type CreateEndpointInput =
  | (CreateServiceEndpointCommon & { type: 'Gateway'; routeTableIds: string[] })
  | (CreateServiceEndpointCommon & {
      type: 'Interface';
      /** One subnet per Availability Zone; the address is picked when it is left out. */
      subnets: Array<{ subnetId: string; ipv4Address?: string }>;
      /** The VPC's default group when it is empty. */
      securityGroupIds: string[];
      privateDnsEnabled: boolean;
      ipAddressType: IpAddressType;
    })
  | (Omit<CreateServiceEndpointCommon, 'policyDocument'> & {
      type: 'GatewayLoadBalancer';
      subnetId: string;
      ipAddressType: IpAddressType;
    })
  | (CreateEndpointCommon & {
      type: 'InstanceConnect';
      subnetId: string;
      securityGroupIds: string[];
      preserveClientIp: boolean;
      ipAddressType: IpAddressType;
    });

type ServiceEndpointInput = Exclude<CreateEndpointInput, { type: 'InstanceConnect' }>;

function orUndefined(ids: readonly string[]): string[] | undefined {
  return ids.length > 0 ? [...ids] : undefined;
}

function typeSpecificInput(input: ServiceEndpointInput) {
  switch (input.type) {
    case 'Gateway':
      return {
        RouteTableIds: orUndefined(input.routeTableIds),
        PolicyDocument: input.policyDocument,
      };
    case 'Interface': {
      const fixedAddresses = input.subnets.flatMap(({ subnetId, ipv4Address }) =>
        ipv4Address ? [{ SubnetId: subnetId, Ipv4: ipv4Address }] : [],
      );
      return {
        SubnetIds: input.subnets.map((subnet) => subnet.subnetId),
        SubnetConfigurations: fixedAddresses.length > 0 ? fixedAddresses : undefined,
        SecurityGroupIds: orUndefined(input.securityGroupIds),
        PrivateDnsEnabled: input.privateDnsEnabled,
        IpAddressType: input.ipAddressType,
        PolicyDocument: input.policyDocument,
      };
    }
    case 'GatewayLoadBalancer':
      return { SubnetIds: [input.subnetId], IpAddressType: input.ipAddressType };
  }
}

export async function createEndpoint(
  client: EC2Client,
  input: CreateEndpointInput,
): Promise<EndpointSummary> {
  if (input.type === 'InstanceConnect') {
    const output = await client.send(
      new CreateInstanceConnectEndpointCommand({
        SubnetId: input.subnetId,
        SecurityGroupIds: orUndefined(input.securityGroupIds),
        PreserveClientIp: input.preserveClientIp,
        IpAddressType: input.ipAddressType,
        TagSpecifications: nameTagSpecifications(
          'instance-connect-endpoint',
          input.name,
          input.tags,
        ),
      }),
    );
    if (!output.InstanceConnectEndpoint) {
      throw new Error('CreateInstanceConnectEndpoint returned no endpoint.');
    }
    return toInstanceConnectSummary(output.InstanceConnectEndpoint);
  }
  const output = await client.send(
    new CreateVpcEndpointCommand({
      VpcEndpointType: input.type,
      VpcId: input.vpcId,
      ServiceName: input.serviceName,
      ...typeSpecificInput(input),
      TagSpecifications: nameTagSpecifications('vpc-endpoint', input.name, input.tags),
    }),
  );
  if (!output.VpcEndpoint) throw new Error('CreateVpcEndpoint returned no endpoint.');
  return toEndpointSummary(output.VpcEndpoint);
}

/** The settings of the "Manage ..." and "Modify ..." actions; only what changes is sent. */
export interface UpdateEndpointInput {
  routeTableIds?: ListEdit;
  subnetIds?: ListEdit;
  securityGroupIds?: ListEdit;
  /** null puts the full access policy back. `previous` is the policy that the page showed. */
  policy?: { document: string | null; previous: string | null };
  privateDnsEnabled?: boolean;
  preserveClientIp?: boolean;
}

/** The groups after the edit. An endpoint with network interfaces needs at least one. */
function editedGroups(current: EndpointSummary, edit: ListEdit): string[] {
  const groupIds = editedList(current.securityGroupIds, edit);
  if (groupIds.length === 0) {
    throw invalidInputError('An endpoint needs at least one security group.');
  }
  return groupIds;
}

/** The emulator takes the last subnet away and leaves the endpoint without an address. */
function assertSubnetsLeft(current: EndpointSummary, edit: ListEdit): void {
  if (edit.remove.length > 0 && editedList(current.subnetIds, edit).length === 0) {
    throw invalidInputError('An endpoint needs at least one subnet.');
  }
}

async function updateInstanceConnectEndpoint(
  client: EC2Client,
  endpointId: string,
  input: UpdateEndpointInput,
): Promise<void> {
  if (
    input.routeTableIds !== undefined ||
    input.subnetIds !== undefined ||
    input.policy !== undefined ||
    input.privateDnsEnabled !== undefined
  ) {
    throw invalidInputError(
      'An EC2 Instance Connect Endpoint has only security groups and the client IP setting.',
    );
  }
  const { securityGroupIds } = input;
  await client.send(
    new ModifyInstanceConnectEndpointCommand({
      InstanceConnectEndpointId: endpointId,
      SecurityGroupIds:
        securityGroupIds && editedGroups(await getEndpoint(client, endpointId), securityGroupIds),
      PreserveClientIp: input.preserveClientIp,
    }),
  );
}

/** Reads the current endpoint first, to leave out what is already so and to compare the policy. */
export async function updateEndpoint(
  client: EC2Client,
  endpointId: string,
  input: UpdateEndpointInput,
): Promise<void> {
  if (isInstanceConnect(endpointId)) {
    await updateInstanceConnectEndpoint(client, endpointId, input);
    return;
  }
  if (input.preserveClientIp !== undefined) {
    throw invalidInputError('Only an EC2 Instance Connect Endpoint can preserve the client IP.');
  }
  const current = await getEndpoint(client, endpointId);
  const { policy } = input;
  if (policy) {
    assertUnchanged(
      `The policy of ${endpointId}`,
      [String(current.policyDocument)],
      [String(policy.previous)],
    );
  }
  if (input.securityGroupIds) editedGroups(current, input.securityGroupIds);
  if (input.subnetIds) assertSubnetsLeft(current, input.subnetIds);
  const routeTables = pendingEdit(current.routeTableIds, input.routeTableIds);
  const subnets = pendingEdit(current.subnetIds, input.subnetIds);
  const securityGroups = pendingEdit(current.securityGroupIds, input.securityGroupIds);
  await client.send(
    new ModifyVpcEndpointCommand({
      VpcEndpointId: endpointId,
      AddRouteTableIds: routeTables.add,
      RemoveRouteTableIds: routeTables.remove,
      AddSubnetIds: subnets.add,
      RemoveSubnetIds: subnets.remove,
      AddSecurityGroupIds: securityGroups.add,
      RemoveSecurityGroupIds: securityGroups.remove,
      PolicyDocument: policy?.document ?? undefined,
      ResetPolicy: policy?.document === null || undefined,
      PrivateDnsEnabled: input.privateDnsEnabled,
    }),
  );
}

export async function deleteEndpoint(client: EC2Client, endpointId: string): Promise<void> {
  if (isInstanceConnect(endpointId)) {
    await client.send(
      new DeleteInstanceConnectEndpointCommand({ InstanceConnectEndpointId: endpointId }),
    );
    return;
  }
  const output = await client.send(new DeleteVpcEndpointsCommand({ VpcEndpointIds: [endpointId] }));
  assertAllDeleted(output.Unsuccessful, 'endpoint');
}
