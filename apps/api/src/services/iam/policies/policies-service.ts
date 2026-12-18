import {
  CreatePolicyCommand,
  CreatePolicyVersionCommand,
  DeletePolicyCommand,
  DeletePolicyVersionCommand,
  GetPolicyCommand,
  GetPolicyVersionCommand,
  type IAMClient,
  paginateListEntitiesForPolicy,
  paginateListPolicies,
  paginateListPolicyVersions,
  type Policy,
  SetDefaultPolicyVersionCommand,
  TagPolicyCommand,
  UntagPolicyCommand,
} from '@aws-sdk/client-iam';
import { hasTags } from '../iam-common.js';
import {
  diffTags,
  type PolicyDetail,
  type PolicyEntity,
  type PolicySummary,
  type PolicyVersionDetail,
  type PolicyVersionSummary,
  type PrincipalKind,
  toPolicySummary,
  toPolicyVersionDetail,
  toPolicyVersionSummary,
  toTagList,
  toTagMap,
  decodePolicyDocument,
} from '../iam-mappers.js';
import { collect, createPrincipalPolicies } from '../principal-policies.js';

export interface CreatePolicyInput {
  policyName: string;
  document: string;
  description?: string;
  path?: string;
  tags?: Record<string, string>;
}

export function createPoliciesService(getClient: () => IAMClient) {
  const principalPolicies = createPrincipalPolicies(getClient);

  async function listSdkPolicies(): Promise<Policy[]> {
    return collect(paginateListPolicies({ client: getClient() }, {}), (page) => page.Policies);
  }

  async function getPoliciesByArn(): Promise<Map<string, PolicySummary>> {
    const policies = (await listSdkPolicies()).map(toPolicySummary);
    return new Map(policies.map((policy) => [policy.arn, policy]));
  }

  async function getSdkPolicy(policyArn: string): Promise<Policy> {
    const response = await getClient().send(new GetPolicyCommand({ PolicyArn: policyArn }));
    return response.Policy ?? {};
  }

  async function listPolicies(): Promise<PolicySummary[]> {
    const policies = (await listSdkPolicies()).map(toPolicySummary);
    // ListPolicies leaves descriptions out; only customer managed policies can have one here
    return Promise.all(
      policies.map(async (policy) =>
        policy.type === 'Customer managed'
          ? toPolicySummary(await getSdkPolicy(policy.arn))
          : policy,
      ),
    );
  }

  async function getPolicy(policyArn: string): Promise<PolicyDetail> {
    const policy = await getSdkPolicy(policyArn);
    const summary = toPolicySummary(policy);
    const version = await getClient().send(
      new GetPolicyVersionCommand({ PolicyArn: policyArn, VersionId: summary.defaultVersionId }),
    );
    return {
      ...summary,
      document: decodePolicyDocument(version.PolicyVersion?.Document),
      tags: toTagMap(policy.Tags),
    };
  }

  async function createPolicy(input: CreatePolicyInput): Promise<PolicySummary> {
    const response = await getClient().send(
      new CreatePolicyCommand({
        PolicyName: input.policyName,
        PolicyDocument: input.document,
        Description: input.description || undefined,
        Path: input.path || undefined,
        Tags: hasTags(input.tags) ? toTagList(input.tags) : undefined,
      }),
    );
    return toPolicySummary(response.Policy ?? {});
  }

  async function listPolicyEntities(policyArn: string): Promise<PolicyEntity[]> {
    const entities: PolicyEntity[] = [];
    const pages = paginateListEntitiesForPolicy({ client: getClient() }, { PolicyArn: policyArn });
    for await (const page of pages) {
      for (const role of page.PolicyRoles ?? []) {
        entities.push({ name: role.RoleName ?? '', id: role.RoleId ?? '', type: 'Role' });
      }
      for (const user of page.PolicyUsers ?? []) {
        entities.push({ name: user.UserName ?? '', id: user.UserId ?? '', type: 'User' });
      }
      for (const group of page.PolicyGroups ?? []) {
        entities.push({ name: group.GroupName ?? '', id: group.GroupId ?? '', type: 'Group' });
      }
    }
    return entities;
  }

  async function listPolicyVersions(policyArn: string): Promise<PolicyVersionSummary[]> {
    const versions = await collect(
      paginateListPolicyVersions({ client: getClient() }, { PolicyArn: policyArn }),
      (page) => page.Versions,
    );
    return versions.map(toPolicyVersionSummary);
  }

  async function getPolicyVersion(
    policyArn: string,
    versionId: string,
  ): Promise<PolicyVersionDetail> {
    const response = await getClient().send(
      new GetPolicyVersionCommand({ PolicyArn: policyArn, VersionId: versionId }),
    );
    return toPolicyVersionDetail(response.PolicyVersion ?? {});
  }

  async function createPolicyVersion(
    policyArn: string,
    document: string,
    setAsDefault: boolean,
  ): Promise<PolicyVersionSummary> {
    const response = await getClient().send(
      new CreatePolicyVersionCommand({
        PolicyArn: policyArn,
        PolicyDocument: document,
        SetAsDefault: setAsDefault,
      }),
    );
    return toPolicyVersionSummary(response.PolicyVersion ?? {});
  }

  async function setDefaultPolicyVersion(policyArn: string, versionId: string): Promise<void> {
    await getClient().send(
      new SetDefaultPolicyVersionCommand({ PolicyArn: policyArn, VersionId: versionId }),
    );
  }

  async function deletePolicyVersion(policyArn: string, versionId: string): Promise<void> {
    await getClient().send(
      new DeletePolicyVersionCommand({ PolicyArn: policyArn, VersionId: versionId }),
    );
  }

  async function setPolicyTags(policyArn: string, tags: Record<string, string>): Promise<void> {
    const { removedKeys, changedTags } = diffTags(
      toTagMap((await getSdkPolicy(policyArn)).Tags),
      tags,
    );
    if (removedKeys.length > 0) {
      await getClient().send(
        new UntagPolicyCommand({ PolicyArn: policyArn, TagKeys: removedKeys }),
      );
    }
    if (Object.keys(changedTags).length > 0) {
      await getClient().send(
        new TagPolicyCommand({ PolicyArn: policyArn, Tags: toTagList(changedTags) }),
      );
    }
  }

  /** Like the console: detaches the policy everywhere and removes its other versions first. */
  async function deletePolicy(policyArn: string): Promise<void> {
    for (const entity of await listPolicyEntities(policyArn)) {
      const kind = entity.type.toLowerCase() as PrincipalKind;
      await principalPolicies[kind].detach(entity.name, policyArn);
    }
    for (const version of await listPolicyVersions(policyArn)) {
      if (!version.isDefaultVersion) await deletePolicyVersion(policyArn, version.versionId);
    }
    await getClient().send(new DeletePolicyCommand({ PolicyArn: policyArn }));
  }

  return {
    listSdkPolicies,
    getPoliciesByArn,
    getSdkPolicy,
    listPolicies,
    getPolicy,
    createPolicy,
    listPolicyEntities,
    listPolicyVersions,
    getPolicyVersion,
    createPolicyVersion,
    setDefaultPolicyVersion,
    deletePolicyVersion,
    setPolicyTags,
    deletePolicy,
  };
}

export type PoliciesService = ReturnType<typeof createPoliciesService>;
