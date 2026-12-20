import {
  CreateGatewayTargetCommand,
  DeleteGatewayTargetCommand,
  type GatewayTarget,
  GetGatewayTargetCommand,
  ListGatewaysCommand,
  ListGatewayTargetsCommand,
  type RestApiMethod,
} from '@aws-sdk/client-bedrock-agentcore-control';
import type { ApigatewayContext } from '../apigateway-context.js';

/** The target type AgentCore reports for targets backed by a REST API stage. */
const API_GATEWAY_TARGET_TYPE = 'API_GATEWAY';

export interface ToolFilter {
  path: string;
  methods: RestApiMethod[];
}

export interface AgentCoreTarget {
  gatewayId: string;
  gatewayName: string;
  targetId: string;
  name: string;
  description: string | null;
  status: string;
  statusReasons: string[];
  restApiId: string;
  stage: string;
  toolFilters: ToolFilter[];
}

export interface AgentCoreGateway {
  id: string;
  name: string;
  status: string;
}

export interface CreateAgentCoreTargetInput {
  gatewayId: string;
  name: string;
  description?: string;
  restApiId: string;
  stage: string;
  toolFilters: ToolFilter[];
}

function toAgentCoreTarget(
  target: Partial<GatewayTarget>,
  gateway: AgentCoreGateway,
): AgentCoreTarget | null {
  const configuration = target.targetConfiguration?.mcp?.apiGateway;
  if (!configuration) return null;
  return {
    gatewayId: gateway.id,
    gatewayName: gateway.name,
    targetId: target.targetId ?? '',
    name: target.name ?? '',
    description: target.description || null,
    status: target.status ?? '',
    statusReasons: target.statusReasons ?? [],
    restApiId: configuration.restApiId ?? '',
    stage: configuration.stage ?? '',
    toolFilters: (configuration.apiGatewayToolConfiguration?.toolFilters ?? []).map((filter) => ({
      path: filter.filterPath ?? '',
      methods: filter.methods ?? [],
    })),
  };
}

/** AgentCore gateway targets whose tools are the methods of a REST API stage. */
export function createAgentCoreTargetsService(context: ApigatewayContext) {
  const client = context.agentCore;

  async function listGateways(): Promise<AgentCoreGateway[]> {
    const gateways: AgentCoreGateway[] = [];
    let nextToken: string | undefined;
    do {
      const page = await client().send(new ListGatewaysCommand({ nextToken }));
      for (const item of page.items ?? []) {
        gateways.push({
          id: item.gatewayId ?? '',
          name: item.name ?? '',
          status: item.status ?? '',
        });
      }
      nextToken = page.nextToken;
    } while (nextToken);
    return gateways.sort((left, right) => left.name.localeCompare(right.name));
  }

  async function listGatewayTargets(gateway: AgentCoreGateway): Promise<AgentCoreTarget[]> {
    const targetIds: string[] = [];
    let nextToken: string | undefined;
    do {
      const page = await client().send(
        new ListGatewayTargetsCommand({ gatewayIdentifier: gateway.id, nextToken }),
      );
      for (const item of page.items ?? []) {
        if (item.targetType === API_GATEWAY_TARGET_TYPE && item.targetId) {
          targetIds.push(item.targetId);
        }
      }
      nextToken = page.nextToken;
    } while (nextToken);
    // The list leaves out the configuration, so each target is read on its own
    const targets = await Promise.all(
      targetIds.map(async (targetId) =>
        toAgentCoreTarget(
          await client().send(
            new GetGatewayTargetCommand({ gatewayIdentifier: gateway.id, targetId }),
          ),
          gateway,
        ),
      ),
    );
    return targets.filter((target): target is AgentCoreTarget => target !== null);
  }

  async function listTargets(): Promise<AgentCoreTarget[]> {
    const gateways = await listGateways();
    const targets = (await Promise.all(gateways.map(listGatewayTargets))).flat();
    return targets.sort(
      (left, right) =>
        left.gatewayName.localeCompare(right.gatewayName) || left.name.localeCompare(right.name),
    );
  }

  async function createTarget(input: CreateAgentCoreTargetInput): Promise<AgentCoreTarget> {
    const gateway = (await listGateways()).find((item) => item.id === input.gatewayId) ?? {
      id: input.gatewayId,
      name: input.gatewayId,
      status: '',
    };
    const created = await client().send(
      new CreateGatewayTargetCommand({
        gatewayIdentifier: input.gatewayId,
        name: input.name,
        description: input.description || undefined,
        targetConfiguration: {
          mcp: {
            apiGateway: {
              restApiId: input.restApiId,
              stage: input.stage,
              apiGatewayToolConfiguration: {
                toolFilters: input.toolFilters.map((filter) => ({
                  filterPath: filter.path,
                  methods: filter.methods,
                })),
              },
            },
          },
        },
        // The gateway calls the stage with its own role, the only provider API Gateway targets take
        credentialProviderConfigurations: [{ credentialProviderType: 'GATEWAY_IAM_ROLE' }],
      }),
    );
    const target = toAgentCoreTarget(created, gateway);
    if (!target) throw new Error('The gateway did not return the API Gateway target it created');
    return target;
  }

  async function deleteTarget(gatewayId: string, targetId: string): Promise<void> {
    await client().send(new DeleteGatewayTargetCommand({ gatewayIdentifier: gatewayId, targetId }));
  }

  return { listGateways, listTargets, createTarget, deleteTarget };
}

export type AgentCoreTargetsService = ReturnType<typeof createAgentCoreTargetsService>;
