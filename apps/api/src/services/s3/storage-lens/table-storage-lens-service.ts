import {
  DeleteStorageLensConfigurationCommand,
  GetStorageLensConfigurationCommand,
  ListStorageLensConfigurationsCommand,
  PutStorageLensConfigurationCommand,
  type StorageLensConfiguration,
} from '@aws-sdk/client-s3tables';
import { assertLoadedState } from '../../shared/loaded-state.js';
import { collectPages, nullWhenMissing, type TagMap } from '../shared/s3-area-common.js';
import type { S3AreaContext } from '../shared/s3-area-context.js';
import type { TagsChange } from '../../shared/save-tags.js';
import {
  getTableTags,
  isNotFoundException,
  setTableTags,
} from '../table-buckets/table-buckets-service.js';
import {
  readTableDashboardSettings,
  toTableStorageLensConfiguration,
  type TableDashboardSettings,
} from './table-dashboard-settings.js';
import type { DashboardSummary } from './storage-lens-service.js';

const HTTP_CONFLICT = 409;

export interface TableDashboard {
  name: string;
  arn: string;
  settings: TableDashboardSettings;
  tags: TagMap;
}

async function dashboardArn(context: S3AreaContext, name: string): Promise<string> {
  return `arn:aws:s3tables:${context.region}:${await context.accountId()}:storage-lens/${name}`;
}

export async function listTableDashboards(context: S3AreaContext): Promise<DashboardSummary[]> {
  const configurations = await collectPages(async (nextToken) => {
    const page = await context
      .s3Tables()
      .send(new ListStorageLensConfigurationsCommand({ nextToken }));
    return { items: page.storageLensConfigurations, nextToken: page.nextToken };
  });
  return configurations.map((configuration) => ({
    name: configuration.id ?? '',
    arn: configuration.storageLensArn ?? '',
    homeRegion: configuration.homeRegion ?? '',
    isEnabled: configuration.isEnabled ?? false,
  }));
}

async function getConfiguration(
  context: S3AreaContext,
  name: string,
): Promise<StorageLensConfiguration> {
  const response = await context
    .s3Tables()
    .send(new GetStorageLensConfigurationCommand({ storageLensId: name }));
  if (!response.storageLensConfiguration) {
    throw new Error(`The emulator returned no configuration for "${name}".`);
  }
  return response.storageLensConfiguration;
}

export async function getTableDashboard(
  context: S3AreaContext,
  name: string,
): Promise<TableDashboard> {
  const configuration = await getConfiguration(context, name);
  const arn = configuration.storageLensArn ?? (await dashboardArn(context, name));
  return {
    name,
    arn,
    settings: readTableDashboardSettings(configuration),
    tags: await getTableTags(context, arn),
  };
}

/** PutStorageLensConfiguration would replace a dashboard of the same name without a word. */
async function assertNameIsFree(context: S3AreaContext, name: string): Promise<void> {
  const existing = await nullWhenMissing(
    () => getConfiguration(context, name),
    isNotFoundException,
  );
  if (!existing) return;
  throw Object.assign(new Error(`A dashboard with the name "${name}" already exists.`), {
    name: 'ConflictException',
    $metadata: { httpStatusCode: HTTP_CONFLICT },
  });
}

export async function createTableDashboard(
  context: S3AreaContext,
  input: { name: string; settings: TableDashboardSettings; tags?: TagMap },
): Promise<void> {
  await assertNameIsFree(context, input.name);
  const tags = input.tags ?? {};
  await context.s3Tables().send(
    new PutStorageLensConfigurationCommand({
      storageLensId: input.name,
      storageLensConfiguration: toTableStorageLensConfiguration(input.settings, {
        id: input.name,
        accountId: await context.accountId(),
        region: context.region,
      }),
      tags: Object.keys(tags).length > 0 ? tags : undefined,
    }),
  );
}

/** Sent without tags, the call keeps the dashboard's tags. */
export async function updateTableDashboard(
  context: S3AreaContext,
  name: string,
  settings: TableDashboardSettings,
  loaded?: TableDashboardSettings,
): Promise<void> {
  const existing = await getConfiguration(context, name);
  assertLoadedState(`The dashboard "${name}"`, loaded, readTableDashboardSettings(existing));
  await context.s3Tables().send(
    new PutStorageLensConfigurationCommand({
      storageLensId: name,
      storageLensConfiguration: toTableStorageLensConfiguration(settings, {
        id: name,
        accountId: await context.accountId(),
        region: context.region,
        existing,
      }),
    }),
  );
}

export async function setTableDashboardTags(
  context: S3AreaContext,
  name: string,
  change: TagsChange,
): Promise<void> {
  await setTableTags(context, await dashboardArn(context, name), change);
}

export async function deleteTableDashboard(context: S3AreaContext, name: string): Promise<void> {
  await context.s3Tables().send(new DeleteStorageLensConfigurationCommand({ storageLensId: name }));
}
