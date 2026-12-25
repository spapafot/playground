import {
  type AuthorizerConfiguration,
  CreateGatewayCommand,
  CreateGatewayTargetCommand,
  type CredentialProviderConfiguration,
  DeleteGatewayCommand,
  DeleteGatewayTargetCommand,
  type GatewaySummary,
  GetGatewayCommand,
  type GetGatewayCommandOutput,
  type GetGatewayResponse,
  GetGatewayTargetCommand,
  type GetGatewayTargetResponse,
  ListGatewaysCommand,
  ListGatewayTargetsCommand,
  SynchronizeGatewayTargetsCommand,
  type TargetConfiguration,
  type TargetSummary,
  type ToolDefinition,
  UpdateGatewayCommand,
  type UpdateGatewayRequest,
} from '@aws-sdk/client-bedrock-agentcore-control';
import { assertLoadedState } from '../../shared/loaded-state.js';
import type { AgentCoreContext } from '../agentcore-context.js';
import {
  type JwtAuthorizerDto,
  type JwtAuthorizerInput,
  toJwtAuthorizerConfiguration,
  toJwtAuthorizerDto,
} from '../shared/jwt-authorizer.js';
import { withoutKeys } from '../shared/without-keys.js';
import { toIsoString } from './tools-format.js';

/** The only protocol the API offers. */
const GATEWAY_PROTOCOL = 'MCP';

export type GatewayAuthorizerInput =
  { type: 'AWS_IAM' } | ({ type: 'CUSTOM_JWT' } & JwtAuthorizerInput);

export interface CreateGatewayInput {
  name: string;
  description?: string;
  roleArn: string;
  authorizer: GatewayAuthorizerInput;
}

/** Only what the user changed; the gateway keeps everything else. */
export interface UpdateGatewayInput {
  /** Empty removes the description. */
  description?: string;
  roleArn?: string;
  authorizer?: GatewayAuthorizerInput;
  /** The authorization that the page was opened with; it is saved as a whole. */
  loaded?: { authorizerType: string | null; jwt: Record<string, unknown> | null };
}

export type TargetConfigurationInput =
  | { type: 'LAMBDA'; lambdaArn: string; toolSchema: ToolDefinition[] }
  | { type: 'OPEN_API_SCHEMA'; schema: string }
  | { type: 'MCP_SERVER'; endpoint: string };

/** NONE sends no credential configuration (the emulator then stores GATEWAY_IAM_ROLE). */
export type OutboundAuthInput =
  | { type: 'GATEWAY_IAM_ROLE' }
  | { type: 'NONE' }
  | { type: 'OAUTH'; providerArn: string; scopes: string[] }
  | {
      type: 'API_KEY';
      providerArn: string;
      location: 'HEADER' | 'QUERY_PARAMETER';
      parameterName?: string;
      prefix?: string;
    };

export interface CreateGatewayTargetInput {
  name: string;
  description?: string;
  configuration: TargetConfigurationInput;
  outboundAuth: OutboundAuthInput;
}

