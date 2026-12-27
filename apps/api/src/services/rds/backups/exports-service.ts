import {
  CreateRoleCommand,
  paginateListRoles,
  PutRolePolicyCommand,
  type Role,
} from '@aws-sdk/client-iam';
import {
  CreateAliasCommand,
  CreateKeyCommand,
  DescribeKeyCommand,
  type KeyMetadata,
  paginateListAliases,
  paginateListKeys,
} from '@aws-sdk/client-kms';
import {
  CancelExportTaskCommand,
  type ExportTask,
  paginateDescribeExportTasks,
  StartExportTaskCommand,
} from '@aws-sdk/client-rds';
import { ListBucketsCommand } from '@aws-sdk/client-s3';
import { deletePlaygroundServiceRole } from '../../shared/service-role.js';
import type { RdsContext } from '../rds-context.js';
import { toIsoString } from '../shared/rds-dtos.js';

// The emulator's maximum page size
const MAX_RECORDS = 100;

/** The principal RDS exports assume a role as. */
export const EXPORT_SERVICE_PRINCIPAL = 'export.rds.amazonaws.com';
export const EXPORT_POLICY_NAME = 'ExportPolicy';
/** Marks the roles that Playground made: only these can be deleted again. */
export const EXPORT_ROLE_DESCRIPTION = 'Created by Playground for Amazon RDS exports to Amazon S3';
/** The actions the console's "Create a new role" grants on the export bucket. */
export const EXPORT_POLICY_ACTIONS = [
  's3:PutObject*',
  's3:ListBucket',
  's3:GetObject*',
  's3:DeleteObject*',
  's3:GetBucketLocation',
] as const;

export interface ExportTaskDto {
  id: string;
  sourceArn: string;
  /** SNAPSHOT for DB and DB cluster snapshots, CLUSTER for a cluster exported directly. */
  sourceType: string | null;
  status: string;
  percentProgress: number | null;
  s3Bucket: string;
  s3Prefix: string | null;
  iamRoleArn: string | null;
  kmsKeyId: string | null;
  exportOnly: string[];
  /** When the source snapshot was taken. */
  snapshotTime: string | null;
  taskStartTime: string | null;
  taskEndTime: string | null;
  failureCause: string | null;
  warningMessage: string | null;
}

export function toExportTaskDto(task: ExportTask): ExportTaskDto {
  return {
    id: task.ExportTaskIdentifier ?? '',
    sourceArn: task.SourceArn ?? '',
    sourceType: task.SourceType ?? null,
    status: task.Status ?? 'unknown',
    percentProgress: task.PercentProgress ?? null,
    s3Bucket: task.S3Bucket ?? '',
    s3Prefix: task.S3Prefix ?? null,
    iamRoleArn: task.IamRoleArn ?? null,
    kmsKeyId: task.KmsKeyId ?? null,
    exportOnly: task.ExportOnly ?? [],
    snapshotTime: toIsoString(task.SnapshotTime),
    taskStartTime: toIsoString(task.TaskStartTime),
    taskEndTime: toIsoString(task.TaskEndTime),
    failureCause: task.FailureCause ?? null,
    warningMessage: task.WarningMessage ?? null,
  };
}

export async function listExportTasks(context: RdsContext): Promise<ExportTaskDto[]> {
  const tasks: ExportTaskDto[] = [];
  const pages = paginateDescribeExportTasks({ client: context.rds() }, { MaxRecords: MAX_RECORDS });
  for await (const page of pages) {
    for (const task of page.ExportTasks ?? []) tasks.push(toExportTaskDto(task));
  }
  return tasks;
}

export interface StartExportTaskInput {
  exportTaskId: string;
  sourceArn: string;
  s3Bucket: string;
  s3Prefix?: string;
  iamRoleArn: string;
  kmsKeyId: string;
  /** database[.schema][.table] identifiers; all data when left out. */
  exportOnly?: string[];
}

export async function startExportTask(
  context: RdsContext,
  input: StartExportTaskInput,
): Promise<ExportTaskDto> {
  const result = await context.rds().send(
    new StartExportTaskCommand({
      ExportTaskIdentifier: input.exportTaskId,
      SourceArn: input.sourceArn,
      S3BucketName: input.s3Bucket,
      S3Prefix: input.s3Prefix,
      IamRoleArn: input.iamRoleArn,
      KmsKeyId: input.kmsKeyId,
      ExportOnly: input.exportOnly,
    }),
  );
  return toExportTaskDto(result);
}

