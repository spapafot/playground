import { DescribeSubnetsCommand } from '@aws-sdk/client-ec2';
import {
  CreateNetworkConnectorCommand,
  DeleteNetworkConnectorCommand,
  GetNetworkConnectorCommand,
  type GetNetworkConnectorResponse,
  ListNetworkConnectorsCommand,
  ListNetworkConnectorVersionsCommand,
  type NetworkConnectorConfiguration,
  type NetworkConnectorSummary as AwsConnectorSummary,
  type NetworkConnectorVersionSummary,
  UpdateNetworkConnectorCommand,
} from '@aws-sdk/client-lambda-core';
import { type RoleChoice, withRole } from '../execution-role/new-role.js';
import { assertLoadedState } from '../../shared/loaded-state.js';
import type { LambdaContext } from '../lambda-context.js';

/** The AWS managed policy that lets Lambda manage the connector's network interfaces. */
const OPERATOR_POLICY_ARN = 'arn:aws:iam::aws:policy/AWSLambdaNetworkConnectorOperatorPolicy';

export type ComputeResourceType = 'MicroVm' | 'WebFunction';
export type NetworkProtocol = 'IPv4' | 'DualStack';

export interface NetworkConnectorSummary {
  name: string;
  arn: string;
  id: string;
  type: string;
  state: string;
  latestVersion: number | null;
  lastModified: string | null;
}

export interface VpcEgressSettings {
  subnetIds: string[];
  securityGroupIds: string[];
  networkProtocol: NetworkProtocol | null;
  /** Null when the connector serves both MicroVMs and Web Functions. */
  computeResourceType: ComputeResourceType | null;
}

export interface NetworkConnectorVersion {
  version: number;
  state: string | null;
  stateReason: string | null;
  lastModified: string | null;
}

export interface NetworkConnectorDetail extends NetworkConnectorSummary, VpcEgressSettings {
  /** The VPC of the subnets, for the edit form; null when the subnets are gone. */
  vpcId: string | null;
  operatorRoleArn: string | null;
  stateReason: string | null;
  versions: NetworkConnectorVersion[];
}

export interface CreateNetworkConnectorInput extends VpcEgressSettings {
  name: string;
  operatorRole: RoleChoice;
}

function toSummary(connector: AwsConnectorSummary): NetworkConnectorSummary {
  return {
    name: connector.Name ?? '',
    arn: connector.Arn ?? '',
    id: connector.Id ?? '',
    type: connector.Type ?? 'VPC_EGRESS',
    state: connector.State ?? 'PENDING',
    latestVersion: connector.LatestVersion ?? null,
    lastModified: connector.LastModified?.toISOString() ?? null,
  };
}

function toSettings(configuration: NetworkConnectorConfiguration | undefined): VpcEgressSettings {
  const egress = configuration?.VpcEgressConfiguration;
  const [resourceType] = egress?.AssociatedComputeResourceTypes ?? [];
  return {
    subnetIds: egress?.SubnetIds ?? [],
    securityGroupIds: egress?.SecurityGroupIds ?? [],
    networkProtocol: egress?.NetworkProtocol ?? null,
    computeResourceType: resourceType ?? null,
  };
}

function toVersion(version: NetworkConnectorVersionSummary): NetworkConnectorVersion {
  return {
    version: version.Version ?? 0,
    state: version.State ?? null,
    stateReason: version.StateReason ?? null,
    lastModified: version.LastModified?.toISOString() ?? null,
  };
}

/** The emulator takes at most one associated resource type; none means both. */
function toConfiguration(settings: VpcEgressSettings): NetworkConnectorConfiguration {
  return {
    VpcEgressConfiguration: {
      SubnetIds: settings.subnetIds,
      SecurityGroupIds: settings.securityGroupIds,
      NetworkProtocol: settings.networkProtocol ?? undefined,
      AssociatedComputeResourceTypes: settings.computeResourceType
        ? [settings.computeResourceType]
        : undefined,
    },
  };
}

/**
 * The connectors, or with serves only those whose latest configuration serves that compute
 * resource type: the list does not say, so each connector is read.
 */
export async function listNetworkConnectors(
  context: LambdaContext,
  serves?: ComputeResourceType,
): Promise<NetworkConnectorSummary[]> {
  const connectors: NetworkConnectorSummary[] = [];
  let marker: string | undefined;
  do {
    const page = await context
      .lambdaCore()
      .send(new ListNetworkConnectorsCommand({ Marker: marker }));
    connectors.push(...(page.NetworkConnectors ?? []).map(toSummary));
    marker = page.NextMarker;
  } while (marker);
  if (!serves) return connectors;
  const served = await Promise.all(
    connectors.map(async (connector) => {
      const { Configuration: configuration } = await context
        .lambdaCore()
        .send(new GetNetworkConnectorCommand({ Identifier: connector.arn }));
      const { computeResourceType } = toSettings(configuration);
      return computeResourceType === null || computeResourceType === serves;
    }),
  );
  return connectors.filter((_connector, index) => served[index]);
}

