import {
  DeleteStorageLensConfigurationCommand,
  DeleteStorageLensConfigurationTaggingCommand,
  GetStorageLensConfigurationCommand,
  GetStorageLensConfigurationTaggingCommand,
  ListStorageLensConfigurationsCommand,
  PutStorageLensConfigurationCommand,
  PutStorageLensConfigurationTaggingCommand,
  type StorageLensConfiguration,
} from '@aws-sdk/client-s3-control';
import { assertLoadedState } from '../../shared/loaded-state.js';
import type { S3AreaContext } from '../shared/s3-area-context.js';
import {
  collectPages,
  fromS3Tags,
  hasErrorName,
  nullWhenMissing,
  toOptionalS3Tags,
  toS3Tags,
  type TagMap,
} from '../shared/s3-area-common.js';
import { applyTagsChange, type TagsChange } from '../../shared/save-tags.js';
import {
  readDashboardSettings,
  toStorageLensConfiguration,
  type DashboardSettings,
} from './dashboard-settings.js';

const HTTP_CONFLICT = 409;

export interface DashboardSummary {
  name: string;
  arn: string;
  homeRegion: string;
  isEnabled: boolean;
}

export interface Dashboard {
  name: string;
  arn: string;
  settings: DashboardSettings;
  tags: TagMap;
}

export async function listDashboards(context: S3AreaContext): Promise<DashboardSummary[]> {
  const AccountId = await context.accountId();
  const configurations = await collectPages(async (NextToken) => {
    const page = await context
      .s3Control()
      .send(new ListStorageLensConfigurationsCommand({ AccountId, NextToken }));
    return { items: page.StorageLensConfigurationList, nextToken: page.NextToken };
  });
  return configurations.map((configuration) => ({
    name: configuration.Id ?? '',
    arn: configuration.StorageLensArn ?? '',
    homeRegion: configuration.HomeRegion ?? '',
    isEnabled: configuration.IsEnabled ?? false,
  }));
}

async function getConfiguration(
  context: S3AreaContext,
  name: string,
): Promise<StorageLensConfiguration> {
  const response = await context.s3Control().send(
    new GetStorageLensConfigurationCommand({
      AccountId: await context.accountId(),
      ConfigId: name,
    }),
  );
  if (!response.StorageLensConfiguration) {
    throw new Error(`The emulator returned no configuration for "${name}".`);
  }
  return response.StorageLensConfiguration;
}

async function getDashboardTags(context: S3AreaContext, name: string): Promise<TagMap> {
  const response = await context.s3Control().send(
    new GetStorageLensConfigurationTaggingCommand({
      AccountId: await context.accountId(),
      ConfigId: name,
    }),
  );
  return fromS3Tags(response.Tags);
}

export async function getDashboard(context: S3AreaContext, name: string): Promise<Dashboard> {
  const [configuration, tags] = await Promise.all([
    getConfiguration(context, name),
    getDashboardTags(context, name),
  ]);
  return {
    name,
    arn: configuration.StorageLensArn ?? '',
    settings: readDashboardSettings(configuration),
    tags,
  };
}

/** PutStorageLensConfiguration would replace a dashboard of the same name without a word. */
async function assertNameIsFree(context: S3AreaContext, name: string): Promise<void> {
  const existing = await nullWhenMissing(
    () => getConfiguration(context, name),
    (error) => hasErrorName(error, 'NoSuchConfiguration'),
  );
  if (!existing) return;
  throw Object.assign(new Error(`A dashboard with the name "${name}" already exists.`), {
    name: 'ConfigurationAlreadyExists',
    $metadata: { httpStatusCode: HTTP_CONFLICT },
  });
}

export async function createDashboard(
  context: S3AreaContext,
  input: { name: string; settings: DashboardSettings; tags?: TagMap },
): Promise<void> {
  await assertNameIsFree(context, input.name);
  const AccountId = await context.accountId();
  await context.s3Control().send(
    new PutStorageLensConfigurationCommand({
      AccountId,
      ConfigId: input.name,
      StorageLensConfiguration: toStorageLensConfiguration(input.settings, {
        id: input.name,
        accountId: AccountId,
        region: context.region,
      }),
      Tags: toOptionalS3Tags(input.tags),
    }),
  );
}

export async function updateDashboard(
  context: S3AreaContext,
  name: string,
  settings: DashboardSettings,
  loaded?: DashboardSettings,
): Promise<void> {
  const AccountId = await context.accountId();
  const [existing, tags] = await Promise.all([
    getConfiguration(context, name),
    getDashboardTags(context, name),
  ]);
  assertLoadedState(`The dashboard "${name}"`, loaded, readDashboardSettings(existing));
  await context.s3Control().send(
    new PutStorageLensConfigurationCommand({
      AccountId,
      ConfigId: name,
      StorageLensConfiguration: toStorageLensConfiguration(settings, {
        id: name,
        accountId: AccountId,
        region: context.region,
        existing,
      }),
      // The call replaces the whole dashboard, so its tags go along
      Tags: toOptionalS3Tags(tags),
    }),
  );
}

export async function setDashboardTags(
  context: S3AreaContext,
  name: string,
  change: TagsChange,
): Promise<void> {
  const target = { AccountId: await context.accountId(), ConfigId: name };
  // The call replaces every tag, so the ones of others go with it
  const tags = applyTagsChange(await getDashboardTags(context, name), change);
  const client = context.s3Control();
  if (Object.keys(tags).length === 0) {
    await client.send(new DeleteStorageLensConfigurationTaggingCommand(target));
    return;
  }
  await client.send(
    new PutStorageLensConfigurationTaggingCommand({ ...target, Tags: toS3Tags(tags) }),
  );
}

export async function deleteDashboard(context: S3AreaContext, name: string): Promise<void> {
  await context.s3Control().send(
    new DeleteStorageLensConfigurationCommand({
      AccountId: await context.accountId(),
      ConfigId: name,
    }),
  );
}
