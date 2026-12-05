import {
  CopyOptionGroupCommand,
  CreateOptionGroupCommand,
  DeleteOptionGroupCommand,
  DescribeOptionGroupsCommand,
  ModifyOptionGroupCommand,
  type OptionGroup,
  paginateDescribeOptionGroups,
} from '@aws-sdk/client-rds';
import type { RdsContext } from '../rds-context.js';
import { isServedEngine, toIsoString } from '../shared/rds-dtos.js';
import { GROUPS_MAX_RECORDS, notFound } from './groups-common.js';

const DEFAULT_GROUP_PREFIX = 'default:';

export interface OptionSettingDto {
  name: string;
  value: string | null;
  description: string | null;
  isModifiable: boolean;
}

export interface OptionDto {
  name: string;
  description: string | null;
  persistent: boolean;
  permanent: boolean;
  port: number | null;
  version: string | null;
  settings: OptionSettingDto[];
}

export interface OptionGroupDto {
  name: string;
  arn: string;
  description: string;
  engine: string;
  majorEngineVersion: string;
  /** Seeded per engine and major version (`default:mysql-8-0`). */
  isDefault: boolean;
  options: OptionDto[];
  /** Set on a copy: the source group's name and when it was copied. */
  copiedFrom: string | null;
  copyTime: string | null;
}

export interface OptionGroupInput {
  name: string;
  description: string;
  engine: string;
  majorEngineVersion: string;
}

export function isDefaultOptionGroupName(name: string): boolean {
  return name.startsWith(DEFAULT_GROUP_PREFIX);
}

export function toOptionGroupDto(group: OptionGroup): OptionGroupDto {
  const name = group.OptionGroupName ?? '';
  return {
    name,
    arn: group.OptionGroupArn ?? '',
    description: group.OptionGroupDescription ?? '',
    engine: group.EngineName ?? '',
    majorEngineVersion: group.MajorEngineVersion ?? '',
    isDefault: isDefaultOptionGroupName(name),
    options: (group.Options ?? []).map((option) => ({
      name: option.OptionName ?? '',
      description: option.OptionDescription ?? null,
      persistent: option.Persistent ?? false,
      permanent: option.Permanent ?? false,
      port: option.Port ?? null,
      version: option.OptionVersion ?? null,
      settings: (option.OptionSettings ?? []).map((setting) => ({
        name: setting.Name ?? '',
        value: setting.Value ?? null,
        description: setting.Description ?? null,
        isModifiable: setting.IsModifiable ?? false,
      })),
    })),
    copiedFrom: group.SourceOptionGroup ?? null,
    copyTime: toIsoString(group.CopyTimestamp),
  };
}

/**
 * Every option group except the seeded defaults of engines Playground does not offer
 * (Oracle, SQL Server, Db2); custom groups of any engine are kept.
 */
export async function listOptionGroups(context: RdsContext): Promise<OptionGroupDto[]> {
  const groups: OptionGroupDto[] = [];
  const pages = paginateDescribeOptionGroups(
    { client: context.rds() },
    { MaxRecords: GROUPS_MAX_RECORDS },
  );
  for await (const page of pages) {
    groups.push(...(page.OptionGroupsList ?? []).map(toOptionGroupDto));
  }
  return groups.filter((group) => !group.isDefault || isServedEngine(group.engine));
}

/** Throws OptionGroupNotFoundFault (404) for a missing group. */
export async function getOptionGroup(context: RdsContext, name: string): Promise<OptionGroupDto> {
  const result = await context
    .rds()
    .send(new DescribeOptionGroupsCommand({ OptionGroupName: name }));
  const group = result.OptionGroupsList?.[0];
  if (!group) throw notFound('OptionGroupNotFoundFault', `Option group ${name} not found.`);
  return toOptionGroupDto(group);
}

export async function createOptionGroup(
  context: RdsContext,
  input: OptionGroupInput,
): Promise<OptionGroupDto> {
  const result = await context.rds().send(
    new CreateOptionGroupCommand({
      OptionGroupName: input.name,
      OptionGroupDescription: input.description,
      EngineName: input.engine,
      MajorEngineVersion: input.majorEngineVersion,
    }),
  );
  return toOptionGroupDto(result.OptionGroup ?? {});
}

export async function copyOptionGroup(
  context: RdsContext,
  sourceName: string,
  target: { name: string; description: string },
): Promise<OptionGroupDto> {
  const result = await context.rds().send(
    new CopyOptionGroupCommand({
      SourceOptionGroupIdentifier: sourceName,
      TargetOptionGroupIdentifier: target.name,
      TargetOptionGroupDescription: target.description,
    }),
  );
  return toOptionGroupDto(result.OptionGroup ?? {});
}

/** ModifyOptionGroup OptionsToRemove; the emulator ignores names the group does not have. */
export async function removeOptions(
  context: RdsContext,
  name: string,
  optionNames: string[],
  applyImmediately: boolean,
): Promise<OptionGroupDto> {
  const result = await context.rds().send(
    new ModifyOptionGroupCommand({
      OptionGroupName: name,
      OptionsToRemove: optionNames,
      ApplyImmediately: applyImmediately,
    }),
  );
  return toOptionGroupDto(result.OptionGroup ?? {});
}

/** A group in use answers InvalidOptionGroupStateFault (409). */
export async function deleteOptionGroup(context: RdsContext, name: string): Promise<void> {
  await context.rds().send(new DeleteOptionGroupCommand({ OptionGroupName: name }));
}
