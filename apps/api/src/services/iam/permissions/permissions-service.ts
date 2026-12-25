import type { IAMClient } from '@aws-sdk/client-iam';
import { withRollback } from '../../shared/with-rollback.js';
import type { PoliciesService } from '../policies/policies-service.js';
import {
  type AttachedPolicy,
  type PolicySummary,
  type PrincipalKind,
  toAttachedInlinePolicy,
  toAttachedManagedPolicy,
} from '../iam-mappers.js';
import { createPrincipalPolicies } from '../principal-policies.js';

const HTTP_CONFLICT = 409;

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

  /** All or none: the ones that were attached come off again when a later one is refused. */
  async function attachPolicies(
    kind: PrincipalKind,
    principalName: string,
    policyArns: string[],
  ): Promise<void> {
    if (policyArns.length === 0) return;
    const { listAttached, attach, detach } = principalPolicies[kind];
    const attached = (await listAttached(principalName)).map((policy) => policy.policyArn);
    await withRollback(async (onFailure) => {
      for (const policyArn of policyArns.filter((arn) => !attached.includes(arn))) {
        await attach(principalName, policyArn);
        onFailure(() => detach(principalName, policyArn));
      }
    });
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

  async function assertNewInlinePolicy(
    kind: PrincipalKind,
    principalName: string,
    policyName: string,
  ): Promise<void> {
    const names = await principalPolicies[kind].listInline(principalName);
    if (!names.includes(policyName)) return;
    throw Object.assign(
      new Error(
        `The ${kind} ${principalName} already has an inline policy ${policyName}. Nothing was saved. Use another name.`,
      ),
      { name: 'EntityAlreadyExists', $metadata: { httpStatusCode: HTTP_CONFLICT } },
    );
  }

  /**
   * IAM replaces a policy of the same name without a word. `loaded` is null when the user makes a
   * new policy: then a name that is taken by now is refused.
   */
  async function putInlinePolicy(
    kind: PrincipalKind,
    principalName: string,
    policyName: string,
    document: string,
    loaded?: null,
  ): Promise<void> {
    if (loaded === null) await assertNewInlinePolicy(kind, principalName, policyName);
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
