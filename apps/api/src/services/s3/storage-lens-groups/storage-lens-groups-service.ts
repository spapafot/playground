import {
  CreateStorageLensGroupCommand,
  DeleteStorageLensGroupCommand,
  GetStorageLensGroupCommand,
  UpdateStorageLensGroupCommand,
} from '@aws-sdk/client-s3-control';
import { getControlTags, setControlTags } from '../shared/control-tags.js';
import { toOptionalS3Tags, type TagMap } from '../shared/s3-area-common.js';
import type { S3AreaContext } from '../shared/s3-area-context.js';
import { fromSdkFilter, toSdkFilter, type GroupFilter } from './group-filter.js';

export interface StorageLensGroup {
  name: string;
  arn: string;
  filter: GroupFilter;
  tags: TagMap;
}

async function getGroupConfiguration(context: S3AreaContext, name: string) {
  const response = await context
    .s3Control()
    .send(new GetStorageLensGroupCommand({ AccountId: await context.accountId(), Name: name }));
  const group = response.StorageLensGroup;
  if (!group?.StorageLensGroupArn) {
    throw new Error(`The emulator returned no Storage Lens group for "${name}".`);
  }
  return { arn: group.StorageLensGroupArn, filter: group.Filter };
}

export async function getStorageLensGroup(
  context: S3AreaContext,
  name: string,
): Promise<StorageLensGroup> {
  const { arn, filter } = await getGroupConfiguration(context, name);
  return { name, arn, filter: fromSdkFilter(filter), tags: await getControlTags(context, arn) };
}

export async function createStorageLensGroup(
  context: S3AreaContext,
  input: { name: string; filter: GroupFilter; tags?: TagMap },
): Promise<void> {
  await context.s3Control().send(
    new CreateStorageLensGroupCommand({
      AccountId: await context.accountId(),
      StorageLensGroup: { Name: input.name, Filter: toSdkFilter(input.filter) },
      Tags: toOptionalS3Tags(input.tags),
    }),
  );
}

export async function updateStorageLensGroup(
  context: S3AreaContext,
  name: string,
  filter: GroupFilter,
): Promise<void> {
  await context.s3Control().send(
    new UpdateStorageLensGroupCommand({
      AccountId: await context.accountId(),
      Name: name,
      StorageLensGroup: { Name: name, Filter: toSdkFilter(filter) },
    }),
  );
}

export async function deleteStorageLensGroup(context: S3AreaContext, name: string): Promise<void> {
  await context
    .s3Control()
    .send(new DeleteStorageLensGroupCommand({ AccountId: await context.accountId(), Name: name }));
}

export async function setStorageLensGroupTags(
  context: S3AreaContext,
  name: string,
  tags: TagMap,
): Promise<void> {
  const { arn } = await getGroupConfiguration(context, name);
  await setControlTags(context, arn, tags);
}
