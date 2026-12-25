import {
  CreatePolicyEngineCommand,
  DeletePolicyEngineCommand,
  GetPolicyEngineCommand,
  ListPolicyEnginesCommand,
  type PolicyEngine,
  UpdatePolicyEngineCommand,
} from '@aws-sdk/client-bedrock-agentcore-control';
import { assertLoadedState } from '../../shared/loaded-state.js';
import type { AgentCoreContext } from '../agentcore-context.js';
import { listOf, toIsoString } from '../identity-memory/identity-memory-format.js';
import { type TagMap, tagsOrNone } from '../shared/tags-service.js';
import { getGateway, listGateways } from '../tools/gateways-service.js';

export interface PolicyEngineDto {
  id: string;
  arn: string;
  name: string;
  description: string | null;
  status: string | null;
  statusReasons: string[];
  encryptionKeyArn: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

/** A gateway that names the policy engine. */
export interface AssociatedGatewayDto {
  id: string;
  name: string;
  status: string | null;
  /** ENFORCE or LOG_ONLY. */
  mode: string | null;
}

export interface CreatePolicyEngineInput {
  name: string;
  description?: string;
  tags?: TagMap;
}

export interface UpdatePolicyEngineInput {
  description: string;
  /** From the policy engine that the form was opened with. */
  loaded?: { description: string | null };
}

function toPolicyEngineDto(engine: PolicyEngine): PolicyEngineDto {
  return {
    id: engine.policyEngineId ?? '',
    arn: engine.policyEngineArn ?? '',
    name: engine.name ?? '',
    description: engine.description ?? null,
    status: engine.status ?? null,
    statusReasons: engine.statusReasons ?? [],
    encryptionKeyArn: engine.encryptionKeyArn ?? null,
    createdAt: toIsoString(engine.createdAt),
    updatedAt: toIsoString(engine.updatedAt),
  };
}

export async function listPolicyEngines(context: AgentCoreContext): Promise<PolicyEngineDto[]> {
  const engines: PolicyEngineDto[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context.control().send(new ListPolicyEnginesCommand({ nextToken }));
    engines.push(...listOf(response.policyEngines).map(toPolicyEngineDto));
    nextToken = response.nextToken;
  } while (nextToken);
  return engines;
}

export async function getPolicyEngine(
  context: AgentCoreContext,
  id: string,
): Promise<PolicyEngineDto> {
  return toPolicyEngineDto(
    await context.control().send(new GetPolicyEngineCommand({ policyEngineId: id })),
  );
}

export async function createPolicyEngine(
  context: AgentCoreContext,
  input: CreatePolicyEngineInput,
): Promise<PolicyEngineDto> {
  const engine = await context.control().send(
    new CreatePolicyEngineCommand({
      name: input.name,
      description: input.description,
      tags: tagsOrNone(input.tags),
    }),
  );
  return toPolicyEngineDto(engine);
}

/** UpdatePolicyEngine keeps what it is not sent, such as the guardrail providers. */
export async function updatePolicyEngine(
  context: AgentCoreContext,
  id: string,
  { description, loaded }: UpdatePolicyEngineInput,
): Promise<PolicyEngineDto> {
  const current = await getPolicyEngine(context, id);
  assertLoadedState(`Policy engine ${current.name}`, loaded, { description: current.description });
  const engine = await context.control().send(
    new UpdatePolicyEngineCommand({
      policyEngineId: id,
      description: { optionalValue: description },
    }),
  );
  return toPolicyEngineDto(engine);
}

/** The service answers 409 while the engine still has policies. */
export async function deletePolicyEngine(context: AgentCoreContext, id: string): Promise<void> {
  await context.control().send(new DeletePolicyEngineCommand({ policyEngineId: id }));
}

/** Only the details of a gateway tell its policy engine, so each gateway is read. */
export async function listAssociatedGateways(
  context: AgentCoreContext,
  engineId: string,
): Promise<AssociatedGatewayDto[]> {
  const [engine, summaries] = await Promise.all([
    getPolicyEngine(context, engineId),
    listGateways(context),
  ]);
  const gateways = await Promise.all(summaries.map(({ id }) => getGateway(context, id)));
  return gateways
    .filter(({ policyEngine }) => policyEngine?.arn === engine.arn)
    .map(({ id, name, status, policyEngine }) => ({
      id,
      name,
      status,
      mode: policyEngine?.mode ?? null,
    }));
}