async function listVersions(
  context: LambdaContext,
  identifier: string,
): Promise<NetworkConnectorVersion[]> {
  const versions: NetworkConnectorVersion[] = [];
  let marker: string | undefined;
  do {
    const page = await context
      .lambdaCore()
      .send(new ListNetworkConnectorVersionsCommand({ Identifier: identifier, Marker: marker }));
    versions.push(...(page.NetworkConnectorVersions ?? []).map(toVersion));
    marker = page.NextMarker;
  } while (marker);
  return versions.sort((left, right) => right.version - left.version);
}

function toDetail(
  connector: GetNetworkConnectorResponse,
  versions: NetworkConnectorVersion[],
  vpcId: string | null,
): NetworkConnectorDetail {
  return {
    vpcId,
    name: connector.Name ?? '',
    arn: connector.Arn ?? '',
    id: connector.Id ?? '',
    type: 'VPC_EGRESS',
    state: connector.State ?? 'PENDING',
    stateReason: connector.StateReason ?? null,
    latestVersion: connector.LatestVersion ?? connector.Version ?? null,
    lastModified: connector.LastModified?.toISOString() ?? null,
    operatorRoleArn: connector.OperatorRole ?? null,
    ...toSettings(connector.Configuration),
    versions,
  };
}

async function findVpcId(
  context: LambdaContext,
  subnetId: string | undefined,
): Promise<string | null> {
  if (!subnetId) return null;
  try {
    const { Subnets: subnets = [] } = await context
      .ec2()
      .send(new DescribeSubnetsCommand({ SubnetIds: [subnetId] }));
    return subnets[0]?.VpcId ?? null;
  } catch {
    // A deleted subnet leaves the connector readable; the form then asks for a VPC again
    return null;
  }
}

/** A connector by name or ARN, with its versions, newest first. */
export async function getNetworkConnector(
  context: LambdaContext,
  identifier: string,
): Promise<NetworkConnectorDetail> {
  const connector = await context
    .lambdaCore()
    .send(new GetNetworkConnectorCommand({ Identifier: identifier }));
  const settings = toSettings(connector.Configuration);
  const [versions, vpcId] = await Promise.all([
    listVersions(context, identifier),
    findVpcId(context, settings.subnetIds[0]),
  ]);
  return toDetail(connector, versions, vpcId);
}

export async function createNetworkConnector(
  context: LambdaContext,
  input: CreateNetworkConnectorInput,
): Promise<NetworkConnectorSummary> {
  const newRole = { resourceName: input.name, managedPolicyArn: OPERATOR_POLICY_ARN };
  return withRole(context, input.operatorRole, newRole, async (roleArn) => {
    const connector = await context.lambdaCore().send(
      new CreateNetworkConnectorCommand({
        Name: input.name,
        Configuration: toConfiguration(input),
        OperatorRole: roleArn,
      }),
    );
    return {
      name: connector.Name ?? input.name,
      arn: connector.Arn ?? '',
      id: connector.Id ?? '',
      type: 'VPC_EGRESS',
      state: connector.State ?? 'PENDING',
      latestVersion: connector.Version ?? null,
      lastModified: null,
    };
  });
}

/** What is left out stays as it is. */
export interface UpdateNetworkConnectorInput extends Partial<VpcEgressSettings> {
  /** The settings that the page was opened with. */
  loaded?: unknown;
}

/**
 * Every update makes a new version of the connector, whose settings Lambda takes as a whole: the
 * changes go on top of the latest ones, which must still be those that the page showed.
 */
export async function updateNetworkConnector(
  context: LambdaContext,
  identifier: string,
  { loaded, ...changes }: UpdateNetworkConnectorInput,
): Promise<void> {
  const { Configuration: current } = await context
    .lambdaCore()
    .send(new GetNetworkConnectorCommand({ Identifier: identifier }));
  const settings = toSettings(current);
  assertLoadedState(`The settings of ${identifier}`, loaded, settings);
  const { VpcEgressConfiguration: egress } = toConfiguration({ ...settings, ...changes });
  await context.lambdaCore().send(
    new UpdateNetworkConnectorCommand({
      Identifier: identifier,
      Configuration: {
        VpcEgressConfiguration: { ...current?.VpcEgressConfiguration, ...egress },
      },
    }),
  );
}

export async function deleteNetworkConnector(
  context: LambdaContext,
  identifier: string,
): Promise<void> {
  await context.lambdaCore().send(new DeleteNetworkConnectorCommand({ Identifier: identifier }));
}
