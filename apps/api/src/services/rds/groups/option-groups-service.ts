import {
  CopyOptionGroupCommand,
  CreateOptionGroupCommand,
  DeleteOptionGroupCommand,
  DescribeOptionGroupsCommand,
  ModifyOptionGroupCommand,
  type OptionConfiguration,
  type OptionGroup,
  type OptionGroupOption,
  paginateDescribeOptionGroupOptions,
  paginateDescribeOptionGroups,
} from '@aws-sdk/client-rds';
import { applyListEdit } from '../../shared/loaded-state.js';
import { assertNotChangedByBoth } from '../../shared/merge-edit.js';
import type { RdsContext } from '../rds-context.js';
import { isServedEngine, toIsoString } from '../shared/rds-dtos.js';
import { GROUPS_MAX_RECORDS, notFound } from './groups-common.js';

const DEFAULT_GROUP_PREFIX = 'default:';
const HTTP_CONFLICT = 409;
const LIST_SEPARATOR = ',';

export interface OptionSettingDto {
  name: string;
  /** The default value for a setting of an option that is not in the group yet. */
  value: string | null;
  defaultValue: string | null;
  description: string | null;
  /** A list ("CONNECT,QUERY") or a range ("0-100"); null when RDS names none. */
  allowedValues: string | null;
  isModifiable: boolean;
  /** Whether the value can hold several of the allowed values, separated by commas. */
  isCollection: boolean;
}

export interface OptionDto {
  name: string;
  description: string | null;
  persistent: boolean;
  permanent: boolean;
  port: number | null;
  securityGroupIds: string[];
  version: string | null;
  settings: OptionSettingDto[];
}

/** An option that RDS has for the engine and major version of an option group. */
export interface AvailableOptionDto {
  name: string;
  description: string | null;
  persistent: boolean;
  permanent: boolean;
  requiresPort: boolean;
  defaultPort: number | null;
  settings: OptionSettingDto[];
}

/** The values of an option. A request leaves out those that RDS keeps, or sets to the default. */
export interface OptionValues {
  port?: number;
  securityGroupIds?: string[];
  /** By setting name. */
  settings?: Record<string, string>;
}

export interface OptionAddition extends OptionValues {
  name: string;
  applyImmediately: boolean;
}

export interface OptionChange extends OptionValues {
  /** The values that the form was opened with, of the changed ones. */
  loaded?: {
    port?: number | null;
    securityGroupIds?: string[];
    settings?: Record<string, string | null>;
  };
  applyImmediately: boolean;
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
      securityGroupIds: (option.VpcSecurityGroupMemberships ?? []).flatMap(
        ({ VpcSecurityGroupId }) => VpcSecurityGroupId ?? [],
      ),
      version: option.OptionVersion ?? null,
      settings: (option.OptionSettings ?? []).map((setting) => ({
        name: setting.Name ?? '',
        value: setting.Value ?? null,
        defaultValue: setting.DefaultValue ?? null,
        description: setting.Description ?? null,
        allowedValues: setting.AllowedValues ?? null,
        isModifiable: setting.IsModifiable ?? false,
        isCollection: setting.IsCollection ?? false,
      })),
    })),
    copiedFrom: group.SourceOptionGroup ?? null,
    copyTime: toIsoString(group.CopyTimestamp),
  };
}

