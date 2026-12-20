import type { IAMClient } from '@aws-sdk/client-iam';
import type { PoliciesService } from '../policies/policies-service.js';
import {
  type AttachedPolicy,
  type PolicySummary,
  type PrincipalKind,
  toAttachedInlinePolicy,
  toAttachedManagedPolicy,
} from '../iam-mappers.js';
import { createPrincipalPolicies } from '../principal-policies.js';

export interface InlinePolicy {
  policyName: string;
  document: string;
}

type PermissionsDependencies = Pick<PoliciesService, 'getPoliciesByArn'>;

export function createPermissionsService(
  getClient: () => IAMClient,
  dependencies: PermissionsDependencies,
) {
  const { getPoliciesByArn } = dependencies;
  const principalPolicies = createPrincipalPolicies(getClient);

  async function listPoliciesOf(
    kind: PrincipalKind,
    principalName: string,
    policiesByArn: ReadonlyMap<string, PolicySummary>,
    viaGroupName: string | null = null,
  ): Promise<AttachedPolicy[]> {
    const operations = principalPolicies[kind];
    const [attached, inlineNames] = await Promise.all([
      operations.listAttached(principalName),
      operations.listInline(principalName),
    ]);
    return [
      ...attached.map((policy) => toAttachedManagedPolicy(policy, policiesByArn, viaGroupName)),
      ...inlineNames.map((policyName) => toAttachedInlinePolicy(policyName, viaGroupName)),
    ];
  }

  /** Managed and inline policies of a role or group; the policy list adds attachment counts. */
  async function listPrincipalPolicies(
    kind: PrincipalKind,
    principalName: string,
  ): Promise<AttachedPolicy[]> {
    return listPoliciesOf(kind, principalName, await getPoliciesByArn());
  }

  async function attachPolicies(
    kind: PrincipalKind,
    principalName: string,
    policyArns: string[],
  ): Promise<void> {
    for (const policyArn of policyArns) {
      await principalPolicies[kind].attach(principalName, policyArn);
    }
  }

  async function detachPolicy(
    kind: PrincipalKind,
    principalName: string,
    policyArn: string,
  ): Promise<void> {
    await principalPolicies[kind].detach(principalName, policyArn);
  }

  async function getInlinePolicy(
    kind: PrincipalKind,
    principalName: string,
    policyName: string,
  ): Promise<InlinePolicy> {
    return {
      policyName,
      document: await principalPolicies[kind].getInline(principalName, policyName),
    };
  }

  async function putInlinePolicy(
    kind: PrincipalKind,
    principalName: string,
    policyName: string,
    document: string,
  ): Promise<void> {
    await principalPolicies[kind].putInline(principalName, policyName, document);
  }

  async function deleteInlinePolicy(
    kind: PrincipalKind,
    principalName: string,
    policyName: string,
  ): Promise<void> {
    await principalPolicies[kind].deleteInline(principalName, policyName);
  }

  /** Removes every managed and inline policy, as the console does before a delete. */
  async function removeAllPolicies(kind: PrincipalKind, principalName: string): Promise<void> {
    const operations = principalPolicies[kind];
    for (const policy of await operations.listAttached(principalName)) {
      await operations.detach(principalName, policy.policyArn);
    }
    for (const policyName of await operations.listInline(principalName)) {
      await operations.deleteInline(principalName, policyName);
    }
  }

  return {
    listPoliciesOf,
    listPrincipalPolicies,
    attachPolicies,
    detachPolicy,
    getInlinePolicy,
    putInlinePolicy,
    deleteInlinePolicy,
    removeAllPolicies,
  };
}

export type PermissionsService = ReturnType<typeof createPermissionsService>;
