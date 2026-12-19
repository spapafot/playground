import {
  GetContextKeysForCustomPolicyCommand,
  GetContextKeysForPrincipalPolicyCommand,
  SimulateCustomPolicyCommand,
  SimulatePrincipalPolicyCommand,
  type ContextEntry,
  type ContextKeyTypeEnum,
  type EvaluationResult,
  type Statement,
} from '@aws-sdk/client-iam';
import type { IamContext } from '../iam-context.js';

type IamClients = Pick<IamContext, 'iam'>;

export const CONTEXT_KEY_TYPES = [
  'string',
  'stringList',
  'numeric',
  'numericList',
  'boolean',
  'booleanList',
  'date',
  'dateList',
  'ip',
  'ipList',
  'binary',
  'binaryList',
] as const satisfies readonly ContextKeyTypeEnum[];

/** The policies of a user, user group or role, or policy documents attached to nothing. */
export type SimulationSource =
  | { type: 'principal'; arn: string }
  | { type: 'custom'; policies: string[]; permissionsBoundary?: string };

export interface SimulationInput {
  source: SimulationSource;
  actions: string[];
  resources: string[];
  contextEntries: { key: string; type: (typeof CONTEXT_KEY_TYPES)[number]; values: string[] }[];
}

export interface SimulationResult {
  action: string;
  resource: string;
  /** allowed, explicitDeny or implicitDeny. */
  decision: string;
  /** Policy names; an inline policy reads `<user|group|role>_<entity name>_<policy name>`. */
  matchedPolicies: string[];
  missingContextValues: string[];
  /** Null when no permissions boundary took part. */
  allowedByPermissionsBoundary: boolean | null;
}

/** Several statements of one policy can match; the policy is listed once. */
function toMatchedPolicies(statements: Statement[] | undefined): string[] {
  return [...new Set((statements ?? []).map((statement) => statement.SourcePolicyId ?? ''))];
}

/**
 * One row per action and resource. With several resources the action's own decision and
 * resource name are summaries, so the rows come from the resource-specific results.
 */
function toSimulationResults(result: EvaluationResult): SimulationResult[] {
  const action = result.EvalActionName ?? '';
  const allowedByPermissionsBoundary =
    result.PermissionsBoundaryDecisionDetail?.AllowedByPermissionsBoundary ?? null;
  const resourceResults = result.ResourceSpecificResults ?? [];
  if (resourceResults.length > 1) {
    return resourceResults.map((resourceResult) => ({
      action,
      resource: resourceResult.EvalResourceName ?? '',
      decision: resourceResult.EvalResourceDecision ?? '',
      matchedPolicies: toMatchedPolicies(resourceResult.MatchedStatements),
      missingContextValues: resourceResult.MissingContextValues ?? [],
      allowedByPermissionsBoundary:
        resourceResult.PermissionsBoundaryDecisionDetail?.AllowedByPermissionsBoundary ??
        allowedByPermissionsBoundary,
    }));
  }
  return [
    {
      action,
      resource: result.EvalResourceName ?? '*',
      decision: result.EvalDecision ?? '',
      matchedPolicies: toMatchedPolicies(result.MatchedStatements),
      missingContextValues: result.MissingContextValues ?? [],
      allowedByPermissionsBoundary,
    },
  ];
}

function toContextEntries(entries: SimulationInput['contextEntries']): ContextEntry[] {
  return entries.map((entry) => ({
    ContextKeyName: entry.key,
    ContextKeyType: entry.type,
    ContextKeyValues: entry.values,
  }));
}

async function simulatePage(
  context: IamClients,
  input: SimulationInput,
  marker: string | undefined,
): Promise<{ results: EvaluationResult[]; marker: string | undefined }> {
  const shared = {
    ActionNames: input.actions,
    ResourceArns: input.resources.length > 0 ? input.resources : undefined,
    ContextEntries: toContextEntries(input.contextEntries),
    Marker: marker,
  };
  const { source } = input;
  const response =
    source.type === 'principal'
      ? await context
          .iam()
          .send(new SimulatePrincipalPolicyCommand({ ...shared, PolicySourceArn: source.arn }))
      : await context.iam().send(
          new SimulateCustomPolicyCommand({
            ...shared,
            PolicyInputList: source.policies,
            PermissionsBoundaryPolicyInputList: source.permissionsBoundary
              ? [source.permissionsBoundary]
              : undefined,
          }),
        );
  return {
    results: response.EvaluationResults ?? [],
    marker: response.IsTruncated ? response.Marker : undefined,
  };
}

export async function simulate(
  context: IamClients,
  input: SimulationInput,
): Promise<SimulationResult[]> {
  const results: SimulationResult[] = [];
  let marker: string | undefined;
  do {
    const page = await simulatePage(context, input, marker);
    results.push(...page.results.flatMap(toSimulationResults));
    marker = page.marker;
  } while (marker);
  return results;
}

/** The condition keys the policies use, which the simulation can take values for. */
export async function getContextKeys(
  context: IamClients,
  source: SimulationSource,
): Promise<string[]> {
  const response =
    source.type === 'principal'
      ? await context
          .iam()
          .send(new GetContextKeysForPrincipalPolicyCommand({ PolicySourceArn: source.arn }))
      : await context.iam().send(
          new GetContextKeysForCustomPolicyCommand({
            PolicyInputList: [
              ...source.policies,
              ...(source.permissionsBoundary ? [source.permissionsBoundary] : []),
            ],
          }),
        );
  return response.ContextKeyNames ?? [];
}
