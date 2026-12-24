import {
  type CloudWatchLogsClient,
  CreateLookupTableCommand,
  DeleteLookupTableCommand,
  DescribeLookupTablesCommand,
  GetLookupTableCommand,
  type LookupTable as SdkLookupTable,
  UpdateLookupTableCommand,
} from '@aws-sdk/client-cloudwatch-logs';
import { assertNotChangedByBoth, mergeEdit } from '../../shared/merge-edit.js';
import { alreadyExistsError, notFoundError } from '../cloudwatch-errors.js';

export interface LookupTableSummary {
  name: string;
  arn: string;
  description: string;
  fields: string[];
  recordCount: number;
  sizeBytes: number;
  lastUpdatedTime: string | null;
}

export interface LookupTableDetail extends LookupTableSummary {
  /** The CSV content, header row first. */
  tableBody: string;
}

export interface LookupTableInput {
  description: string;
  tableBody: string;
}

function toIsoTime(epochMilliseconds: number | undefined): string | null {
  return epochMilliseconds === undefined ? null : new Date(epochMilliseconds).toISOString();
}

export function toLookupTableSummary(table: SdkLookupTable): LookupTableSummary {
  return {
    name: table.lookupTableName ?? '',
    arn: table.lookupTableArn ?? '',
    description: table.description ?? '',
    fields: table.tableFields ?? [],
    recordCount: table.recordsCount ?? 0,
    sizeBytes: table.sizeBytes ?? 0,
    lastUpdatedTime: toIsoTime(table.lastUpdatedTime),
  };
}

/** Lookup tables: CSV data that the `lookup` command of a Logs Insights query joins on. */
export function createLookupTablesService(getClient: () => CloudWatchLogsClient) {
  async function listLookupTables(): Promise<LookupTableSummary[]> {
    const tables: LookupTableSummary[] = [];
    let nextToken: string | undefined;
    do {
      const page = await getClient().send(new DescribeLookupTablesCommand({ nextToken }));
      tables.push(...(page.lookupTables ?? []).map(toLookupTableSummary));
      nextToken = page.nextToken === nextToken ? undefined : page.nextToken;
    } while (nextToken);
    return tables.sort((first, second) => first.name.localeCompare(second.name));
  }

  async function findTable(name: string): Promise<LookupTableSummary> {
    const table = (await listLookupTables()).find((candidate) => candidate.name === name);
    if (!table) throw notFoundError(`The lookup table ${name} does not exist.`);
    return table;
  }

  async function getLookupTable(name: string): Promise<LookupTableDetail> {
    const table = await findTable(name);
    const response = await getClient().send(
      new GetLookupTableCommand({ lookupTableArn: table.arn }),
    );
    return { ...table, tableBody: response.tableBody ?? '' };
  }

  async function createLookupTable(
    name: string,
    input: LookupTableInput,
  ): Promise<LookupTableDetail> {
    if ((await listLookupTables()).some((table) => table.name === name)) {
      throw alreadyExistsError(`A lookup table named ${name} already exists.`);
    }
    await getClient().send(
      new CreateLookupTableCommand({
        lookupTableName: name,
        description: input.description || undefined,
        tableBody: input.tableBody,
      }),
    );
    return getLookupTable(name);
  }

  /**
   * UpdateLookupTable replaces the whole CSV content, and always needs it. Only the changes since
   * `loaded` are saved, and content that somebody else changed too is not replaced.
   */
  async function updateLookupTable(
    name: string,
    edited: LookupTableInput,
    loaded?: LookupTableInput,
  ): Promise<LookupTableDetail> {
    const { arn, description, tableBody } = await getLookupTable(name);
    const current = { description, tableBody };
    assertNotChangedByBoth(`The lookup table ${name}`, { current, edited, loaded }, ['tableBody']);
    const input = mergeEdit(current, edited, loaded);
    await getClient().send(
      new UpdateLookupTableCommand({
        lookupTableArn: arn,
        description: input.description,
        tableBody: input.tableBody,
      }),
    );
    return getLookupTable(name);
  }

  async function deleteLookupTable(name: string): Promise<void> {
    const table = await findTable(name);
    await getClient().send(new DeleteLookupTableCommand({ lookupTableArn: table.arn }));
  }

  return {
    listLookupTables,
    getLookupTable,
    createLookupTable,
    updateLookupTable,
    deleteLookupTable,
  };
}

export type LookupTablesService = ReturnType<typeof createLookupTablesService>;
