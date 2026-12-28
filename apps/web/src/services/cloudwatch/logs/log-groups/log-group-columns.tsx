import type { TableProps } from '@cloudscape-design/components/table';

import { RouterLink } from '../../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../../config';
import { cloudwatchPaths } from '../../cloudwatch-paths';
import { ActionLink } from '../../../../components/ActionLink';
import { DeletionProtectionStatus } from '../DeletionProtectionStatus';
import type { LogGroupSettingsSummary } from '../log-group/settings/log-settings-types';
import {
  formatCount,
  isDataProtectionOn,
  OnOffStatus,
} from '../log-group/settings/settings-format';
import { formatLogClass, formatRetention, hasFixedRetention } from '../logs-format';
import type { LogGroupSummary } from '../logs-types';

const NAME_COLUMN_WIDTH = 280;
const ANOMALY_DETECTION_TAB = 'anomaly-detection';

export type SettingsByName = ReadonlyMap<string, LogGroupSettingsSummary>;

/** Retention sorts by period, with "Never expire" after every finite period. */
function retentionSortValue(group: LogGroupSummary): number {
  return group.retentionInDays ?? Number.POSITIVE_INFINITY;
}

/** Unknown counts sort first, as the console sorts its "-" cells. */
function countComparator(
  settings: SettingsByName,
  count: (summary: LogGroupSettingsSummary) => number | null,
) {
  return (first: LogGroupSummary, second: LogGroupSummary) => {
    const firstSettings = settings.get(first.name);
    const secondSettings = settings.get(second.name);
    const firstCount = firstSettings ? (count(firstSettings) ?? -1) : -1;
    const secondCount = secondSettings ? (count(secondSettings) ?? -1) : -1;
    return firstCount - secondCount;
  };
}

/** The console's columns in its order; the settings columns read the settings summaries. */
export function buildLogGroupColumns(
  onEditRetention: (group: LogGroupSummary) => void,
  settings: SettingsByName,
): TableProps.ColumnDefinition<LogGroupSummary>[] {
  return [
    {
      id: 'name',
      header: 'Log group',
      cell: (group) => (
        <RouterLink href={cloudwatchPaths.logGroup(group.name)}>{group.name}</RouterLink>
      ),
      sortingField: 'name',
      isRowHeader: true,
      width: NAME_COLUMN_WIDTH,
    },
    {
      id: 'logClass',
      header: 'Log class',
      cell: (group) => formatLogClass(group.logGroupClass),
      sortingField: 'logGroupClass',
    },
    {
      id: 'anomalyDetection',
      header: 'Anomaly detection',
      cell: (group) => {
        const count = settings.get(group.name)?.anomalyDetectorCount;
        if (count === undefined) return EMPTY_VALUE;
        return (
          <RouterLink href={cloudwatchPaths.logGroupTab(group.name, ANOMALY_DETECTION_TAB)}>
            {count > 0 ? `${count} detector${count > 1 ? 's' : ''}` : 'Configure'}
          </RouterLink>
        );
      },
      sortingComparator: countComparator(settings, (summary) => summary.anomalyDetectorCount),
    },
    {
      id: 'deletionProtection',
      header: 'Deletion protection',
      cell: (group) => <DeletionProtectionStatus enabled={group.deletionProtection} />,
    },
    {
      id: 'bearerToken',
      header: 'Bearer token authentication',
      cell: (group) => (
        <OnOffStatus enabled={settings.get(group.name)?.bearerTokenAuthentication} />
      ),
    },
    {
      id: 'dataProtection',
      header: 'Data protection',
      cell: (group) => {
        const summary = settings.get(group.name);
        return (
          <OnOffStatus
            enabled={summary ? isDataProtectionOn(summary.dataProtectionStatus) : undefined}
          />
        );
      },
      sortingComparator: (first, second) =>
        Number(isDataProtectionOn(settings.get(first.name)?.dataProtectionStatus)) -
        Number(isDataProtectionOn(settings.get(second.name)?.dataProtectionStatus)),
    },
    {
      id: 'sensitiveData',
      header: 'Sensitive data count',
      cell: (group) => formatCount(settings.get(group.name)?.sensitiveDataCount),
      sortingComparator: countComparator(settings, (summary) => summary.sensitiveDataCount),
    },
    {
      id: 'retention',
      header: 'Retention',
      cell: (group) =>
        hasFixedRetention(group) ? (
          formatRetention(group.retentionInDays)
        ) : (
          <ActionLink
            ariaLabel={`Edit retention setting of ${group.name}`}
            onClick={() => onEditRetention(group)}
          >
            {formatRetention(group.retentionInDays)}
          </ActionLink>
        ),
      sortingComparator: (first, second) => retentionSortValue(first) - retentionSortValue(second),
    },
    {
      id: 'accountRetention',
      header: 'Account retention policy',
      cell: (group) => settings.get(group.name)?.accountRetentionPolicy ?? EMPTY_VALUE,
      sortingComparator: (first, second) =>
        (settings.get(first.name)?.accountRetentionPolicy ?? '').localeCompare(
          settings.get(second.name)?.accountRetentionPolicy ?? '',
        ),
    },
    {
      id: 'metricFilters',
      header: 'Metric filters',
      cell: (group) => group.metricFilterCount,
      sortingField: 'metricFilterCount',
    },
    {
      id: 'contributorInsights',
      header: 'Contributor Insights',
      cell: (group) => formatCount(settings.get(group.name)?.contributorInsightsRuleCount),
      sortingComparator: countComparator(
        settings,
        (summary) => summary.contributorInsightsRuleCount,
      ),
    },
    {
      id: 'subscriptionFilters',
      header: 'Subscription filters',
      cell: (group) => formatCount(settings.get(group.name)?.subscriptionFilterCount),
      sortingComparator: countComparator(settings, (summary) => summary.subscriptionFilterCount),
    },
  ];
}
