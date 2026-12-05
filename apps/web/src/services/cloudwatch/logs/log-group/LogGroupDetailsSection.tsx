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

const DETAIL_COLUMNS = 3;

interface DetailColumn {
  id: string;
  items: KeyValuePairsProps.Item[];
}

/** The console's "Log group details", limited to the values DescribeLogGroups returns. */
export function LogGroupDetailsSection({ logGroup }: { logGroup: LogGroupDetail }) {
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
      ],
    },
    {
      id: 'storage',
      items: [
        { label: 'Retention', value: formatRetention(logGroup.retentionInDays) },
        { label: 'Stored bytes', value: formatStoredBytes(logGroup.storedBytes) },
        { label: 'Metric filters', value: String(logGroup.metricFilterCount) },
      ],
    },
    {
      id: 'protection',
      items: [
        { label: 'KMS key ID', value: logGroup.kmsKeyId ?? EMPTY_VALUE },
        {
          label: 'Deletion protection',
          value: <DeletionProtectionStatus enabled={logGroup.deletionProtection} />,
        },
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
