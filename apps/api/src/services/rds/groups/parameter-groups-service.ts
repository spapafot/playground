import {
  type ApplyMethod,
  CopyDBClusterParameterGroupCommand,
  CopyDBParameterGroupCommand,
  CreateDBClusterParameterGroupCommand,
  CreateDBParameterGroupCommand,
  type DBClusterParameterGroup,
  type DBParameterGroup,
  DeleteDBClusterParameterGroupCommand,
  DeleteDBParameterGroupCommand,
  DescribeDBClusterParameterGroupsCommand,
  DescribeDBParameterGroupsCommand,
  ModifyDBClusterParameterGroupCommand,
  ModifyDBParameterGroupCommand,
  paginateDescribeDBClusterParameterGroups,
  paginateDescribeDBClusterParameters,
  paginateDescribeDBParameterGroups,
  paginateDescribeDBParameters,
  type Parameter,
  ResetDBClusterParameterGroupCommand,
  ResetDBParameterGroupCommand,
} from '@aws-sdk/client-rds';
import { afterFinalStep } from '../../shared/reported-rollback.js';
import type { RdsContext } from '../rds-context.js';
import { chunk, engineOfFamily, GROUPS_MAX_RECORDS, notFound } from './groups-common.js';

/** DB parameter groups ("instance") and DB cluster parameter groups ("cluster"). */
export type ParameterGroupKind = 'instance' | 'cluster';

// The emulator, like AWS, refuses more than 20 parameters in one Modify call
const MAX_PARAMETERS_PER_MODIFY = 20;
const DEFAULT_GROUP_PREFIX = 'default.';

export interface ParameterGroupDto {
  name: string;
  arn: string;
  family: string;
  description: string;
  kind: ParameterGroupKind;
  /** Seeded per family; the emulator refuses to modify, reset or copy one. */
  isDefault: boolean;
}

export interface ParameterDto {
  name: string;
  /** Null when the parameter has no value; some hold a formula ("{DBInstanceClassMemory*3/4}"). */
  value: string | null;
  description: string | null;
  /** "engine-default", "system" or "user". */
  source: string | null;
  /** "dynamic" or "static". */
  applyType: string | null;
  dataType: string | null;
  /** A list ("0,1") or a range ("1-65535"). */
  allowedValues: string | null;
  isModifiable: boolean;
  applyMethod: string | null;
  minimumEngineVersion: string | null;
}

export interface ParameterGroupInput {
  name: string;
  family: string;
  description: string;
}

export interface ParameterChange {
  name: string;
  value: string;
  applyMethod: ApplyMethod;
}

export function isDefaultParameterGroupName(name: string): boolean {
  return name.startsWith(DEFAULT_GROUP_PREFIX);
}

function toParameterGroupDto(
  kind: ParameterGroupKind,
  name: string | undefined,
  arn: string | undefined,
  group: DBParameterGroup | DBClusterParameterGroup,
): ParameterGroupDto {
  const groupName = name ?? '';
  return {
    name: groupName,
    arn: arn ?? '',
    family: group.DBParameterGroupFamily ?? '',
    description: group.Description ?? '',
    kind,
    isDefault: isDefaultParameterGroupName(groupName),
  };
}

export function toDbParameterGroupDto(group: DBParameterGroup): ParameterGroupDto {
  return toParameterGroupDto(
    'instance',
    group.DBParameterGroupName,
    group.DBParameterGroupArn,
    group,
  );
}

export function toDbClusterParameterGroupDto(group: DBClusterParameterGroup): ParameterGroupDto {
  return toParameterGroupDto(
    'cluster',
    group.DBClusterParameterGroupName,
    group.DBClusterParameterGroupArn,
    group,
  );
}

