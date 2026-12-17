import { DeleteRoleCommand, DeleteRolePolicyCommand } from '@aws-sdk/client-iam';
import { createServiceRole, type PermissionStatement } from '../../shared/service-role.js';
import { toBucketArn } from '../s3-common.js';
import type { S3Context } from '../s3-context.js';
import type { ReplicationRole, ReplicationRuleInput } from './replication-schemas.js';

const SERVICE_PRINCIPAL = 's3.amazonaws.com';
const POLICY_NAME = 's3-replication';

async function buildStatements(
  context: S3Context,
  bucket: string,
  rule: ReplicationRuleInput,
): Promise<PermissionStatement[]> {
  const statements: PermissionStatement[] = [
    {
      Effect: 'Allow',
      Action: ['s3:GetReplicationConfiguration', 's3:ListBucket'],
      Resource: toBucketArn(bucket),
    },
    {
      Effect: 'Allow',
      Action: [
        's3:GetObjectVersionForReplication',
        's3:GetObjectVersionAcl',
        's3:GetObjectVersionTagging',
        's3:GetObjectRetention',
        's3:GetObjectLegalHold',
      ],
      Resource: `${toBucketArn(bucket)}/*`,
    },
    {
      Effect: 'Allow',
      Action: ['s3:ReplicateObject', 's3:ReplicateDelete', 's3:ReplicateTags'],
      Resource: `${toBucketArn(rule.destinationBucket)}/*`,
    },
  ];
  if (rule.replicaKmsKeyId !== null) {
    // The objects in the bucket can be encrypted with any key of the account
    statements.push({
      Effect: 'Allow',
      Action: ['kms:Decrypt', 'kms:Encrypt'],
      Resource: `arn:aws:kms:${context.region}:${await context.getAccountId()}:key/*`,
    });
  }
  return statements;
}

async function deleteNewRole(context: S3Context, roleName: string): Promise<void> {
  const iam = context.iam();
  await iam.send(new DeleteRolePolicyCommand({ RoleName: roleName, PolicyName: POLICY_NAME }));
  await iam.send(new DeleteRoleCommand({ RoleName: roleName }));
}

/**
 * Runs save with the ARN of the chosen role. A new role gets the permissions the rule needs, and
 * is deleted again when the save fails, so that a second try can use the same name.
 */
export async function withReplicationRole(
  context: S3Context,
  bucket: string,
  rule: ReplicationRuleInput,
  role: ReplicationRole,
  save: (roleArn: string) => Promise<void>,
): Promise<void> {
  if (role.mode === 'existing') {
    await save(role.roleArn);
    return;
  }
  const { arn } = await createServiceRole(context.iam(), {
    roleName: role.roleName,
    servicePrincipal: SERVICE_PRINCIPAL,
    description: `Lets Amazon S3 replicate objects of the bucket ${bucket}`,
    policyName: POLICY_NAME,
    statements: await buildStatements(context, bucket, rule),
  });
  try {
    await save(arn);
  } catch (error) {
    await deleteNewRole(context, role.roleName).catch(() => undefined);
    throw error;
  }
}
