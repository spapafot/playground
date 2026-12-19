import { request } from '../../../api/client';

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
] as const;
export type ContextKeyType = (typeof CONTEXT_KEY_TYPES)[number];

export type SimulationSource =
  | { type: 'principal'; arn: string }
  | { type: 'custom'; policies: string[]; permissionsBoundary?: string };

export interface SimulationInput {
  source: SimulationSource;
  actions: string[];
  resources: string[];
  contextEntries: { key: string; type: ContextKeyType; values: string[] }[];
}

export type SimulationDecision = 'allowed' | 'explicitDeny' | 'implicitDeny';

export interface SimulationResult {
  action: string;
  resource: string;
  decision: SimulationDecision;
  /** Policy names; an inline policy reads `<user|group|role>_<entity name>_<policy name>`. */
  matchedPolicies: string[];
  missingContextValues: string[];
  /** Null when no permissions boundary took part. */
  allowedByPermissionsBoundary: boolean | null;
}

export const policySimulatorApi = {
  simulate: async (input: SimulationInput): Promise<SimulationResult[]> =>
    (
      await request<{ results: SimulationResult[] }>('/iam/policy-simulator/simulations', {
        method: 'POST',
        body: input,
      })
    ).results,
  getContextKeys: async (source: SimulationSource): Promise<string[]> =>
    (
      await request<{ contextKeys: string[] }>('/iam/policy-simulator/context-keys', {
        method: 'POST',
        body: { source },
      })
    ).contextKeys,
};
