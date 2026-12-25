import {
  CreateStorageLensGroupCommand,
  DeleteStorageLensGroupCommand,
  GetStorageLensGroupCommand,
  UpdateStorageLensGroupCommand,
} from '@aws-sdk/client-s3-control';
import { assertLoadedState } from '../../shared/loaded-state.js';
import { getControlTags, setControlTags } from '../shared/control-tags.js';
import { hasErrorName, toOptionalS3Tags, type TagMap } from '../shared/s3-area-common.js';
import type { S3AreaContext } from '../shared/s3-area-context.js';
import type { TagsChange } from '../../shared/save-tags.js';
import { fromSdkFilter, toSdkFilter, type GroupFilter } from './group-filter.js';

const HTTP_CONFLICT = 409;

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
  const command = new CreateStorageLensGroupCommand({
    AccountId: await context.accountId(),
    StorageLensGroup: { Name: input.name, Filter: toSdkFilter(input.filter) },
    Tags: toOptionalS3Tags(input.tags),
  });
  await context
    .s3Control()
    .send(command)
    .catch((error: unknown) => {
      throw isNameTakenError(error) ? nameTaken(input.name, error) : error;
    });
}

/** S3 answers 400 for a taken name, with a message that names an API operation. */
function isNameTakenError(error: unknown): boolean {
  return (
    hasErrorName(error, 'InvalidRequestException') &&
    error instanceof Error &&
    error.message.includes('already exists')
  );
}

function nameTaken(name: string, cause: unknown): Error {
  return Object.assign(
    new Error(`A Storage Lens group named "${name}" already exists. Choose another name.`),
    { name: 'StorageLensGroupAlreadyExists', $metadata: { httpStatusCode: HTTP_CONFLICT }, cause },
  );
}

export async function updateStorageLensGroup(
  context: S3AreaContext,
  name: string,
  filter: GroupFilter,
  loaded?: GroupFilter,
): Promise<void> {
  if (loaded) {
    const current = await getGroupConfiguration(context, name);
    const subject = `The filter of the Storage Lens group "${name}"`;
    assertLoadedState(subject, loaded, fromSdkFilter(current.filter));
  }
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
  change: TagsChange,
): Promise<void> {
  const { arn } = await getGroupConfiguration(context, name);
  await setControlTags(context, arn, change);
}
