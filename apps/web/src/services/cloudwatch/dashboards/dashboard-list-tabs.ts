import { cloudwatchPaths } from '../cloudwatch-paths';

/** The dashboards list's open tab, as the console's "Custom Dashboards" and "Automatic dashboards". */
export const DASHBOARDS_TAB_SEARCH_PARAM = 'tab';
export const AUTOMATIC_TAB_ID = 'automatic';
export const CUSTOM_TAB_ID = 'custom';

export function automaticDashboardsPath(): string {
  return `${cloudwatchPaths.dashboards}?${DASHBOARDS_TAB_SEARCH_PARAM}=${AUTOMATIC_TAB_ID}`;
}
