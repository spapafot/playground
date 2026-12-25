import {
  type CredentialProviderConfiguration,
  GetGatewayTargetCommand,
  type GetGatewayTargetCommandOutput,
  type TargetConfiguration,
  type ToolDefinition,
  UpdateGatewayTargetCommand,
  type UpdateGatewayTargetRequest,
} from '@aws-sdk/client-bedrock-agentcore-control';
import { assertLoadedState } from '../../shared/loaded-state.js';
import type { AgentCoreContext } from '../agentcore-context.js';
import { withoutKeys } from '../shared/without-keys.js';
import {
  getGatewayTarget,
  type OutboundAuthInput,
  toCredentialProviderConfigurations,
  type TargetDto,
  toTargetDto,
} from './gateways-service.js';

export type TargetConfigurationChanges =
  | { type: 'LAMBDA'; lambdaArn?: string; toolSchema?: ToolDefinition[] }
  | { type: 'OPEN_API_SCHEMA'; schema: string }
  | { type: 'MCP_SERVER'; endpoint: string };

/** Only what the user changed; the target keeps everything else. */
export interface UpdateGatewayTargetInput {
  name?: string;
  /** Empty removes the description. */
  description?: string;
  configuration?: TargetConfigurationChanges;
  outboundAuth?: OutboundAuthInput;
  /** What the page was opened with, for the settings that are saved as a whole. */
  loaded?: {
    toolSchema?: unknown[] | null;
    openApiSchema?: string | null;
    outboundAuth?: Record<string, unknown>[];
  };
}

/** What GetGatewayTarget answers and UpdateGatewayTarget does not take. */
const READ_ONLY_TARGET_KEYS = [
  '$metadata',
  'gatewayArn',
  'targetId',
  'createdAt',
  'updatedAt',
  'status',
  'statusReasons',
  'lastSynchronizedAt',
  'privateEndpointManagedResources',
  'authorizationData',
  'protocolType',
] as const;

/** The stored configuration with the changes: an MCP server has more settings than its endpoint. */
function withConfigurationChanges(
  current: TargetConfiguration | undefined,
  changes: TargetConfigurationChanges,
): TargetConfiguration {
  switch (changes.type) {
    case 'LAMBDA': {
      const { lambdaArn, toolSchema } = changes;
      const stored = current?.mcp?.lambda;
      return {
        mcp: {
          lambda: {
            lambdaArn: lambdaArn ?? stored?.lambdaArn,
            toolSchema: toolSchema ? { inlinePayload: toolSchema } : stored?.toolSchema,
          },
        },
      };
    }
    case 'OPEN_API_SCHEMA':
      return { mcp: { openApiSchema: { inlinePayload: changes.schema } } };
    case 'MCP_SERVER':
      return { mcp: { mcpServer: { ...current?.mcp?.mcpServer, endpoint: changes.endpoint } } };
  }
}

/** Keeps the settings of a stored OAuth client that Playground does not have, such as its grant. */
function withAuthChanges(
  current: CredentialProviderConfiguration[] | undefined,
  auth: OutboundAuthInput,
): CredentialProviderConfiguration[] {
  // An update has to name a provider; this is the one that a target without any gets on create
  if (auth.type === 'NONE') return [{ credentialProviderType: 'GATEWAY_IAM_ROLE' }];
  const configurations = toCredentialProviderConfigurations(auth) ?? [];
  const stored = current?.[0]?.credentialProvider?.oauthCredentialProvider;
  if (auth.type !== 'OAUTH' || !stored) return configurations;
  return [
    {
      credentialProviderType: 'OAUTH',
      credentialProvider: {
        oauthCredentialProvider: {
          ...stored,
          providerArn: auth.providerArn,
          scopes: auth.scopes,
        },
      },
    },
  ];
}

/** UpdateGatewayTarget clears what it is not sent, so the rest goes along unchanged. */
function toUpdateRequest(
  gatewayId: string,
  targetId: string,
  current: GetGatewayTargetCommandOutput,
  input: UpdateGatewayTargetInput,
): UpdateGatewayTargetRequest {
  const request: UpdateGatewayTargetRequest = {
    ...withoutKeys(current, READ_ONLY_TARGET_KEYS),
    gatewayIdentifier: gatewayId,
    targetId,
  };
  if (input.name !== undefined) request.name = input.name;
  if (input.description !== undefined) request.description = input.description || undefined;
  if (input.configuration) {
    request.targetConfiguration = withConfigurationChanges(
      current.targetConfiguration,
      input.configuration,
    );
  }
  if (input.outboundAuth) {
    request.credentialProviderConfigurations = withAuthChanges(
      current.credentialProviderConfigurations,
      input.outboundAuth,
    );
  }
  return request;
}

function assertOpenedTarget(
  { name, configuration, outboundAuth }: TargetDto,
  { configuration: changes, outboundAuth: auth, loaded }: UpdateGatewayTargetInput,
): void {
  if (changes) {
    assertLoadedState(`The type of target ${name}`, changes.type, configuration.type);
  }
  if (changes?.type === 'LAMBDA' && changes.toolSchema) {
    const { toolSchema } = configuration;
    assertLoadedState(`The tool schema of target ${name}`, loaded?.toolSchema, toolSchema);
  }
  if (changes?.type === 'OPEN_API_SCHEMA') {
    const { openApiSchema } = configuration;
    assertLoadedState(`The OpenAPI schema of target ${name}`, loaded?.openApiSchema, openApiSchema);
  }
  if (auth) {
    assertLoadedState(`The outbound auth of target ${name}`, loaded?.outboundAuth, outboundAuth);
  }
}

/** The target answers UPDATING and settles about a second later. */
export async function updateGatewayTarget(
  context: AgentCoreContext,
  gatewayId: string,
  targetId: string,
  input: UpdateGatewayTargetInput,
): Promise<TargetDto> {
  const current = await context
    .control()
    .send(new GetGatewayTargetCommand({ gatewayIdentifier: gatewayId, targetId }));
  assertOpenedTarget(toTargetDto(current), input);
  await context
    .control()
    .send(new UpdateGatewayTargetCommand(toUpdateRequest(gatewayId, targetId, current, input)));
  return getGatewayTarget(context, gatewayId, targetId);
}
