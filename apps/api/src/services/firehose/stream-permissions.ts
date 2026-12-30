import { createHash } from 'node:crypto';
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
import type { DestinationSettings, S3DeliveryDto } from './destination.js';
import { bucketArn, type FirehoseContext } from './firehose-common.js';
import { readStreamKeys, type StreamKeys } from './stream-keys.js';
import type { FirehoseStreamDto } from './streams-service.js';

const SERVICE_PRINCIPAL = 'firehose.amazonaws.com';
/** Marks the roles that Playground made, so it changes the permissions of no other role. */
const ROLE_DESCRIPTION = 'Created by Playground as the service role of a Firehose stream';
const POLICY_NAME_PREFIX = 'PlaygroundFirehose-';
const NAME_HASH_LENGTH = 8;
const POLICY_VERSION = '2012-10-17';

/** What a stream needs its role for. */
export interface StreamUsage {
  deliveries: Array<Pick<S3DeliveryDto, 'bucket' | 'kmsKeyArn'>>;
  functionArns: string[];
  sourceStreamArn: string | null;
}

/** Without the settings that are not there, and each value once. */
const compact = (values: Array<string | null | undefined>) => [
  ...new Set(values.filter((value): value is string => Boolean(value))),
];

/** Firehose also takes the name of a function, but a policy doesn't. */
function toFunctionArn(functionArn: string, streamArn: string): string {
  if (functionArn.startsWith('arn:')) return functionArn;
  const [prefix, partition, , region, account] = streamArn.split(':');
  const name = functionArn.split('function:').at(-1);
  return [prefix, partition, 'lambda', region, account, 'function', name].join(':');
}

export function usageOf(
  { destination, transformation, backup }: DestinationSettings,
  { sourceStreamArn, streamArn = '' }: { sourceStreamArn: string | null; streamArn?: string },
): StreamUsage {
  const functionArn = transformation.lambda?.functionArn;
  const deliveries = [destination.type === 'S3' ? destination : null, backup?.settings];
  return {
    deliveries: deliveries.filter((delivery) => delivery !== null && delivery !== undefined),
    functionArns: functionArn ? [toFunctionArn(functionArn, streamArn)] : [],
    sourceStreamArn,
  };
}

/** Until the update is through, records still go to the old place, so it stays allowed. */
export function joinUsages(first: StreamUsage, second: StreamUsage): StreamUsage {
  return {
    deliveries: [...first.deliveries, ...second.deliveries],
    functionArns: compact([...first.functionArns, ...second.functionArns]),
    sourceStreamArn: second.sourceStreamArn,
  };
}

const allow = (actions: string[], resources: string[]): PermissionStatement[] =>
  resources.length === 0 ? [] : [{ Effect: 'Allow', Action: actions, Resource: resources }];

function toStatements(
  { deliveries, functionArns, sourceStreamArn }: StreamUsage,
  keys: StreamKeys,
): PermissionStatement[] {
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
      compact(deliveries.map(({ bucket }) => bucket)).flatMap((bucket) => [
        bucketArn(bucket),
        `${bucketArn(bucket)}/*`,
      ]),
    ),
    ...allow(['lambda:InvokeFunction', 'lambda:GetFunctionConfiguration'], functionArns),
    ...allow(['kms:Decrypt', 'kms:GenerateDataKey'], keys.buckets),
    ...allow(
      [
        'kinesis:DescribeStream',
        'kinesis:GetShardIterator',
        'kinesis:GetRecords',
        'kinesis:ListShards',
      ],
      compact([sourceStreamArn]),
    ),
    ...allow(['kms:Decrypt'], keys.source),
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

/** Firehose tells "orders" from "Orders", but IAM ignores the case. The hash keeps them apart. */
function policyNameOf(streamName: string): string {
  const hash = createHash('sha256').update(streamName).digest('hex').slice(0, NAME_HASH_LENGTH);
  return `${POLICY_NAME_PREFIX}${streamName}-${hash}`;
}

const policyOf = (roleArn: string, streamName: string) => ({
  RoleName: roleArn.split('/').at(-1) ?? '',
  PolicyName: policyNameOf(streamName),
});

async function toPolicyDocument(context: FirehoseContext, usage: StreamUsage): Promise<string> {
  const statements = toStatements(usage, await readStreamKeys(context, usage));
  return JSON.stringify({ Version: POLICY_VERSION, Statement: statements });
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
  const policy = policyOf(roleArn, streamName);
  if (!(await isPlaygroundRole(iam, policy.RoleName))) return save();
  const before = await readPolicyDocument(iam, policy);
  const document = await toPolicyDocument(context, usage);
  return withReportedRollback('Check the policies of the role in IAM.', async (onFailure) => {
    await iam.send(new PutRolePolicyCommand({ ...policy, PolicyDocument: document }));
    onFailure(
      () =>
        before === null
          ? iam.send(new DeleteRolePolicyCommand(policy))
          : iam.send(new PutRolePolicyCommand({ ...policy, PolicyDocument: before })),
      `The role ${policy.RoleName} kept its new permissions.`,
    );
    return save();
  });
}

async function withdrawFromRole(
  context: FirehoseContext,
  {
    roleArn,
    streamName,
    usage,
  }: { roleArn: string; streamName: string; usage: StreamUsage | null },
): Promise<void> {
  const iam = context.iam();
  const policy = policyOf(roleArn, streamName);
  if (!(await isPlaygroundRole(iam, policy.RoleName))) return;
  if ((await readPolicyDocument(iam, policy)) === null) return;
  if (usage === null) await iam.send(new DeleteRolePolicyCommand(policy));
  else {
    const document = await toPolicyDocument(context, usage);
    await iam.send(new PutRolePolicyCommand({ ...policy, PolicyDocument: document }));
  }
}

/**
 * Takes back what Playground allowed the roles of a stream that is deleted, or its old roles when
 * everything now goes through `newRoleArn`. The role that reads the source can't be changed, so it
 * keeps that permission. Only the policy that Playground wrote for this stream is touched.
 */
export async function withdrawStreamPermissions(
  context: FirehoseContext,
  { name, kinesisSource, roleArn, backupRoleArn, functionRoleArn }: FirehoseStreamDto,
  newRoleArn?: string,
): Promise<void> {
  const isDeleted = newRoleArn === undefined;
  const roles = compact([roleArn, backupRoleArn, functionRoleArn, kinesisSource?.roleArn]);
  for (const oldRoleArn of roles.filter((role) => role !== newRoleArn)) {
    const isSourceRole = !isDeleted && kinesisSource?.roleArn === oldRoleArn;
    await withdrawFromRole(context, {
      roleArn: oldRoleArn,
      streamName: name,
      usage: isSourceRole
        ? { deliveries: [], functionArns: [], sourceStreamArn: kinesisSource.streamArn }
        : null,
      // Clean-up is best effort: the change of the stream itself went through
    }).catch(() => undefined);
  }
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
