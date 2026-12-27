import { changedFields, isSameValue } from '../../../../utils/changed-fields';
import { type FieldTexts, reapplyFields } from '../../../../utils/edited-form';
import { reapplyIds } from '../../reapply-ids';
import { allowedValueError, allowedValuesOf } from '../groups-format';
import type { OptionChange, OptionGroupOption, OptionSetting, OptionValues } from '../groups-types';

const MIN_PORT = 1150;
const MAX_PORT = 65535;
const WHOLE_NUMBER = /^\d+$/;
const LIST_SEPARATOR = ',';

export interface OptionFormValues {
  /** Empty for an option without a port. */
  port: string;
  securityGroupIds: string[];
  /** By setting name. */
  settings: Record<string, string>;
}

export interface OptionFormErrors {
  port: string | null;
  /** Only the settings with an error. */
  settings: Record<string, string>;
}

export const NO_OPTION_VALUES: OptionFormValues = { port: '', securityGroupIds: [], settings: {} };

export function settingValues(settings: readonly OptionSetting[]): Record<string, string> {
  return Object.fromEntries(settings.map(({ name, value }) => [name, value ?? '']));
}

/** The stored values of an option; none when the option was removed meanwhile. */
export function openedOptionValues(option: OptionGroupOption | undefined): OptionFormValues {
  if (!option) return NO_OPTION_VALUES;
  return {
    port: option.port === null ? '' : String(option.port),
    securityGroupIds: option.securityGroupIds,
    settings: settingValues(option.settings),
  };
}

/** After a change made elsewhere: each setting and each security group stands for itself. */
export function reapplyOption(
  opened: OptionFormValues,
  current: OptionFormValues,
  reopened: OptionFormValues,
): OptionFormValues {
  return {
    port: reapplyFields(opened, current, reopened).port,
    securityGroupIds: reapplyIds(
      opened.securityGroupIds,
      current.securityGroupIds,
      reopened.securityGroupIds,
    ),
    settings: reapplyFields(opened.settings, current.settings, reopened.settings),
  };
}

export function describeOption({ port, securityGroupIds, settings }: OptionFormValues): FieldTexts {
  return { Port: port, 'Security groups': securityGroupIds.join(', '), ...settings };
}

export function splitList(value: string): string[] {
  return value.split(LIST_SEPARATOR).flatMap((entry) => entry.trim() || []);
}

/** The value of a setting with the chosen entries, in the order in which RDS names them. */
export function joinList(entries: readonly string[], offered: readonly string[]): string {
  return offered.filter((entry) => entries.includes(entry)).join(LIST_SEPARATOR);
}

/**
 * What a setting can be set to when RDS names the values one by one. A stored value outside them
 * is offered too, so that it stays visible.
 */
export function offeredValues(setting: OptionSetting, value: string): string[] | null {
  const allowed = allowedValuesOf(setting.allowedValues);
  if (!allowed) return null;
  const stored = setting.isCollection ? splitList(value) : [value];
  return [...new Set([...allowed, ...stored.filter((entry) => entry !== '')])];
}

function portError(port: string): string | null {
  const isInRange = WHOLE_NUMBER.test(port) && Number(port) >= MIN_PORT && Number(port) <= MAX_PORT;
  return isInRange ? null : `Enter a port from ${MIN_PORT} to ${MAX_PORT}.`;
}

function settingError({ allowedValues, isCollection }: OptionSetting, value: string) {
  if (allowedValues === null) return null;
  if (!isCollection) return allowedValueError(allowedValues, value);
  return splitList(value).length > 0 ? null : 'Choose at least one value.';
}

/**
 * Only what the user changed is checked: the option works with its stored values. The port of a
 * new option (`isNew`) is checked always, as RDS can have no default for it.
 */
export function optionErrors(
  settings: readonly OptionSetting[],
  opened: OptionFormValues,
  values: OptionFormValues,
  { hasPort, isNew }: { hasPort: boolean; isNew: boolean },
): OptionFormErrors {
  const changed = changedFields(opened.settings, values.settings);
  const isPortChecked = hasPort && (isNew || values.port !== opened.port);
  return {
    port: isPortChecked ? portError(values.port) : null,
    settings: Object.fromEntries(
      settings.flatMap((setting) => {
        const value = changed[setting.name];
        const error = value === undefined ? null : settingError(setting, value);
        return error === null ? [] : [[setting.name, error]];
      }),
    ),
  };
}

export function hasOptionErrors({ port, settings }: OptionFormErrors): boolean {
  return port !== null || Object.keys(settings).length > 0;
}

/** The values that differ from `opened`; the others stay as RDS has them. */
export function changedOptionValues(
  opened: OptionFormValues,
  values: OptionFormValues,
): OptionValues {
  const settings = changedFields(opened.settings, values.settings) as Record<string, string>;
  return {
    ...(values.port !== opened.port && { port: Number(values.port) }),
    ...(!isSameValue(values.securityGroupIds, opened.securityGroupIds) && {
      securityGroupIds: values.securityGroupIds,
    }),
    ...(Object.keys(settings).length > 0 && { settings }),
  };
}

/** The body of a save without its time, or null when the user changed nothing. */
export function optionChange(
  option: OptionGroupOption | undefined,
  opened: OptionFormValues,
  values: OptionFormValues,
): Omit<OptionChange, 'applyImmediately'> | null {
  const changes = changedOptionValues(opened, values);
  if (Object.keys(changes).length === 0) return null;
  const { port, securityGroupIds, settings } = changes;
  const stored = new Map(option?.settings.map(({ name, value }) => [name, value]));
  return {
    ...changes,
    loaded: {
      ...(port !== undefined && { port: option?.port ?? null }),
      ...(securityGroupIds && { securityGroupIds: opened.securityGroupIds }),
      ...(settings && {
        settings: Object.fromEntries(
          Object.keys(settings).map((name) => [name, stored.get(name) ?? null]),
        ),
      }),
    },
  };
}
