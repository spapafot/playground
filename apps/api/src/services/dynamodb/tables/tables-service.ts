import {
  CreateTableCommand,
  DeleteTableCommand,
  DescribeContinuousBackupsCommand,
  DescribeTimeToLiveCommand,
  ScanCommand,
  TagResourceCommand,
  UntagResourceCommand,
  UpdateTableCommand,
  UpdateTimeToLiveCommand,
  paginateListTables,
  type Tag,
} from '@aws-sdk/client-dynamodb';
import { diffTags } from '../../shared/tags.js';
import { withRollback } from '../../shared/with-rollback.js';
import type { SdkItem } from '../attribute-codec.js';
import { describeTable, isErrorNamed, listTags, waitUntil } from '../dynamodb-common.js';
import type { DynamodbContext } from '../dynamodb-context.js';
import { readResourcePolicy } from '../policies/policies-service.js';
import { buildCreateTableCommandInput, type CreateTableInput } from './create-table-input.js';
import { assertUsableKey, encryptionTypeOf } from './table-encryption.js';
import {
  type TableDetail,
  type TableSummary,
  toTableDetail,
  toTableSummary,
} from './table-mappers.js';
import { buildTableUpdate, type UpdateTableInput } from './table-updates.js';

// The emulator, like AWS, shows tag changes after a few seconds (3 s when probed)
const TAG_VISIBILITY_TIMEOUT_MS = 10_000;
const TAG_VISIBILITY_POLL_MS = 500;

function toTags(tags: Record<string, string>): Tag[] {
  return Object.entries(tags).map(([key, value]) => ({ Key: key, Value: value }));
}

export function createTablesService(context: DynamodbContext) {
  const client = () => context.dynamodb();

  async function listTableNames(): Promise<string[]> {
    const names: string[] = [];
    for await (const page of paginateListTables({ client: client() }, {})) {
      names.push(...(page.TableNames ?? []));
    }
    return names;
  }

  async function countTables(): Promise<number> {
    return (await listTableNames()).length;
  }

  async function describeSummary(tableName: string): Promise<TableSummary | null> {
    try {
      const description = await describeTable(context, tableName);
      const tags = description.TableArn ? await listTags(context, description.TableArn) : {};
      return toTableSummary(description, tags);
    } catch (error) {
      // A table deleted between ListTables and DescribeTable is simply gone from the list
      if (isErrorNamed(error, 'ResourceNotFoundException')) return null;
      throw error;
    }
  }

  async function listTables(): Promise<TableSummary[]> {
    const summaries = await Promise.all((await listTableNames()).map(describeSummary));
    return summaries
      .filter((summary): summary is TableSummary => summary !== null)
      .sort((first, second) => first.name.localeCompare(second.name));
  }

  async function getTable(tableName: string): Promise<TableDetail> {
    const description = await describeTable(context, tableName);
    const tableArn = description.TableArn ?? '';
    const [timeToLive, tags, encryptionType, continuousBackups, policy] = await Promise.all([
      client().send(new DescribeTimeToLiveCommand({ TableName: tableName })),
      tableArn ? listTags(context, tableArn) : Promise.resolve({}),
      encryptionTypeOf(context, description),
      client().send(new DescribeContinuousBackupsCommand({ TableName: tableName })),
      tableArn ? readResourcePolicy(context, tableArn) : Promise.resolve({ policy: null }),
    ]);
    return toTableDetail(description, {
      timeToLive: timeToLive.TimeToLiveDescription,
      tags,
      encryptionType,
      continuousBackups: continuousBackups.ContinuousBackupsDescription,
      hasResourcePolicy: policy.policy !== null,
    });
  }

  async function createTable(input: CreateTableInput): Promise<void> {
    const commandInput = buildCreateTableCommandInput(input);
    await assertUsableKey(context, input.encryption);
    await client().send(new CreateTableCommand(commandInput));
  }

  async function updateTable(tableName: string, input: UpdateTableInput): Promise<void> {
    const description = await describeTable(context, tableName);
    await assertUsableKey(context, input.encryption);
    const currentEncryption = input.encryption
      ? await encryptionTypeOf(context, description)
      : undefined;
    const update = buildTableUpdate(description, input, currentEncryption);
    if (!update) return;
    await client().send(new UpdateTableCommand({ TableName: tableName, ...update }));
  }

  async function deleteTable(tableName: string): Promise<void> {
    await client().send(new DeleteTableCommand({ TableName: tableName }));
  }

  async function updateTimeToLive(
    tableName: string,
    input: { enabled: boolean; attributeName: string },
  ): Promise<void> {
    await client().send(
      new UpdateTimeToLiveCommand({
        TableName: tableName,
        TimeToLiveSpecification: { Enabled: input.enabled, AttributeName: input.attributeName },
      }),
    );
  }

  /**
   * Saves what changed between the tags that the page showed, `loaded`, and the edited ones, then
   * waits until the change is visible to later reads. Without `loaded` it replaces the tags.
   */
  async function setTags(
    tableName: string,
    tags: Record<string, string>,
    loaded?: Record<string, string>,
  ): Promise<void> {
    const { TableArn: tableArn } = await describeTable(context, tableName);
    if (!tableArn) throw new Error(`Table ${tableName} has no ARN.`);
    const current = await listTags(context, tableArn);
    const { removedKeys, changedTags } = diffTags(current, tags, loaded);
    const changed = toTags(changedTags);
    if (removedKeys.length === 0 && changed.length === 0) return;

    await withRollback(async (onFailure) => {
      if (removedKeys.length > 0) {
        await client().send(
          new UntagResourceCommand({ ResourceArn: tableArn, TagKeys: removedKeys }),
        );
        const removed = removedKeys.map((key) => ({ Key: key, Value: current[key] ?? '' }));
        onFailure(() =>
          client().send(new TagResourceCommand({ ResourceArn: tableArn, Tags: removed })),
        );
      }
      if (changed.length > 0) {
        await client().send(new TagResourceCommand({ ResourceArn: tableArn, Tags: changed }));
      }
    });

    await waitUntil(
      async () => {
        const visible = await listTags(context, tableArn);
        return (
          removedKeys.every((key) => !(key in visible)) &&
          changed.every(({ Key: key = '', Value: value }) => visible[key] === value)
        );
      },
      TAG_VISIBILITY_TIMEOUT_MS,
      TAG_VISIBILITY_POLL_MS,
    );
  }

  /** Counts every item with COUNT scans, unlike the ItemCount DynamoDB refreshes periodically. */
  async function countItems(tableName: string): Promise<number> {
    let count = 0;
    let exclusiveStartKey: SdkItem | undefined;
    do {
      const response = await client().send(
        new ScanCommand({
          TableName: tableName,
          Select: 'COUNT',
          ExclusiveStartKey: exclusiveStartKey,
        }),
      );
      count += response.Count ?? 0;
      exclusiveStartKey = response.LastEvaluatedKey;
    } while (exclusiveStartKey);
    return count;
  }

  return {
    countTables,
    listTables,
    getTable,
    createTable,
    updateTable,
    deleteTable,
    updateTimeToLive,
    setTags,
    countItems,
  };
}

export type TablesService = ReturnType<typeof createTablesService>;
