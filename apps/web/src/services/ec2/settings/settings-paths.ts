import { ec2Paths } from '../ec2-paths';

/** The Settings tabs Playground has, in their order; the first one opens by default. */
export const SETTINGS_TABS = [
  'data-protection',
  'allowed-images',
  'managed-resources',
  'zones',
  'credit-specification',
  'serial-console',
] as const;
export type SettingsTab = (typeof SETTINGS_TABS)[number];

/** The query parameter that opens one tab, as the console's `#Settings:tab=zones`. */
export const SETTINGS_TAB_SEARCH_PARAM = 'tab';

export function isSettingsTab(value: string | null): value is SettingsTab {
  return SETTINGS_TABS.some((tab) => tab === value);
}

/** Settings, opened on one tab. */
export function settingsPath(tab?: SettingsTab): string {
  return tab ? `${ec2Paths.settings}?${SETTINGS_TAB_SEARCH_PARAM}=${tab}` : ec2Paths.settings;
}
