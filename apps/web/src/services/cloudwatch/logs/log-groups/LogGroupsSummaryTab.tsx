import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';

import { LoadingState } from '../../../../components/LoadingState';
import type { LogGroupSettingsSummary } from '../log-group/settings/log-settings-types';
import { isDataProtectionOn } from '../log-group/settings/settings-format';
import { formatLogClass, formatStoredBytes } from '../logs-format';
import type { LogGroupSummary } from '../logs-types';

interface LogGroupsSummaryTabProps {
  logGroups: LogGroupSummary[] | undefined;
  settings: LogGroupSettingsSummary[] | undefined;
}

function sumOf<Item>(items: readonly Item[], value: (item: Item) => number | null): number {
  return items.reduce((total, item) => total + (value(item) ?? 0), 0);
}

function countOf<Item>(items: readonly Item[], matches: (item: Item) => boolean): number {
  return items.filter(matches).length;
}

/** Built without a capture: totals over every log group of the account. */
export function LogGroupsSummaryTab({ logGroups, settings }: LogGroupsSummaryTabProps) {
  if (!logGroups) return <LoadingState text="Loading log groups" />;
  const settingsList = settings ?? [];
  const classes = ['STANDARD', 'INFREQUENT_ACCESS', 'DELIVERY'];
  const pending = settings === undefined ? '-' : undefined;

  return (
    <Container header={<Header variant="h2">Summary</Header>}>
      <KeyValuePairs
        columns={3}
        items={[
          { label: 'Log groups', value: String(logGroups.length) },
          {
            label: 'Stored bytes',
            value: formatStoredBytes(sumOf(logGroups, (group) => group.storedBytes)),
          },
          ...classes.map((logClass) => ({
            label: `${formatLogClass(logClass)} log class`,
            value: String(countOf(logGroups, (group) => group.logGroupClass === logClass)),
          })),
          {
            label: 'Never expire',
            value: String(countOf(logGroups, (group) => group.retentionInDays === null)),
          },
          {
            label: 'Deletion protection on',
            value: String(countOf(logGroups, (group) => group.deletionProtection)),
          },
          {
            label: 'Data protection on',
            value:
              pending ??
              String(
                countOf(settingsList, (summary) =>
                  isDataProtectionOn(summary.dataProtectionStatus),
                ),
              ),
          },
          {
            label: 'Metric filters',
            value: String(sumOf(logGroups, (group) => group.metricFilterCount)),
          },
          {
            label: 'Subscription filters',
            value:
              pending ?? String(sumOf(settingsList, (summary) => summary.subscriptionFilterCount)),
          },
          {
            label: 'Anomaly detection configured',
            value:
              pending ??
              String(countOf(settingsList, (summary) => summary.anomalyDetectorCount > 0)),
          },
          {
            label: 'Contributor Insights rules',
            value:
              pending ??
              String(sumOf(settingsList, (summary) => summary.contributorInsightsRuleCount)),
          },
        ]}
      />
    </Container>
  );
}