function toAvailableOptionDto(option: OptionGroupOption): AvailableOptionDto {
  return {
    name: option.Name ?? '',
    description: option.Description ?? null,
    persistent: option.Persistent ?? false,
    permanent: option.Permanent ?? false,
    requiresPort: option.PortRequired ?? false,
    defaultPort: option.DefaultPort ?? null,
    settings: (option.OptionGroupOptionSettings ?? []).map((setting) => ({
      name: setting.SettingName ?? '',
      value: setting.DefaultValue ?? null,
      defaultValue: setting.DefaultValue ?? null,
      description: setting.SettingDescription ?? null,
      allowedValues: setting.AllowedValues ?? null,
      isModifiable: setting.IsModifiable ?? false,
      // RDS says it only of an option in a group. The default of such a setting shows it too
      isCollection: setting.DefaultValue?.includes(LIST_SEPARATOR) ?? false,
    })),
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

/** The options of the group's engine and major version, also those that the group has already. */
export async function listAvailableOptions(
  context: RdsContext,
  groupName: string,
): Promise<AvailableOptionDto[]> {
  const { engine, majorEngineVersion } = await getOptionGroup(context, groupName);
  const options: AvailableOptionDto[] = [];
  const pages = paginateDescribeOptionGroupOptions(
    { client: context.rds() },
    {
      EngineName: engine,
      MajorEngineVersion: majorEngineVersion,
      MaxRecords: GROUPS_MAX_RECORDS,
    },
  );
  for await (const page of pages) {
    options.push(...(page.OptionGroupOptions ?? []).map(toAvailableOptionDto));
  }
  return options;
}

function toOptionConfiguration(
  name: string,
  { port, securityGroupIds, settings = {} }: OptionValues,
): OptionConfiguration {
  const entries = Object.entries(settings);
  return {
    OptionName: name,
    Port: port,
    VpcSecurityGroupMemberships: securityGroupIds,
    OptionSettings:
      entries.length > 0 ? entries.map(([Name, Value]) => ({ Name, Value })) : undefined,
  };
}

async function includeOption(
  context: RdsContext,
  groupName: string,
  option: OptionConfiguration,
  applyImmediately: boolean,
): Promise<OptionGroupDto> {
  const result = await context.rds().send(
    new ModifyOptionGroupCommand({
      OptionGroupName: groupName,
      OptionsToInclude: [option],
      ApplyImmediately: applyImmediately,
    }),
  );
  return toOptionGroupDto(result.OptionGroup ?? {});
}

/** Refuses an option that the group has: RDS would change that one instead of adding it. */
export async function addOption(
  context: RdsContext,
  groupName: string,
  { name, applyImmediately, ...values }: OptionAddition,
): Promise<OptionGroupDto> {
  const { options } = await getOptionGroup(context, groupName);
  if (options.some((option) => option.name === name)) {
    throw Object.assign(
      new Error(`The option group ${groupName} has the option ${name} already.`),
      {
        name: 'OptionAlreadyExistsFault',
        $metadata: { httpStatusCode: HTTP_CONFLICT },
      },
    );
  }
  return includeOption(context, groupName, toOptionConfiguration(name, values), applyImmediately);
}

/**
 * RDS keeps the port and the settings that a request leaves out, and replaces the security groups
 * as a whole. It adds an option that the group does not have, so one removed elsewhere is refused.
 */
export async function modifyOption(
  context: RdsContext,
  groupName: string,
  optionName: string,
  { port, securityGroupIds, settings, loaded, applyImmediately }: OptionChange,
): Promise<OptionGroupDto> {
  const { options } = await getOptionGroup(context, groupName);
  const current = options.find((option) => option.name === optionName);
  if (!current) {
    throw notFound(
      'OptionNotFoundFault',
      `The option group ${groupName} no longer has the option ${optionName}.`,
    );
  }
  const edited: Record<string, unknown> = { port, ...settings };
  assertNotChangedByBoth(
    `The option ${optionName}`,
    {
      current: {
        port: current.port,
        ...Object.fromEntries(current.settings.map(({ name, value }) => [name, value])),
      },
      edited,
      loaded: loaded && { port: loaded.port, ...loaded.settings },
    },
    Object.keys(edited).filter((field) => edited[field] !== undefined),
  );
  const values = {
    port,
    securityGroupIds:
      securityGroupIds &&
      (loaded?.securityGroupIds
        ? applyListEdit(current.securityGroupIds, loaded.securityGroupIds, securityGroupIds)
        : securityGroupIds),
    settings,
  };
  return includeOption(
    context,
    groupName,
    toOptionConfiguration(optionName, values),
    applyImmediately,
  );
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
