import {
  CreatePolicyCommand,
  DeletePolicyCommand,
  type EnforcementMode,
  GetPolicyCommand,
  ListPoliciesCommand,
  type Policy,
  type PolicyDefinition,
  UpdatePolicyCommand,
} from '@aws-sdk/client-bedrock-agentcore-control';
import { assertLoadedState } from '../../shared/loaded-state.js';
import type { AgentCoreContext } from '../agentcore-context.js';
import { listOf, toIsoString } from '../identity-memory/identity-memory-format.js';

export const ENFORCEMENT_MODES = ['ACTIVE', 'LOG_ONLY'] as const;

export interface PolicyDto {
  id: string;
  arn: string;
  name: string;
  policyEngineId: string;
  description: string | null;
  status: string | null;
  statusReasons: string[];
  /** ACTIVE or LOG_ONLY. */
  enforcementMode: string | null;
  /** Null for a policy that names a generated one instead. */
  statement: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface CreatePolicyInput {
  name: string;
  description?: string;
  enforcementMode: EnforcementMode;
  statement: string;
}

/** Only what the user changed. */
export interface UpdatePolicyInput {
  description?: string;
  enforcementMode?: EnforcementMode;
  statement?: string;
  /** From the policy that the form was opened with. Every save gives it a new date. */
  loaded?: { updatedAt: string | null };
}

function statementOf(definition: PolicyDefinition | undefined): string | null {
  return definition?.cedar?.statement ?? definition?.policy?.statement ?? null;
}

/** In the language that the policy already has: Cedar, or the one of the guardrail policies. */
function toDefinition(statement: string, stored?: PolicyDefinition): PolicyDefinition {
  return stored?.policy ? { policy: { statement } } : { cedar: { statement } };
}

function toPolicyDto(policy: Policy): PolicyDto {
  return {
    id: policy.policyId ?? '',
    arn: policy.policyArn ?? '',
    name: policy.name ?? '',
    policyEngineId: policy.policyEngineId ?? '',
    description: policy.description ?? null,
    status: policy.status ?? null,
    statusReasons: policy.statusReasons ?? [],
    enforcementMode: policy.enforcementMode ?? null,
    statement: statementOf(policy.definition),
    createdAt: toIsoString(policy.createdAt),
    updatedAt: toIsoString(policy.updatedAt),
  };
}

export async function listPolicies(
  context: AgentCoreContext,
  policyEngineId: string,
): Promise<PolicyDto[]> {
  const policies: PolicyDto[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context
      .control()
      .send(new ListPoliciesCommand({ policyEngineId, nextToken }));
    policies.push(...listOf(response.policies).map(toPolicyDto));
    nextToken = response.nextToken;
  } while (nextToken);
  return policies;
}

export async function getPolicy(
  context: AgentCoreContext,
  policyEngineId: string,
  policyId: string,
): Promise<PolicyDto> {
  return toPolicyDto(
    await context.control().send(new GetPolicyCommand({ policyEngineId, policyId })),
  );
}

export async function createPolicy(
  context: AgentCoreContext,
  policyEngineId: string,
  { statement, ...settings }: CreatePolicyInput,
): Promise<PolicyDto> {
  const policy = await context
    .control()
    .send(
      new CreatePolicyCommand({ policyEngineId, ...settings, definition: toDefinition(statement) }),
    );
  return toPolicyDto(policy);
}

/** UpdatePolicy keeps what it is not sent. */
export async function updatePolicy(
  context: AgentCoreContext,
  policyEngineId: string,
  policyId: string,
  { description, enforcementMode, statement, loaded }: UpdatePolicyInput,
): Promise<PolicyDto> {
  const current = await context.control().send(new GetPolicyCommand({ policyEngineId, policyId }));
  assertLoadedState(`Policy ${current.name}`, loaded, {
    updatedAt: toIsoString(current.updatedAt),
  });
  const policy = await context.control().send(
    new UpdatePolicyCommand({
      policyEngineId,
      policyId,
      enforcementMode,
      description: description === undefined ? undefined : { optionalValue: description },
      definition: statement === undefined ? undefined : toDefinition(statement, current.definition),
    }),
  );
  return toPolicyDto(policy);
}

export async function deletePolicy(
  context: AgentCoreContext,
  policyEngineId: string,
  policyId: string,
): Promise<void> {
  await context.control().send(new DeletePolicyCommand({ policyEngineId, policyId }));
}
