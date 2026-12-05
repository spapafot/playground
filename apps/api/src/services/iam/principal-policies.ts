import {
  AttachGroupPolicyCommand,
  AttachRolePolicyCommand,
  AttachUserPolicyCommand,
  DeleteGroupPolicyCommand,
  DeleteRolePolicyCommand,
  DeleteUserPolicyCommand,
  DetachGroupPolicyCommand,
  DetachRolePolicyCommand,
  DetachUserPolicyCommand,
  GetGroupPolicyCommand,
  GetRolePolicyCommand,
  GetUserPolicyCommand,
  type IAMClient,
  PutGroupPolicyCommand,
  PutRolePolicyCommand,
  PutUserPolicyCommand,
  paginateListAttachedGroupPolicies,
  paginateListAttachedRolePolicies,
  paginateListAttachedUserPolicies,
  paginateListGroupPolicies,
  paginateListRolePolicies,
  paginateListUserPolicies,
} from '@aws-sdk/client-iam';
import {
  decodePolicyDocument,
  type PolicyReference,
  type PrincipalKind,
  toPolicyReference,
} from './iam-mappers.js';

/** Managed and inline policy operations, the same for roles, users and groups. */
export interface PrincipalPolicyOperations {
  listAttached: (principalName: string) => Promise<PolicyReference[]>;
  attach: (principalName: string, policyArn: string) => Promise<void>;
  detach: (principalName: string, policyArn: string) => Promise<void>;
  listInline: (principalName: string) => Promise<string[]>;
  getInline: (principalName: string, policyName: string) => Promise<string>;
  putInline: (principalName: string, policyName: string, document: string) => Promise<void>;
  deleteInline: (principalName: string, policyName: string) => Promise<void>;
}

async function collect<Page, Item>(
  pages: AsyncIterable<Page>,
  itemsOf: (page: Page) => Item[] | undefined,
): Promise<Item[]> {
  const items: Item[] = [];
  for await (const page of pages) items.push(...(itemsOf(page) ?? []));
  return items;
}

function roleOperations(getClient: () => IAMClient): PrincipalPolicyOperations {
  return {
    listAttached: async (RoleName) =>
      (
        await collect(
          paginateListAttachedRolePolicies({ client: getClient() }, { RoleName }),
          (page) => page.AttachedPolicies,
        )
      ).map(toPolicyReference),
    attach: async (RoleName, PolicyArn) => {
      await getClient().send(new AttachRolePolicyCommand({ RoleName, PolicyArn }));
    },
    detach: async (RoleName, PolicyArn) => {
      await getClient().send(new DetachRolePolicyCommand({ RoleName, PolicyArn }));
    },
    listInline: (RoleName) =>
      collect(
        paginateListRolePolicies({ client: getClient() }, { RoleName }),
        (page) => page.PolicyNames,
      ),
    getInline: async (RoleName, PolicyName) => {
      const response = await getClient().send(new GetRolePolicyCommand({ RoleName, PolicyName }));
      return decodePolicyDocument(response.PolicyDocument);
    },
    putInline: async (RoleName, PolicyName, PolicyDocument) => {
      await getClient().send(new PutRolePolicyCommand({ RoleName, PolicyName, PolicyDocument }));
    },
    deleteInline: async (RoleName, PolicyName) => {
      await getClient().send(new DeleteRolePolicyCommand({ RoleName, PolicyName }));
    },
  };
}

function userOperations(getClient: () => IAMClient): PrincipalPolicyOperations {
  return {
    listAttached: async (UserName) =>
      (
        await collect(
          paginateListAttachedUserPolicies({ client: getClient() }, { UserName }),
          (page) => page.AttachedPolicies,
        )
      ).map(toPolicyReference),
    attach: async (UserName, PolicyArn) => {
      await getClient().send(new AttachUserPolicyCommand({ UserName, PolicyArn }));
    },
    detach: async (UserName, PolicyArn) => {
      await getClient().send(new DetachUserPolicyCommand({ UserName, PolicyArn }));
    },
    listInline: (UserName) =>
      collect(
        paginateListUserPolicies({ client: getClient() }, { UserName }),
        (page) => page.PolicyNames,
      ),
    getInline: async (UserName, PolicyName) => {
      const response = await getClient().send(new GetUserPolicyCommand({ UserName, PolicyName }));
      return decodePolicyDocument(response.PolicyDocument);
    },
    putInline: async (UserName, PolicyName, PolicyDocument) => {
      await getClient().send(new PutUserPolicyCommand({ UserName, PolicyName, PolicyDocument }));
    },
    deleteInline: async (UserName, PolicyName) => {
      await getClient().send(new DeleteUserPolicyCommand({ UserName, PolicyName }));
    },
  };
}

function groupOperations(getClient: () => IAMClient): PrincipalPolicyOperations {
  return {
    listAttached: async (GroupName) =>
      (
        await collect(
          paginateListAttachedGroupPolicies({ client: getClient() }, { GroupName }),
          (page) => page.AttachedPolicies,
        )
      ).map(toPolicyReference),
    attach: async (GroupName, PolicyArn) => {
      await getClient().send(new AttachGroupPolicyCommand({ GroupName, PolicyArn }));
    },
    detach: async (GroupName, PolicyArn) => {
      await getClient().send(new DetachGroupPolicyCommand({ GroupName, PolicyArn }));
    },
    listInline: (GroupName) =>
      collect(
        paginateListGroupPolicies({ client: getClient() }, { GroupName }),
        (page) => page.PolicyNames,
      ),
    getInline: async (GroupName, PolicyName) => {
      const response = await getClient().send(new GetGroupPolicyCommand({ GroupName, PolicyName }));
      return decodePolicyDocument(response.PolicyDocument);
    },
    putInline: async (GroupName, PolicyName, PolicyDocument) => {
      await getClient().send(new PutGroupPolicyCommand({ GroupName, PolicyName, PolicyDocument }));
    },
    deleteInline: async (GroupName, PolicyName) => {
      await getClient().send(new DeleteGroupPolicyCommand({ GroupName, PolicyName }));
    },
  };
}

export function createPrincipalPolicies(
  getClient: () => IAMClient,
): Record<PrincipalKind, PrincipalPolicyOperations> {
  return {
    role: roleOperations(getClient),
    user: userOperations(getClient),
    group: groupOperations(getClient),
  };
}

export { collect };