/** Throws InvalidExportTaskStateFault (409) once the task has finished. */
export async function cancelExportTask(context: RdsContext, id: string): Promise<void> {
  await context.rds().send(new CancelExportTaskCommand({ ExportTaskIdentifier: id }));
}

export interface S3BucketDto {
  name: string;
  createdAt: string | null;
}

export async function listS3Buckets(context: RdsContext): Promise<S3BucketDto[]> {
  const response = await context.s3().send(new ListBucketsCommand({}));
  return (response.Buckets ?? []).map((bucket) => ({
    name: bucket.Name ?? '',
    createdAt: toIsoString(bucket.CreationDate),
  }));
}

export interface ServiceRoleDto {
  name: string;
  arn: string;
  /** The services the trust policy lets assume the role, for example export.rds.amazonaws.com. */
  servicePrincipals: string[];
  createdAt: string | null;
}

interface TrustStatement {
  Principal?: { Service?: string | string[] } | string;
}

/** IAM returns trust policies URL-encoded; a policy that cannot be read trusts no service. */
export function readServicePrincipals(encodedPolicy: string | undefined): string[] {
  if (!encodedPolicy) return [];
  try {
    const policy = JSON.parse(decodeURIComponent(encodedPolicy)) as {
      Statement?: TrustStatement | TrustStatement[];
    };
    const statements = Array.isArray(policy.Statement) ? policy.Statement : [policy.Statement];
    return statements.flatMap((statement) => {
      const principal = statement?.Principal;
      if (typeof principal !== 'object' || principal === null) return [];
      const service = principal.Service;
      if (service === undefined) return [];
      return Array.isArray(service) ? service : [service];
    });
  } catch {
    return [];
  }
}

function toServiceRoleDto(role: Role): ServiceRoleDto {
  return {
    name: role.RoleName ?? '',
    arn: role.Arn ?? '',
    servicePrincipals: readServicePrincipals(role.AssumeRolePolicyDocument),
    createdAt: toIsoString(role.CreateDate),
  };
}

export async function listServiceRoles(context: RdsContext): Promise<ServiceRoleDto[]> {
  const roles: ServiceRoleDto[] = [];
  for await (const page of paginateListRoles({ client: context.iam() }, {})) {
    for (const role of page.Roles ?? []) roles.push(toServiceRoleDto(role));
  }
  return roles;
}

/** The inline policy the console gives a new export role: write access to one bucket. */
export function exportPolicyDocument(bucketName: string): string {
  return JSON.stringify({
    Version: '2012-10-17',
    Statement: [
      {
        Sid: EXPORT_POLICY_NAME,
        Effect: 'Allow',
        Action: [...EXPORT_POLICY_ACTIONS],
        Resource: [`arn:aws:s3:::${bucketName}`, `arn:aws:s3:::${bucketName}/*`],
      },
    ],
  });
}

/**
 * The console's "Create a new role" for an export: a role RDS exports can assume, with the
 * policy above. The emulator checks it: without s3:GetBucketLocation StartExportTask answers
 * IamRoleMissingPermissionsFault.
 */
export async function createExportRole(
  context: RdsContext,
  input: { roleName: string; bucketName: string },
): Promise<ServiceRoleDto> {
  const trustPolicy = {
    Version: '2012-10-17',
    Statement: [
      {
        Effect: 'Allow',
        Principal: { Service: EXPORT_SERVICE_PRINCIPAL },
        Action: 'sts:AssumeRole',
      },
    ],
  };
  const response = await context.iam().send(
    new CreateRoleCommand({
      RoleName: input.roleName,
      AssumeRolePolicyDocument: JSON.stringify(trustPolicy),
      Description: EXPORT_ROLE_DESCRIPTION,
    }),
  );
  await context.iam().send(
    new PutRolePolicyCommand({
      RoleName: input.roleName,
      PolicyName: EXPORT_POLICY_NAME,
      PolicyDocument: exportPolicyDocument(input.bucketName),
    }),
  );
  return {
    name: response.Role?.RoleName ?? input.roleName,
    arn: response.Role?.Arn ?? '',
    servicePrincipals: [EXPORT_SERVICE_PRINCIPAL],
    createdAt: toIsoString(response.Role?.CreateDate),
  };
}

