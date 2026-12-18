import ColumnLayout from '@cloudscape-design/components/column-layout';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';

import { CopyableValue } from '../../../../components/CopyableValue';
import { InfoLink } from '../../../../components/InfoLink';
import { EMPTY_VALUE } from '../../../../config';
import { formatDateTime } from '../../../../utils/format';
import { DeletionProtectionStatus } from '../DeletionProtectionStatus';
import { formatLogClass, formatRetention, formatStoredBytes, formatTimeAgo } from '../logs-format';
import type { LogGroupDetail } from '../logs-types';
import type { LogGroupSettingsDetail } from './settings/log-settings-types';
import {
  ConfigureLink,
  formatCount,
  isDataProtectionOn,
  OnOffStatus,
} from './settings/settings-format';

const DETAIL_COLUMNS = 3;

interface DetailColumn {
  id: string;
  items: KeyValuePairsProps.Item[];
}

interface LogGroupDetailsSectionProps {
  logGroup: LogGroupDetail;
  /** Undefined while the settings load; their fields show "-" meanwhile. */
  settings?: LogGroupSettingsDetail;
  onOpenTab?: (tabId: string) => void;
}

/** The console's "Log group details", in its order. */
export function LogGroupDetailsSection({
  logGroup,
  settings,
  onOpenTab = () => undefined,
}: LogGroupDetailsSectionProps) {
  const columns: DetailColumn[] = [
    {
      id: 'general',
      items: [
        {
          label: 'Log class',
          info: <InfoLink topic="Log class" />,
          value: formatLogClass(logGroup.logGroupClass),
        },
        { label: 'ARN', value: <CopyableValue label="ARN" value={logGroup.arn} /> },
        {
          label: 'Creation time',
          value: (
            <span title={formatDateTime(logGroup.creationTime)}>
              {formatTimeAgo(logGroup.creationTime)}
            </span>
          ),
        },
        { label: 'Retention', value: formatRetention(logGroup.retentionInDays) },
        {
          label: 'Account retention policy',
          value: settings?.accountRetentionPolicy ?? EMPTY_VALUE,
        },
        { label: 'Stored bytes', value: formatStoredBytes(logGroup.storedBytes) },
      ],
    },
    {
      id: 'filters',
      items: [
        { label: 'Metric filters', value: String(logGroup.metricFilterCount) },
        { label: 'Subscription filters', value: formatCount(settings?.subscriptionFilterCount) },
        {
          label: 'Contributor Insights rules',
          value: formatCount(settings?.contributorInsightsRuleCount),
        },
        { label: 'KMS key ID', value: logGroup.kmsKeyId ?? EMPTY_VALUE },
        {
          label: 'Deletion protection',
          value: <DeletionProtectionStatus enabled={logGroup.deletionProtection} />,
        },
        {
          label: 'Data protection',
          value: (
            <OnOffStatus
              enabled={settings ? isDataProtectionOn(settings.dataProtectionStatus) : undefined}
            />
          ),
        },
      ],
    },
    {
      id: 'settings',
      items: [
        { label: 'Sensitive data count', value: formatCount(settings?.sensitiveDataCount) },
        {
          label: 'Custom field indexes',
          value: settings ? (
            <ConfigureLink
              label="custom field indexes"
              value={
                settings.customFieldIndexCount > 0
                  ? String(settings.customFieldIndexCount)
                  : undefined
              }
              onClick={() => onOpenTab('field-indexes')}
            />
          ) : (
            EMPTY_VALUE
          ),
        },
        {
          label: 'Transformer',
          value: settings ? (
            <ConfigureLink
              label="transformer"
              value={settings.hasTransformer ? 'On' : undefined}
              onClick={() => onOpenTab('transformer')}
            />
          ) : (
            EMPTY_VALUE
          ),
        },
        {
          label: 'Anomaly detection',
          value: settings ? (
            <ConfigureLink
              label="anomaly detection"
              value={
                settings.anomalyDetectorCount > 0
                  ? `${settings.anomalyDetectorCount} detector${settings.anomalyDetectorCount > 1 ? 's' : ''}`
                  : undefined
              }
              onClick={() => onOpenTab('anomaly-detection')}
            />
          ) : (
            EMPTY_VALUE
          ),
        },
        {
          label: 'Bearer token authentication',
          value: <OnOffStatus enabled={settings?.bearerTokenAuthentication} />,
        },
        { label: 'Syslog ingestion', value: <OnOffStatus enabled={settings?.syslogIngestion} /> },
      ],
    },
  ];

  return (
    <ExpandableSection
      variant="container"
      headerText="Log group details"
      headingTagOverride="h2"
      defaultExpanded
    >
      <ColumnLayout columns={DETAIL_COLUMNS} variant="text-grid">
        {columns.map((column) => (
          <KeyValuePairs key={column.id} items={column.items} />
        ))}
      </ColumnLayout>
    </ExpandableSection>
  );
}
