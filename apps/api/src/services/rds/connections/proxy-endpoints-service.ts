import {
  CreateDBProxyEndpointCommand,
  type DBProxyEndpoint,
  type DBProxyEndpointTargetRole,
  DeleteDBProxyEndpointCommand,
  DescribeDBProxyEndpointsCommand,
  ModifyDBProxyEndpointCommand,
  paginateDescribeDBProxyEndpoints,
} from '@aws-sdk/client-rds';
import type { RdsContext } from '../rds-context.js';
import { type EndpointDto, parseHostPort } from '../shared/endpoint.js';
import { toIsoString } from '../shared/rds-dtos.js';
import { editIdList } from '../shared/shared-service.js';

export const PROXY_ENDPOINT_ROLES = ['READ_WRITE', 'READ_ONLY'] as const;
const MAX_RECORDS = 100;

export interface ProxyEndpointDto {
  name: string;
  arn: string;
  proxyName: string;
  status: string;
  /** READ_WRITE or READ_ONLY. */
  targetRole: string | null;
  /** The one that RDS made with the proxy. It can be neither changed nor deleted. */
  isDefault: boolean;
  endpoint: EndpointDto | null;
  vpcId: string | null;
  subnetIds: string[];
  securityGroupIds: string[];
  createdAt: string | null;
}

export function toProxyEndpointDto(
  endpoint: DBProxyEndpoint,
  emulatorHost: string,
): ProxyEndpointDto {
  return {
    name: endpoint.DBProxyEndpointName ?? '',
    arn: endpoint.DBProxyEndpointArn ?? '',
    proxyName: endpoint.DBProxyName ?? '',
    status: endpoint.Status ?? 'unknown',
    targetRole: endpoint.TargetRole ?? null,
    isDefault: endpoint.IsDefault ?? false,
    endpoint: parseHostPort(endpoint.Endpoint, emulatorHost),
    vpcId: endpoint.VpcId ?? null,
    subnetIds: endpoint.VpcSubnetIds ?? [],
    securityGroupIds: endpoint.VpcSecurityGroupIds ?? [],
    createdAt: toIsoString(endpoint.CreatedDate),
  };
}

export async function listProxyEndpoints(
  context: RdsContext,
  proxyName: string,
): Promise<ProxyEndpointDto[]> {
  const endpoints: ProxyEndpointDto[] = [];
  const pages = paginateDescribeDBProxyEndpoints(
    { client: context.rds() },
    { DBProxyName: proxyName, MaxRecords: MAX_RECORDS },
  );
  for await (const page of pages) {
    endpoints.push(
      ...(page.DBProxyEndpoints ?? []).map((endpoint) =>
        toProxyEndpointDto(endpoint, context.emulatorHost),
      ),
    );
  }
  return endpoints;
}

/** Throws DBProxyEndpointNotFoundFault (404) for an endpoint that this proxy does not have. */
export async function getProxyEndpoint(
  context: RdsContext,
  proxyName: string,
  endpointName: string,
): Promise<ProxyEndpointDto> {
  const { DBProxyEndpoints } = await context.rds().send(
    new DescribeDBProxyEndpointsCommand({
      DBProxyName: proxyName,
      DBProxyEndpointName: endpointName,
    }),
  );
  const endpoint = DBProxyEndpoints?.[0];
  if (!endpoint) throw proxyEndpointNotFound(endpointName);
  return toProxyEndpointDto(endpoint, context.emulatorHost);
}

export interface CreateProxyEndpointInput {
  name: string;
  targetRole: (typeof PROXY_ENDPOINT_ROLES)[number];
  /** They also choose the VPC, which can be another one than the proxy's. */
  subnetIds: string[];
  /** RDS uses the default security group of the VPC when it gets none. */
  securityGroupIds: string[];
}

export async function createProxyEndpoint(
  context: RdsContext,
  proxyName: string,
  input: CreateProxyEndpointInput,
): Promise<ProxyEndpointDto> {
  const { DBProxyEndpoint } = await context.rds().send(
    new CreateDBProxyEndpointCommand({
      DBProxyName: proxyName,
      DBProxyEndpointName: input.name,
      TargetRole: input.targetRole satisfies DBProxyEndpointTargetRole,
      VpcSubnetIds: input.subnetIds,
      VpcSecurityGroupIds: input.securityGroupIds.length > 0 ? input.securityGroupIds : undefined,
    }),
  );
  return toProxyEndpointDto(
    DBProxyEndpoint ?? { DBProxyEndpointName: input.name, DBProxyName: proxyName },
    context.emulatorHost,
  );
}

export interface ModifyProxyEndpointInput {
  newName?: string;
  securityGroupIds?: string[];
  /** The groups that the form was opened with: RDS replaces them as a whole. */
  loaded?: { securityGroupIds: string[] };
}

/** Adds and removes only the security groups that the user added and removed. */
export async function modifyProxyEndpoint(
  context: RdsContext,
  proxyName: string,
  endpointName: string,
  { newName, securityGroupIds, loaded }: ModifyProxyEndpointInput,
): Promise<ProxyEndpointDto> {
  const current = await getProxyEndpoint(context, proxyName, endpointName);
  const { DBProxyEndpoint } = await context.rds().send(
    new ModifyDBProxyEndpointCommand({
      DBProxyEndpointName: endpointName,
      NewDBProxyEndpointName: newName,
      VpcSecurityGroupIds:
        securityGroupIds &&
        editIdList(current.securityGroupIds, loaded?.securityGroupIds, securityGroupIds),
    }),
  );
  return DBProxyEndpoint ? toProxyEndpointDto(DBProxyEndpoint, context.emulatorHost) : current;
}

export async function deleteProxyEndpoint(
  context: RdsContext,
  endpointName: string,
): Promise<void> {
  await context.rds().send(new DeleteDBProxyEndpointCommand({ DBProxyEndpointName: endpointName }));
}

function proxyEndpointNotFound(name: string): Error {
  return Object.assign(new Error(`DBProxyEndpoint '${name}' not found.`), {
    name: 'DBProxyEndpointNotFoundFault',
    $metadata: { httpStatusCode: 404 },
  });
}