/** Deletes a role that createExportRole made, for a form whose export was refused afterwards. */
export function deleteExportRole(context: RdsContext, roleName: string): Promise<void> {
  return deletePlaygroundServiceRole(context.iam(), roleName, EXPORT_ROLE_DESCRIPTION);
}

export interface KmsKeyDto {
  id: string;
  arn: string;
  /** "alias/..." names that point at the key. */
  aliases: string[];
  description: string | null;
  /** AWS for AWS managed keys such as aws/rds, CUSTOMER for the account's own. */
  keyManager: string | null;
  createdAt: string | null;
}

function toKmsKeyDto(metadata: KeyMetadata, aliases: string[]): KmsKeyDto {
  return {
    id: metadata.KeyId ?? '',
    arn: metadata.Arn ?? '',
    aliases,
    description: metadata.Description || null,
    keyManager: metadata.KeyManager ?? null,
    createdAt: toIsoString(metadata.CreationDate),
  };
}

function isUsableEncryptionKey(metadata: KeyMetadata): boolean {
  return (
    metadata.KeyState === 'Enabled' &&
    metadata.KeyUsage === 'ENCRYPT_DECRYPT' &&
    metadata.KeySpec === 'SYMMETRIC_DEFAULT'
  );
}

/**
 * The enabled symmetric encryption keys, with their aliases. ListKeys also lists keys that are
 * disabled or pending deletion, so each key is described.
 */
export async function listKmsKeys(context: RdsContext): Promise<KmsKeyDto[]> {
  // KMS makes an AWS managed key when its alias is first named, and lists it only from then on
  await context.kms().send(new DescribeKeyCommand({ KeyId: 'alias/aws/rds' }));
  const aliasesByKey = new Map<string, string[]>();
  for await (const page of paginateListAliases({ client: context.kms() }, {})) {
    for (const alias of page.Aliases ?? []) {
      if (!alias.TargetKeyId || !alias.AliasName) continue;
      aliasesByKey.set(alias.TargetKeyId, [
        ...(aliasesByKey.get(alias.TargetKeyId) ?? []),
        alias.AliasName,
      ]);
    }
  }
  const keyIds: string[] = [];
  for await (const page of paginateListKeys({ client: context.kms() }, {})) {
    for (const key of page.Keys ?? []) if (key.KeyId) keyIds.push(key.KeyId);
  }
  const described = await Promise.all(
    keyIds.map((keyId) => context.kms().send(new DescribeKeyCommand({ KeyId: keyId }))),
  );
  return described
    .flatMap((result) => (result.KeyMetadata ? [result.KeyMetadata] : []))
    .filter(isUsableEncryptionKey)
    .map((metadata) => toKmsKeyDto(metadata, aliasesByKey.get(metadata.KeyId ?? '') ?? []));
}

async function assertAliasFree(context: RdsContext, aliasName: string): Promise<void> {
  for await (const page of paginateListAliases({ client: context.kms() }, {})) {
    if (page.Aliases?.some((alias) => alias.AliasName === aliasName)) {
      throw Object.assign(new Error(`An alias with the name ${aliasName} already exists.`), {
        name: 'AlreadyExistsException',
        $metadata: { httpStatusCode: 400 },
      });
    }
  }
}

/**
 * A symmetric customer managed key, with an alias when one is given ("alias/" optional). The
 * alias is checked first, so a taken name fails before a key exists that nobody asked for.
 */
export async function createKmsKey(
  context: RdsContext,
  input: { alias?: string; description?: string },
): Promise<KmsKeyDto> {
  const aliasName = input.alias && `alias/${input.alias.replace(/^alias\//, '')}`;
  if (aliasName) await assertAliasFree(context, aliasName);
  const created = await context.kms().send(
    new CreateKeyCommand({
      Description: input.description ?? 'Created by Playground for Amazon RDS',
      KeyUsage: 'ENCRYPT_DECRYPT',
      KeySpec: 'SYMMETRIC_DEFAULT',
    }),
  );
  const metadata: KeyMetadata = created.KeyMetadata ?? { KeyId: '' };
  const aliases: string[] = [];
  if (aliasName) {
    await context
      .kms()
      .send(new CreateAliasCommand({ AliasName: aliasName, TargetKeyId: metadata.KeyId }));
    aliases.push(aliasName);
  }
  return toKmsKeyDto(metadata, aliases);
}