export function toParameterDto(parameter: Parameter): ParameterDto {
  return {
    name: parameter.ParameterName ?? '',
    value: parameter.ParameterValue ?? null,
    description: parameter.Description ?? null,
    source: parameter.Source ?? null,
    applyType: parameter.ApplyType ?? null,
    dataType: parameter.DataType ?? null,
    allowedValues: parameter.AllowedValues ?? null,
    isModifiable: parameter.IsModifiable ?? false,
    applyMethod: parameter.ApplyMethod ?? null,
    minimumEngineVersion: parameter.MinimumEngineVersion ?? null,
  };
}

/**
 * The groups of one kind. Default groups of families Playground does not offer (docdb,
 * neptune, Oracle, SQL Server, Db2) are dropped; custom groups of any family are kept.
 */
export async function listParameterGroups(
  context: RdsContext,
  kind: ParameterGroupKind,
): Promise<ParameterGroupDto[]> {
  const groups: ParameterGroupDto[] = [];
  if (kind === 'instance') {
    const pages = paginateDescribeDBParameterGroups(
      { client: context.rds() },
      { MaxRecords: GROUPS_MAX_RECORDS },
    );
    for await (const page of pages) {
      groups.push(...(page.DBParameterGroups ?? []).map(toDbParameterGroupDto));
    }
  } else {
    const pages = paginateDescribeDBClusterParameterGroups(
      { client: context.rds() },
      { MaxRecords: GROUPS_MAX_RECORDS },
    );
    for await (const page of pages) {
      groups.push(...(page.DBClusterParameterGroups ?? []).map(toDbClusterParameterGroupDto));
    }
  }
  return groups.filter((group) => !group.isDefault || engineOfFamily(group.family) !== null);
}

/** Throws DBParameterGroupNotFoundFault (404) for a missing group. */
export async function getParameterGroup(
  context: RdsContext,
  kind: ParameterGroupKind,
  name: string,
): Promise<ParameterGroupDto> {
  if (kind === 'instance') {
    const result = await context
      .rds()
      .send(new DescribeDBParameterGroupsCommand({ DBParameterGroupName: name }));
    const group = result.DBParameterGroups?.[0];
    if (!group)
      throw notFound('DBParameterGroupNotFoundFault', `DBParameterGroup ${name} not found.`);
    return toDbParameterGroupDto(group);
  }
  const result = await context
    .rds()
    .send(new DescribeDBClusterParameterGroupsCommand({ DBClusterParameterGroupName: name }));
  const group = result.DBClusterParameterGroups?.[0];
  if (!group) {
    throw notFound('DBParameterGroupNotFoundFault', `DBClusterParameterGroup ${name} not found.`);
  }
  return toDbClusterParameterGroupDto(group);
}

/** Every parameter of the group, all pages (the emulator's catalogs run to 2-80 rows). */
export async function listParameters(
  context: RdsContext,
  kind: ParameterGroupKind,
  name: string,
): Promise<ParameterDto[]> {
  const parameters: ParameterDto[] = [];
  if (kind === 'instance') {
    const pages = paginateDescribeDBParameters(
      { client: context.rds() },
      { DBParameterGroupName: name, MaxRecords: GROUPS_MAX_RECORDS },
    );
    for await (const page of pages) parameters.push(...(page.Parameters ?? []).map(toParameterDto));
  } else {
    const pages = paginateDescribeDBClusterParameters(
      { client: context.rds() },
      { DBClusterParameterGroupName: name, MaxRecords: GROUPS_MAX_RECORDS },
    );
    for await (const page of pages) parameters.push(...(page.Parameters ?? []).map(toParameterDto));
  }
  return parameters;
}

export async function createParameterGroup(
  context: RdsContext,
  kind: ParameterGroupKind,
  input: ParameterGroupInput,
): Promise<ParameterGroupDto> {
  if (kind === 'instance') {
    const result = await context.rds().send(
      new CreateDBParameterGroupCommand({
        DBParameterGroupName: input.name,
        DBParameterGroupFamily: input.family,
        Description: input.description,
      }),
    );
    return toDbParameterGroupDto(result.DBParameterGroup ?? {});
  }
  const result = await context.rds().send(
    new CreateDBClusterParameterGroupCommand({
      DBClusterParameterGroupName: input.name,
      DBParameterGroupFamily: input.family,
      Description: input.description,
    }),
  );
  return toDbClusterParameterGroupDto(result.DBClusterParameterGroup ?? {});
}

