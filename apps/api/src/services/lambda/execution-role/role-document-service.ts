import {
  GetPolicyCommand,
  GetPolicyVersionCommand,
  GetRoleCommand,
  GetRolePolicyCommand,
  paginateListAttachedRolePolicies,
  paginateListRolePolicies,
} from '@aws-sdk/client-iam';
import { getConfiguration } from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';

export interface RolePolicy {
  name: string;
  type: 'managed' | 'inline';
  /** The policy document as JSON text. */
  document: string;
}

/** One statement of the role's policies, for the Resource summary. */
export interface RoleStatement {
  policyName: string;
  policyType: RolePolicy['type'];
  /** Position in the policy, which the console prints as "statement 0". */
  statementIndex: number;
  effect: string;
  actions: string[];
  resources: string[];
}

export interface ExecutionRole {
  roleName: string;
  roleArn: string;
  trustPolicy: string;
  policies: RolePolicy[];
  statements: RoleStatement[];
}

interface PolicyDocumentStatement {
  Effect?: string;
  Action?: string | string[];
  Resource?: string | string[];
}

function toList<Item>(value: Item | Item[] | undefined): Item[] {
  if (value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

/** IAM returns policy documents URL-encoded. */
function decodeDocument(document: string | undefined): string {
  return decodeURIComponent(document ?? '%7B%7D');
}

async function getManagedPolicy(
  context: LambdaContext,
  name: string,
  policyArn: string,
): Promise<RolePolicy> {
  const { Policy: policy } = await context
    .iam()
    .send(new GetPolicyCommand({ PolicyArn: policyArn }));
  const { PolicyVersion: version } = await context.iam().send(
    new GetPolicyVersionCommand({
      PolicyArn: policyArn,
      VersionId: policy?.DefaultVersionId,
    }),
  );
  return { name, type: 'managed', document: decodeDocument(version?.Document) };
}

async function listPolicies(context: LambdaContext, roleName: string): Promise<RolePolicy[]> {
  const policies: Promise<RolePolicy>[] = [];
  const paginator = { client: context.iam() };
  for await (const page of paginateListAttachedRolePolicies(paginator, { RoleName: roleName })) {
    for (const { PolicyName: name = '', PolicyArn: arn = '' } of page.AttachedPolicies ?? []) {
      policies.push(getManagedPolicy(context, name, arn));
    }
  }
  for await (const page of paginateListRolePolicies(paginator, { RoleName: roleName })) {
    for (const name of page.PolicyNames ?? []) {
      policies.push(
        context
          .iam()
          .send(new GetRolePolicyCommand({ RoleName: roleName, PolicyName: name }))
          .then((policy) => ({
            name,
            type: 'inline' as const,
            document: decodeDocument(policy.PolicyDocument),
          })),
      );
    }
  }
  return Promise.all(policies);
}

export function toRoleStatements(policy: RolePolicy): RoleStatement[] {
  const { Statement: statements } = JSON.parse(policy.document) as {
    Statement?: PolicyDocumentStatement | PolicyDocumentStatement[];
  };
  return toList(statements).map((statement, statementIndex) => ({
    policyName: policy.name,
    policyType: policy.type,
    statementIndex,
    effect: statement.Effect ?? 'Allow',
    actions: toList(statement.Action),
    resources: toList(statement.Resource),
  }));
}

/** The execution role of a function with everything its policies say. */
export async function getExecutionRole(
  context: LambdaContext,
  functionName: string,
): Promise<ExecutionRole> {
  const { Role: roleArn = '' } = await getConfiguration(context, functionName);
  const roleName = roleArn.slice(roleArn.lastIndexOf('/') + 1);
  const [{ Role: role }, policies] = await Promise.all([
    context.iam().send(new GetRoleCommand({ RoleName: roleName })),
    listPolicies(context, roleName),
  ]);
  return {
    roleName,
    roleArn,
    trustPolicy: decodeDocument(role?.AssumeRolePolicyDocument),
    policies,
    statements: policies.flatMap(toRoleStatements),
  };
}