export interface GatewaySummaryDto {
  id: string;
  name: string;
  description: string | null;
  status: string | null;
  authorizerType: string | null;
  protocolType: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface GatewayDto extends GatewaySummaryDto {
  arn: string;
  url: string | null;
  statusReasons: string[];
  roleArn: string | null;
  /** Set for CUSTOM_JWT gateways. */
  jwt: JwtAuthorizerDto | null;
}

export interface TargetSummaryDto {
  id: string;
  name: string;
  description: string | null;
  status: string | null;
  /** LAMBDA, OPEN_API_SCHEMA, MCP_SERVER or another TargetType. */
  targetType: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  lastSynchronizedAt: string | null;
}

export interface TargetConfigurationDto {
  type: string;
  lambdaArn: string | null;
  /** The inline tool definitions of a Lambda target. */
  toolSchema: ToolDefinition[] | null;
  /** The inline OpenAPI document of an OpenAPI target. */
  openApiSchema: string | null;
  endpoint: string | null;
}

export interface OutboundAuthDto {
  type: string;
  providerArn: string | null;
  scopes: string[];
  grantType: string | null;
  location: string | null;
  parameterName: string | null;
  prefix: string | null;
}

export interface TargetDto extends TargetSummaryDto {
  gatewayArn: string;
  statusReasons: string[];
  configuration: TargetConfigurationDto;
  outboundAuth: OutboundAuthDto[];
}

export function toGatewaySummaryDto(
  gateway: GatewaySummary | GetGatewayResponse,
): GatewaySummaryDto {
  return {
    id: gateway.gatewayId ?? '',
    name: gateway.name ?? gateway.gatewayId ?? '',
    description: gateway.description ?? null,
    status: gateway.status ?? null,
    authorizerType: gateway.authorizerType ?? null,
    protocolType: gateway.protocolType ?? null,
    createdAt: toIsoString(gateway.createdAt),
    updatedAt: toIsoString(gateway.updatedAt),
  };
}

export function toGatewayDto(gateway: GetGatewayResponse): GatewayDto {
  return {
    ...toGatewaySummaryDto(gateway),
    arn: gateway.gatewayArn ?? '',
    url: gateway.gatewayUrl ?? null,
    statusReasons: gateway.statusReasons ?? [],
    roleArn: gateway.roleArn ?? null,
    jwt: toJwtAuthorizerDto(gateway.authorizerConfiguration),
  };
}

function toAuthorizerConfiguration(
  authorizer: GatewayAuthorizerInput,
  stored?: AuthorizerConfiguration,
): AuthorizerConfiguration | undefined {
  return authorizer.type === 'CUSTOM_JWT'
    ? toJwtAuthorizerConfiguration(authorizer, stored)
    : undefined;
}

/** What GetGateway answers and UpdateGateway does not take. */
const READ_ONLY_GATEWAY_KEYS = [
  '$metadata',
  'gatewayArn',
  'gatewayId',
  'gatewayUrl',
  'createdAt',
  'updatedAt',
  'status',
  'statusReasons',
  'workloadIdentityDetails',
  'webAclArn',
] as const;

/**
 * UpdateGateway clears what it is not sent, so everything that Playground does not know (a policy
 * engine, interceptors, a KMS key, the protocol configuration) goes along unchanged.
 */
export function toUpdateGatewayRequest(
  id: string,
  current: GetGatewayCommandOutput,
  input: UpdateGatewayInput,
): UpdateGatewayRequest {
  const request: UpdateGatewayRequest = {
    ...withoutKeys(current, READ_ONLY_GATEWAY_KEYS),
    gatewayIdentifier: id,
    roleArn: input.roleArn ?? current.roleArn,
  };
  if (input.description !== undefined) request.description = input.description || undefined;
  if (input.authorizer) {
    request.authorizerType = input.authorizer.type;
    request.authorizerConfiguration = toAuthorizerConfiguration(
      input.authorizer,
      current.authorizerConfiguration,
    );
  }
  return request;
}

export function toTargetSummaryDto(target: TargetSummary): TargetSummaryDto {
  return {
    id: target.targetId ?? '',
    name: target.name ?? target.targetId ?? '',
    description: target.description ?? null,
    status: target.status ?? null,
    targetType: target.targetType ?? null,
    createdAt: toIsoString(target.createdAt),
    updatedAt: toIsoString(target.updatedAt),
    lastSynchronizedAt: toIsoString(target.lastSynchronizedAt),
  };
}

export function toTargetConfigurationDto(
  configuration: TargetConfiguration | undefined,
): TargetConfigurationDto {
  const mcp = configuration?.mcp;
  const empty = { lambdaArn: null, toolSchema: null, openApiSchema: null, endpoint: null };
  if (mcp?.lambda) {
    return {
      ...empty,
      type: 'LAMBDA',
      lambdaArn: mcp.lambda.lambdaArn ?? null,
      toolSchema: mcp.lambda.toolSchema?.inlinePayload ?? null,
    };
  }
  if (mcp?.openApiSchema) {
    return {
      ...empty,
      type: 'OPEN_API_SCHEMA',
      openApiSchema: mcp.openApiSchema.inlinePayload ?? null,
    };
  }
  if (mcp?.mcpServer) {
    return { ...empty, type: 'MCP_SERVER', endpoint: mcp.mcpServer.endpoint ?? null };
  }
  return { ...empty, type: 'OTHER' };
}

export function toOutboundAuthDto(configuration: CredentialProviderConfiguration): OutboundAuthDto {
  const oauth = configuration.credentialProvider?.oauthCredentialProvider;
  const apiKey = configuration.credentialProvider?.apiKeyCredentialProvider;
  return {
    type: configuration.credentialProviderType ?? '',
    providerArn: oauth?.providerArn ?? apiKey?.providerArn ?? null,
    scopes: oauth?.scopes ?? [],
    grantType: oauth?.grantType ?? null,
    location: apiKey?.credentialLocation ?? null,
    parameterName: apiKey?.credentialParameterName ?? null,
    prefix: apiKey?.credentialPrefix ?? null,
  };
}

export function toTargetDto(target: GetGatewayTargetResponse): TargetDto {
  const configuration = toTargetConfigurationDto(target.targetConfiguration);
  return {
    id: target.targetId ?? '',
    name: target.name ?? target.targetId ?? '',
    description: target.description ?? null,
    status: target.status ?? null,
    targetType: configuration.type === 'OTHER' ? null : configuration.type,
    createdAt: toIsoString(target.createdAt),
    updatedAt: toIsoString(target.updatedAt),
    lastSynchronizedAt: toIsoString(target.lastSynchronizedAt),
    gatewayArn: target.gatewayArn ?? '',
    statusReasons: target.statusReasons ?? [],
    configuration,
    outboundAuth: (target.credentialProviderConfigurations ?? []).map(toOutboundAuthDto),
  };
}

function toTargetConfiguration(configuration: TargetConfigurationInput): TargetConfiguration {
  switch (configuration.type) {
    case 'LAMBDA':
      return {
        mcp: {
          lambda: {
            lambdaArn: configuration.lambdaArn,
            toolSchema: { inlinePayload: configuration.toolSchema },
          },
        },
      };
    case 'OPEN_API_SCHEMA':
      return { mcp: { openApiSchema: { inlinePayload: configuration.schema } } };
    case 'MCP_SERVER':
      return { mcp: { mcpServer: { endpoint: configuration.endpoint } } };
  }
}

function toCredentialProviderConfigurations(
  auth: OutboundAuthInput,
): CredentialProviderConfiguration[] | undefined {
  switch (auth.type) {
    case 'NONE':
      return undefined;
    case 'GATEWAY_IAM_ROLE':
      return [{ credentialProviderType: 'GATEWAY_IAM_ROLE' }];
    case 'OAUTH':
      return [
        {
          credentialProviderType: 'OAUTH',
          credentialProvider: {
            oauthCredentialProvider: { providerArn: auth.providerArn, scopes: auth.scopes },
          },
        },
      ];
    case 'API_KEY':
      return [
        {
          credentialProviderType: 'API_KEY',
          credentialProvider: {
            apiKeyCredentialProvider: {
              providerArn: auth.providerArn,
              credentialLocation: auth.location,
              credentialParameterName: auth.parameterName,
              credentialPrefix: auth.prefix,
            },
          },
        },
      ];
  }
}

export async function listGateways(context: AgentCoreContext): Promise<GatewaySummaryDto[]> {
  const gateways: GatewaySummaryDto[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context.control().send(new ListGatewaysCommand({ nextToken }));
    gateways.push(...(response.items ?? []).map(toGatewaySummaryDto));
    nextToken = response.nextToken;
  } while (nextToken);
  return gateways;
}

export async function getGateway(context: AgentCoreContext, id: string): Promise<GatewayDto> {
  const response = await context.control().send(new GetGatewayCommand({ gatewayIdentifier: id }));
  return toGatewayDto(response);
}

/** The gateway answers CREATING and is READY about a second later. */
export async function createGateway(
  context: AgentCoreContext,
  input: CreateGatewayInput,
): Promise<GatewayDto> {
  const response = await context.control().send(
    new CreateGatewayCommand({
      name: input.name,
      description: input.description,
      roleArn: input.roleArn,
      protocolType: GATEWAY_PROTOCOL,
      authorizerType: input.authorizer.type,
      authorizerConfiguration: toAuthorizerConfiguration(input.authorizer),
    }),
  );
  return getGateway(context, response.gatewayId ?? '');
}

export async function updateGateway(
  context: AgentCoreContext,
  id: string,
  input: UpdateGatewayInput,
): Promise<GatewayDto> {
  const current = await context.control().send(new GetGatewayCommand({ gatewayIdentifier: id }));
  if (input.authorizer) {
    const { authorizerType, jwt } = toGatewayDto(current);
    assertLoadedState(`The inbound authorization of gateway ${current.name ?? id}`, input.loaded, {
      authorizerType,
      jwt,
    });
  }
  await context
    .control()
    .send(new UpdateGatewayCommand(toUpdateGatewayRequest(id, current, input)));
  return getGateway(context, id);
}

/** The emulator answers 400 while the gateway still has targets. */
export async function deleteGateway(context: AgentCoreContext, id: string): Promise<void> {
  await context.control().send(new DeleteGatewayCommand({ gatewayIdentifier: id }));
}

export async function listGatewayTargets(
  context: AgentCoreContext,
  gatewayId: string,
): Promise<TargetSummaryDto[]> {
  const targets: TargetSummaryDto[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context
      .control()
      .send(new ListGatewayTargetsCommand({ gatewayIdentifier: gatewayId, nextToken }));
    targets.push(...(response.items ?? []).map(toTargetSummaryDto));
    nextToken = response.nextToken;
  } while (nextToken);
  return targets;
}

export async function getGatewayTarget(
  context: AgentCoreContext,
  gatewayId: string,
  targetId: string,
): Promise<TargetDto> {
  const response = await context
    .control()
    .send(new GetGatewayTargetCommand({ gatewayIdentifier: gatewayId, targetId }));
  return toTargetDto(response);
}

/** A Lambda target needs an existing function; an MCP server that does not answer ends FAILED. */
export async function createGatewayTarget(
  context: AgentCoreContext,
  gatewayId: string,
  input: CreateGatewayTargetInput,
): Promise<TargetDto> {
  const response = await context.control().send(
    new CreateGatewayTargetCommand({
      gatewayIdentifier: gatewayId,
      name: input.name,
      description: input.description,
      targetConfiguration: toTargetConfiguration(input.configuration),
      credentialProviderConfigurations: toCredentialProviderConfigurations(input.outboundAuth),
    }),
  );
  return getGatewayTarget(context, gatewayId, response.targetId ?? '');
}

export async function deleteGatewayTarget(
  context: AgentCoreContext,
  gatewayId: string,
  targetId: string,
): Promise<void> {
  await context
    .control()
    .send(new DeleteGatewayTargetCommand({ gatewayIdentifier: gatewayId, targetId }));
}

/** The emulator takes one target per call (400 for more); the target answers SYNCHRONIZING. */
export async function synchronizeGatewayTarget(
  context: AgentCoreContext,
  gatewayId: string,
  targetId: string,
): Promise<TargetDto> {
  await context.control().send(
    new SynchronizeGatewayTargetsCommand({
      gatewayIdentifier: gatewayId,
      targetIdList: [targetId],
    }),
  );
  return getGatewayTarget(context, gatewayId, targetId);
}
