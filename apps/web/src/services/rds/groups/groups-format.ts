import { EMPTY_VALUE } from '../../../config';
import type { ParameterGroupKind } from '../rds-paths';
import type { EngineVersion, ServedEngine } from '../rds-types';
import type { ApplyMethod, OptionGroup, Parameter } from './groups-types';

/** The create form's Type labels, also the list's "Type" column. */
export const PARAMETER_GROUP_TYPE_LABELS: Record<ParameterGroupKind, string> = {
  instance: 'DB Parameter Group',
  cluster: 'DB Cluster Parameter Group',
};

/** The engines whose option groups the emulator accepts and serves (no Aurora). */
export const OPTION_GROUP_ENGINES: readonly ServedEngine[] = ['mariadb', 'mysql', 'postgres'];

/** "Choose 2 Availability Zones": the emulator refuses a subnet group that covers one. */
export const MIN_SUBNET_GROUP_ZONES = 2;

// Subnet group names: "Alphanumeric characters, spaces, hyphens, underscores, and periods"
const SUBNET_GROUP_NAME_PATTERN = /^[A-Za-z0-9 ._-]+$/;
// Parameter and option group names: a letter first, then letters, digits and single hyphens
const GROUP_IDENTIFIER_PATTERN = /^[A-Za-z](?:-?[A-Za-z0-9])*$/;
export const MAX_GROUP_NAME_LENGTH = 255;

const NUMBER_RANGE = /^(-?\d+(?:\.\d+)?)-(-?\d+(?:\.\d+)?)$/;
const PLAIN_VALUE = /^[\w.:/+-]+$/;
const NUMBER = /^-?\d+(?:\.\d+)?$/;

/** The families of one engine, in the catalog's order (oldest first), without repeats. */
export function familiesOf(versions: readonly EngineVersion[], engine: string): string[] {
  const families = versions
    .filter((version) => version.engine === engine && version.parameterGroupFamily)
    .map((version) => version.parameterGroupFamily ?? '');
  return [...new Set(families)];
}

/** The major versions of one engine, newest first ("8.4", "8.0", "5.7"). */
export function majorVersionsOf(versions: readonly EngineVersion[], engine: string): string[] {
  const majors = versions
    .filter((version) => version.engine === engine && version.majorVersion)
    .map((version) => version.majorVersion ?? '');
  return [...new Set(majors)].sort((left, right) =>
    right.localeCompare(left, undefined, { numeric: true }),
  );
}

export function subnetGroupNameError(name: string): string | null {
  if (name.trim() === '') return 'Enter a name.';
  if (name.length > MAX_GROUP_NAME_LENGTH || !SUBNET_GROUP_NAME_PATTERN.test(name)) {
    return 'The name must contain from 1 to 255 alphanumeric characters, spaces, hyphens, underscores, or periods.';
  }
  return null;
}

/** For parameter and option group names. */
export function groupIdentifierError(name: string): string | null {
  if (name === '') return 'Enter a name.';
  if (name.length > MAX_GROUP_NAME_LENGTH || !GROUP_IDENTIFIER_PATTERN.test(name)) {
    return "The name must begin with a letter and contain only letters, digits, and hyphens. It can't end with a hyphen or contain two consecutive hyphens.";
  }
  return null;
}

export function descriptionError(description: string): string | null {
  return description.trim() === '' ? 'Enter a description.' : null;
}

/** Dynamic parameters apply right away; the emulator refuses `immediate` for static ones. */
export function applyMethodFor(parameter: Parameter): ApplyMethod {
  return parameter.applyType === 'static' ? 'pending-reboot' : 'immediate';
}

function allowedTokens(allowed: string): string[] {
  return allowed.split(',').map((token) => token.trim());
}

/** The allowed values when they are a list ("0,1", "ROW,STATEMENT"), or null for a range or text. */
export function allowedValuesOf(allowed: string | null): string[] | null {
  if (!allowed) return null;
  const tokens = allowedTokens(allowed);
  const isList = tokens.every((token) => PLAIN_VALUE.test(token) && !NUMBER_RANGE.test(token));
  return isList ? tokens : null;
}

/**
 * Checks a value against the allowed values of a parameter or option setting, a list ("0,1",
 * "ROW,STATEMENT") or numeric ranges ("1-65535"). Allowed values in any other form are left to the
 * emulator.
 */
export function allowedValueError(allowed: string | null, value: string): string | null {
  if (value.trim() === '') return 'Enter a value.';
  if (!allowed) return null;
  const tokens = allowedTokens(allowed);
  if (!tokens.every((token) => NUMBER_RANGE.test(token) || PLAIN_VALUE.test(token))) return null;
  const ranges = tokens.map((token) => NUMBER_RANGE.exec(token));
  const isNumber = NUMBER.test(value);
  const matches = tokens.some((token, index) => {
    const range = ranges[index];
    if (!range) return token === value;
    return isNumber && Number(value) >= Number(range[1]) && Number(value) <= Number(range[2]);
  });
  if (matches) return null;
  const [firstRange] = ranges;
  if (tokens.length === 1 && firstRange) {
    return `Enter a value from ${firstRange[1]} to ${firstRange[2]}.`;
  }
  return `Enter one of: ${tokens.join(', ')}.`;
}

export function parameterValueError(parameter: Parameter, value: string): string | null {
  return allowedValueError(parameter.allowedValues, value);
}

export function formatBoolean(value: boolean): string {
  return value ? 'true' : 'false';
}

export function formatYesNo(value: boolean): string {
  return value ? 'Yes' : 'No';
}

export function formatValue(value: string | null | undefined): string {
  return value === null || value === undefined || value === '' ? EMPTY_VALUE : value;
}

/** The list's "Options" column: the option names, or "-". */
export function formatOptionNames(group: OptionGroup): string {
  return group.options.length === 0
    ? EMPTY_VALUE
    : group.options.map((option) => option.name).join(', ');
}

/** The create form's constraint, also used by Copy. */
export const PARAMETER_GROUP_NAME_CONSTRAINT =
  "The name must have 1 to 255 characters and begin with a letter. The name can't end with a hyphen or contain two consecutive hyphens. Valid characters: A-Z, a-z, 0-9, and - (hyphen)";

/** Built without a capture, from the identifier rule the emulator enforces. */
export const OPTION_GROUP_NAME_CONSTRAINT =
  "Must contain from 1 to 255 letters, numbers, or hyphens. The first character must be a letter. It can't end with a hyphen or contain two consecutive hyphens.";

/** Built without a capture: the reason why an option can't be added to a default group. */
export const DEFAULT_OPTION_GROUP_NOTICE =
  "Default option groups can't be changed. Create an option group, or copy this one, to use options.";

/** Shown on a default group's details and edit pages (convention). */
export const DEFAULT_GROUP_NOTICE =
  "Default parameter groups can't be modified, reset, copied or deleted. Create a parameter group to change parameter values.";
