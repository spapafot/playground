import {
  CreateAccessGrantsInstanceCommand,
  DeleteAccessGrantsInstanceCommand,
  DeleteAccessGrantsInstanceResourcePolicyCommand,
  GetAccessGrantsInstanceCommand,
  GetAccessGrantsInstanceResourcePolicyCommand,
  PutAccessGrantsInstanceResourcePolicyCommand,
} from '@aws-sdk/client-s3-control';
import { getControlTags, setControlTags } from '../shared/control-tags.js';
import {
  assertPolicyUnchanged,
  hasErrorName,
  nullWhenMissing,
  toIso,
  toOptionalS3Tags,
  type TagMap,
} from '../shared/s3-area-common.js';
import type { S3AreaContext } from '../shared/s3-area-context.js';
import type { TagsChange } from '../../shared/save-tags.js';

const NO_INSTANCE_ERROR = 'AccessGrantsInstanceNotExistsError';
const NO_POLICY_ERROR = 'AccessGrantsInstanceResourcePolicyNotExists';

export interface AccessGrantsInstance {
  id: string;
  arn: string;
  creationDate: string | null;
  /** The resource policy as JSON text, or null when there is none. */
  policy: string | null;
  tags: TagMap;
}

async function getInstancePolicy(context: S3AreaContext): Promise<string | null> {
  const AccountId = await context.accountId();
  return nullWhenMissing(
    async () => {
      const response = await context
        .s3Control()
        .send(new GetAccessGrantsInstanceResourcePolicyCommand({ AccountId }));
      return response.Policy ?? null;
    },
    (error) => hasErrorName(error, NO_POLICY_ERROR),
  );
}

/** The account has at most one instance in a Region. Null when there is none yet. */
export async function getAccessGrantsInstance(
  context: S3AreaContext,
): Promise<AccessGrantsInstance | null> {
  const AccountId = await context.accountId();
  const instance = await nullWhenMissing(
    () => context.s3Control().send(new GetAccessGrantsInstanceCommand({ AccountId })),
    (error) => hasErrorName(error, NO_INSTANCE_ERROR),
  );
  if (!instance) return null;
  const arn = instance.AccessGrantsInstanceArn ?? '';
  const [policy, tags] = await Promise.all([
    getInstancePolicy(context),
    getControlTags(context, arn),
  ]);
  return {
    id: instance.AccessGrantsInstanceId ?? '',
    arn,
    creationDate: toIso(instance.CreatedAt),
    policy,
    tags,
  };
}

export async function createAccessGrantsInstance(
  context: S3AreaContext,
  tags?: TagMap,
): Promise<AccessGrantsInstance | null> {
  await context.s3Control().send(
    new CreateAccessGrantsInstanceCommand({
      AccountId: await context.accountId(),
      Tags: toOptionalS3Tags(tags),
    }),
  );
  return getAccessGrantsInstance(context);
}

export async function deleteAccessGrantsInstance(context: S3AreaContext): Promise<void> {
  const AccountId = await context.accountId();
  await context.s3Control().send(new DeleteAccessGrantsInstanceCommand({ AccountId }));
}

export async function putInstancePolicy(
  context: S3AreaContext,
  policy: string,
  loaded?: string | null,
): Promise<void> {
  await assertPolicyUnchanged('The policy of the S3 Access Grants instance', loaded, () =>
    getInstancePolicy(context),
  );
  await context.s3Control().send(
    new PutAccessGrantsInstanceResourcePolicyCommand({
      AccountId: await context.accountId(),
      Policy: policy,
    }),
  );
}

export async function deleteInstancePolicy(context: S3AreaContext): Promise<void> {
  const AccountId = await context.accountId();
  await context
    .s3Control()
    .send(new DeleteAccessGrantsInstanceResourcePolicyCommand({ AccountId }));
}

export async function setInstanceTags(context: S3AreaContext, change: TagsChange): Promise<void> {
  const instance = await context
    .s3Control()
    .send(new GetAccessGrantsInstanceCommand({ AccountId: await context.accountId() }));
  await setControlTags(context, instance.AccessGrantsInstanceArn ?? '', change);
}