/** A new custom group with the source's parameters; the emulator refuses a default source. */
export async function copyParameterGroup(
  context: RdsContext,
  kind: ParameterGroupKind,
  sourceName: string,
  target: { name: string; description: string },
): Promise<ParameterGroupDto> {
  if (kind === 'instance') {
    const result = await context.rds().send(
      new CopyDBParameterGroupCommand({
        SourceDBParameterGroupIdentifier: sourceName,
        TargetDBParameterGroupIdentifier: target.name,
        TargetDBParameterGroupDescription: target.description,
      }),
    );
    return toDbParameterGroupDto(result.DBParameterGroup ?? {});
  }
  const result = await context.rds().send(
    new CopyDBClusterParameterGroupCommand({
      SourceDBClusterParameterGroupIdentifier: sourceName,
      TargetDBClusterParameterGroupIdentifier: target.name,
      TargetDBClusterParameterGroupDescription: target.description,
    }),
  );
  return toDbClusterParameterGroupDto(result.DBClusterParameterGroup ?? {});
}

/**
 * Sends the changes in calls of at most 20. A failed call leaves the earlier ones applied, and then
 * the error says how many.
 */
export async function modifyParameters(
  context: RdsContext,
  kind: ParameterGroupKind,
  name: string,
  changes: readonly ParameterChange[],
): Promise<void> {
  async function sendBatch(batch: readonly ParameterChange[]): Promise<void> {
    const Parameters = batch.map((change) => ({
      ParameterName: change.name,
      ParameterValue: change.value,
      ApplyMethod: change.applyMethod,
    }));
    if (kind === 'instance') {
      await context
        .rds()
        .send(new ModifyDBParameterGroupCommand({ DBParameterGroupName: name, Parameters }));
    } else {
      await context.rds().send(
        new ModifyDBClusterParameterGroupCommand({
          DBClusterParameterGroupName: name,
          Parameters,
        }),
      );
    }
  }

  let savedCount = 0;
  for (const batch of chunk(changes, MAX_PARAMETERS_PER_MODIFY)) {
    await (savedCount === 0
      ? sendBatch(batch)
      : afterFinalStep(`${savedCount} of the ${changes.length} parameters were saved.`, () =>
          sendBatch(batch),
        ));
    savedCount += batch.length;
  }
}

/** Resets the named parameters to their defaults, or every parameter when none are named. */
export async function resetParameters(
  context: RdsContext,
  kind: ParameterGroupKind,
  name: string,
  parameterNames: readonly string[],
): Promise<void> {
  async function sendReset(batch: readonly string[] | null): Promise<void> {
    const input = {
      ResetAllParameters: batch === null,
      Parameters: batch?.map((parameterName) => ({ ParameterName: parameterName })),
    };
    if (kind === 'instance') {
      await context
        .rds()
        .send(new ResetDBParameterGroupCommand({ DBParameterGroupName: name, ...input }));
    } else {
      await context
        .rds()
        .send(
          new ResetDBClusterParameterGroupCommand({ DBClusterParameterGroupName: name, ...input }),
        );
    }
  }

  if (parameterNames.length === 0) {
    await sendReset(null);
    return;
  }
  for (const batch of chunk(parameterNames, MAX_PARAMETERS_PER_MODIFY)) await sendReset(batch);
}

/** A group in use answers InvalidDBParameterGroupStateFault (409). */
export async function deleteParameterGroup(
  context: RdsContext,
  kind: ParameterGroupKind,
  name: string,
): Promise<void> {
  if (kind === 'instance') {
    await context.rds().send(new DeleteDBParameterGroupCommand({ DBParameterGroupName: name }));
  } else {
    await context
      .rds()
      .send(new DeleteDBClusterParameterGroupCommand({ DBClusterParameterGroupName: name }));
  }
}
