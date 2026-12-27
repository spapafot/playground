import type { GatewayPolicyEngine } from '../tools/tools-types';

/** What the API's policy routes answer (apps/api/src/services/bedrock-agentcore/policy). */

export interface PolicyEngine {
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

/** ENFORCE lets the decisions count, LOG_ONLY only records them. */
export type PolicyEngineMode = GatewayPolicyEngine['mode'];

/** A gateway that names the policy engine. */
export interface AssociatedGateway {
  id: string;
  name: string;
  status: string | null;
  mode: PolicyEngineMode | null;
}

export type EnforcementMode = 'ACTIVE' | 'LOG_ONLY';

export interface Policy {
  id: string;
  arn: string;
  name: string;
  policyEngineId: string;
  description: string | null;
  status: string | null;
  statusReasons: string[];
  enforcementMode: EnforcementMode | null;
  /** Null for a policy that names a generated one instead. */
  statement: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface CreatePolicyEngineInput {
  name: string;
  description?: string;
  tags?: Record<string, string>;
}

export interface UpdatePolicyEngineInput {
  description: string;
  /** From the policy engine that the form was opened with. */
  loaded: Pick<PolicyEngine, 'description'>;
}

export interface CreatePolicyInput {
  name: string;
  description?: string;
  enforcementMode: EnforcementMode;
  statement: string;
}

/** Only what the user changed. */
export interface UpdatePolicyInput extends Partial<Omit<CreatePolicyInput, 'name'>> {
  /** From the policy that the form was opened with. */
  loaded: Pick<Policy, 'updatedAt'>;
}
