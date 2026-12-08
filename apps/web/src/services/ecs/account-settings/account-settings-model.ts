import type { AccountSettingChange, AccountSettingsView } from './account-settings-api';

/** The on/off settings the emulator stores as enabled or disabled (it also takes on and off). */
const ON_VALUES = new Set(['enabled', 'on']);

export type ContainerInsightsValue = 'enhanced' | 'enabled' | 'disabled';
export type LogDriverMode = 'blocking' | 'non-blocking';
export type RetirementWaitPeriod = '0' | '7' | '14';

export const RETIREMENT_WAIT_PERIODS: readonly RetirementWaitPeriod[] = ['0', '7', '14'];

/** The editable settings of the page, as the Update page holds them. */
export interface AccountSettingsFormValues {
  awsvpcTrunking: boolean;
  containerInsights: ContainerInsightsValue;
  tagResourceAuthorization: boolean;
  defaultLogDriverMode: LogDriverMode;
  fargateTaskRetirementWaitPeriod: RetirementWaitPeriod;
  fargateEventWindows: boolean;
}

export function settingValue(view: AccountSettingsView, name: string): string | undefined {
  return view.settings.find((setting) => setting.name === name)?.value;
}

export function isTurnedOn(value: string | undefined): boolean {
  return value !== undefined && ON_VALUES.has(value);
}

/** What the console shows under "IAM user or role": the ARN's resource after its type. */
export function callerName(principalArn: string | null): string | null {
  if (!principalArn) return null;
  const resource = principalArn.slice(principalArn.lastIndexOf(':') + 1);
  const typeEnd = resource.indexOf('/');
  return typeEnd === -1 ? resource : resource.slice(typeEnd + 1);
}

export function formatWaitPeriod(value: string | undefined): string {
  return value === undefined ? '-' : `${value} days`;
}

export function formatLogDriverMode(value: string | undefined): string {
  if (value === 'blocking') return 'Blocking';
  if (value === 'non-blocking') return 'Non-blocking';
  return value ?? '-';
}

function asContainerInsights(value: string | undefined): ContainerInsightsValue {
  if (value === 'enhanced') return 'enhanced';
  return isTurnedOn(value) ? 'enabled' : 'disabled';
}

function asWaitPeriod(value: string | undefined): RetirementWaitPeriod {
  return RETIREMENT_WAIT_PERIODS.find((period) => period === value) ?? '7';
}

export function toFormValues(view: AccountSettingsView): AccountSettingsFormValues {
  return {
    awsvpcTrunking: isTurnedOn(settingValue(view, 'awsvpcTrunking')),
    containerInsights: asContainerInsights(settingValue(view, 'containerInsights')),
    tagResourceAuthorization: isTurnedOn(settingValue(view, 'tagResourceAuthorization')),
    defaultLogDriverMode:
      settingValue(view, 'defaultLogDriverMode') === 'blocking' ? 'blocking' : 'non-blocking',
    fargateTaskRetirementWaitPeriod: asWaitPeriod(
      settingValue(view, 'fargateTaskRetirementWaitPeriod'),
    ),
    fargateEventWindows: isTurnedOn(settingValue(view, 'fargateEventWindows')),
  };
}

function onOff(value: boolean): string {
  return value ? 'enabled' : 'disabled';
}

/** One change per setting that differs, in the page's order, with the values the API takes. */
export function changedSettings(
  initial: AccountSettingsFormValues,
  current: AccountSettingsFormValues,
): AccountSettingChange[] {
  const changes: AccountSettingChange[] = [];
  if (initial.awsvpcTrunking !== current.awsvpcTrunking) {
    changes.push({ name: 'awsvpcTrunking', value: onOff(current.awsvpcTrunking) });
  }
  if (initial.containerInsights !== current.containerInsights) {
    changes.push({ name: 'containerInsights', value: current.containerInsights });
  }
  if (initial.tagResourceAuthorization !== current.tagResourceAuthorization) {
    changes.push({
      name: 'tagResourceAuthorization',
      value: onOff(current.tagResourceAuthorization),
    });
  }
  if (initial.defaultLogDriverMode !== current.defaultLogDriverMode) {
    changes.push({ name: 'defaultLogDriverMode', value: current.defaultLogDriverMode });
  }
  if (initial.fargateTaskRetirementWaitPeriod !== current.fargateTaskRetirementWaitPeriod) {
    changes.push({
      name: 'fargateTaskRetirementWaitPeriod',
      value: current.fargateTaskRetirementWaitPeriod,
    });
  }
  if (initial.fargateEventWindows !== current.fargateEventWindows) {
    changes.push({ name: 'fargateEventWindows', value: onOff(current.fargateEventWindows) });
  }
  return changes;
}
