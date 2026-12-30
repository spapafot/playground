import {
  DeleteRolePolicyCommand,
  GetRoleCommand,
  GetRolePolicyCommand,
  type IAMClient,
  PutRolePolicyCommand,
} from '@aws-sdk/client-iam';
import { withReportedRollback } from '../shared/reported-rollback.js';
import {
  createServiceRole,
  deletePlaygroundServiceRole,
  listServiceRoles,
  type PermissionStatement,
  type ServiceRole,
} from '../shared/service-role.js';
import type { DestinationSettings } from './destination.js';
import { bucketArn, type FirehoseContext } from './firehose-common.js';

const SERVICE_PRINCIPAL = 'firehose.amazonaws.com';
/** Marks the roles that Playground made, so it changes the permissions of no other role. */
const ROLE_DESCRIPTION = 'Created by Playground as the service role of a Firehose stream';
const POLICY_NAME_PREFIX = 'PlaygroundFirehose-';
const POLICY_VERSION = '2012-10-17';

/** What a stream needs its role for. */
export interface StreamUsage {
  buckets: string[];
  functionArns: string[];
  kmsKeyArns: string[];
  sourceStreamArn: string | null;
}

const compact = (values: Array<string | null | undefined>) => [
  ...new Set(values.filter((value): value is string => Boolean(value))),
];

export function usageOf(
  { destination, transformation, backup }: DestinationSettings,
  sourceStreamArn: string | null,
): StreamUsage {
  const deliveries = [destination.type === 'S3' ? destination : null, backup?.settings];
  return {
    buckets: compact(deliveries.map((delivery) => delivery?.bucket)),
    functionArns: compact([transformation.lambda?.functionArn]),
    kmsKeyArns: compact(deliveries.map((delivery) => delivery?.kmsKeyArn)),
    sourceStreamArn,
  };
}

/** Until the update is through, records still go to the old place, so it stays allowed. */
export function joinUsages(first: StreamUsage, second: StreamUsage): StreamUsage {
  return {
    buckets: compact([...first.buckets, ...second.buckets]),
    functionArns: compact([...first.functionArns, ...second.functionArns]),
    kmsKeyArns: compact([...first.kmsKeyArns, ...second.kmsKeyArns]),
    sourceStreamArn: second.sourceStreamArn,
  };
}

const allow = (actions: string[], resources: string[]): PermissionStatement[] =>
  resources.length === 0 ? [] : [{ Effect: 'Allow', Action: actions, Resource: resources }];

export function toStatements(usage: StreamUsage): PermissionStatement[] {
  return [
    ...allow(
      [
        's3:AbortMultipartUpload',
        's3:GetBucketLocation',
        's3:GetObject',
        's3:ListBucket',
        's3:ListBucketMultipartUploads',
        's3:PutObject',
      ],
      usage.buckets.flatMap((bucket) => [bucketArn(bucket), `${bucketArn(bucket)}/*`]),
    ),
    ...allow(['lambda:InvokeFunction', 'lambda:GetFunctionConfiguration'], usage.functionArns),
    ...allow(['kms:Decrypt', 'kms:GenerateDataKey'], usage.kmsKeyArns),
    ...allow(
      [
        'kinesis:DescribeStream',
        'kinesis:GetShardIterator',
        'kinesis:GetRecords',
        'kinesis:ListShards',
      ],
      compact([usage.sourceStreamArn]),
    ),
  ];
}

const isMissing = (error: unknown) =>
  error instanceof Error && error.name === 'NoSuchEntityException';

async function isPlaygroundRole(iam: IAMClient, roleName: string): Promise<boolean> {
  try {
    const { Role: role } = await iam.send(new GetRoleCommand({ RoleName: roleName }));
    return role?.Description === ROLE_DESCRIPTION;
  } catch (error) {
    // Firehose itself then says that the role can't be assumed
    if (isMissing(error)) return false;
    throw error;
  }
}

async function readPolicyDocument(
  iam: IAMClient,
  policy: { RoleName: string; PolicyName: string },
): Promise<string | null> {
  try {
    const { PolicyDocument: document } = await iam.send(new GetRolePolicyCommand(policy));
    return document === undefined ? null : decodeURIComponent(document);
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
}

/**
 * Runs `save` after the role may do what the stream needs. Only for a role that Playground made:
 * without a permission Firehose loses the records and tells nobody. The permissions of the role go
 * back when the save is refused.
 */
export async function withStreamPermissions<Result>(
  context: FirehoseContext,
  { roleArn, streamName, usage }: { roleArn: string; streamName: string; usage: StreamUsage },
  save: () => Promise<Result>,
): Promise<Result> {
  const iam = context.iam();
  const roleName = roleArn.split('/').at(-1) ?? '';
  if (!(await isPlaygroundRole(iam, roleName))) return save();
  const policy = { RoleName: roleName, PolicyName: `${POLICY_NAME_PREFIX}${streamName}` };
  const before = await readPolicyDocument(iam, policy);
  const document = JSON.stringify({ Version: POLICY_VERSION, Statement: toStatements(usage) });
  return withReportedRollback('Check the policies of the role in IAM.', async (onFailure) => {
    await iam.send(new PutRolePolicyCommand({ ...policy, PolicyDocument: document }));
    onFailure(
      () =>
        before === null
          ? iam.send(new DeleteRolePolicyCommand(policy))
          : iam.send(new PutRolePolicyCommand({ ...policy, PolicyDocument: before })),
      `The role ${roleName} kept its new permissions.`,
    );
    return save();
  });
}

export function listFirehoseRoles(context: FirehoseContext): Promise<ServiceRole[]> {
  return listServiceRoles(context.iam());
}

/** A role without permissions: the save that uses it adds what its stream needs. */
export function createFirehoseRole(
  context: FirehoseContext,
  roleName: string,
): Promise<ServiceRole> {
  return createServiceRole(context.iam(), {
    roleName,
    servicePrincipal: SERVICE_PRINCIPAL,
    description: ROLE_DESCRIPTION,
    policyName: `${POLICY_NAME_PREFIX}${roleName}`,
    statements: [],
  });
}

export function deleteFirehoseRole(context: FirehoseContext, roleName: string): Promise<void> {
  return deletePlaygroundServiceRole(context.iam(), roleName, ROLE_DESCRIPTION);
}
