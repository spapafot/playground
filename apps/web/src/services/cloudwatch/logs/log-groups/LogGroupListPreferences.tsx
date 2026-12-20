import CollectionPreferences, {
  type CollectionPreferencesProps,
} from '@cloudscape-design/components/collection-preferences';

type ContentDisplayColumn = CollectionPreferencesProps.ContentDisplayColumn;

const PAGE_SIZE_OPTIONS: readonly number[] = [10, 25, 50];

/** Every column of the log groups table in the console's order, with its preferences label. */
const COLUMN_OPTIONS: ReadonlyArray<CollectionPreferencesProps.ContentDisplayOption> = [
  { id: 'name', label: 'Log group', alwaysVisible: true },
  { id: 'logClass', label: 'Log class' },
  { id: 'anomalyDetection', label: 'Anomaly detection' },
  { id: 'deletionProtection', label: 'Deletion protection' },
  { id: 'bearerToken', label: 'Bearer token authentication' },
  { id: 'dataProtection', label: 'Data protection' },
  { id: 'sensitiveData', label: 'Sensitive data count' },
  { id: 'retention', label: 'Retention' },
  { id: 'accountRetention', label: 'Account retention policy' },
  { id: 'metricFilters', label: 'Metric filters' },
  { id: 'contributorInsights', label: 'Contributor Insights' },
  { id: 'subscriptionFilters', label: 'Subscription filters' },
];

// All twelve columns are wider than a 1440 px window with the side nav open, so the rest start
// hidden and can be turned on in Preferences
const DEFAULT_VISIBLE_COLUMNS = new Set([
  'name',
  'logClass',
  'anomalyDetection',
  'dataProtection',
  'retention',
  'metricFilters',
  'subscriptionFilters',
]);

export const DEFAULT_LOG_GROUP_COLUMNS: readonly ContentDisplayColumn[] = COLUMN_OPTIONS.map(
  (option) => ({ id: option.id, visible: DEFAULT_VISIBLE_COLUMNS.has(option.id) }),
);

function isColumn(
  item: CollectionPreferencesProps.ContentDisplayItem,
): item is ContentDisplayColumn {
  return item.type !== 'group';
}

interface LogGroupListPreferencesProps {
  pageSize: number;
  columns: readonly ContentDisplayColumn[];
  onChange: (preferences: { pageSize: number; columns: readonly ContentDisplayColumn[] }) => void;
}

/** Page size and the visible columns of the log groups table. */
export function LogGroupListPreferences({
  pageSize,
  columns,
  onChange,
}: LogGroupListPreferencesProps) {
  return (
    <CollectionPreferences
      title="Preferences"
      confirmLabel="Confirm"
      cancelLabel="Cancel"
      preferences={{ pageSize, contentDisplay: columns }}
      pageSizePreference={{
        title: 'Page size',
        options: PAGE_SIZE_OPTIONS.map((value) => ({ value, label: `${value} log groups` })),
      }}
      contentDisplayPreference={{
        title: 'Column preferences',
        description: 'Customize the columns visibility and order.',
        options: COLUMN_OPTIONS,
      }}
      onConfirm={({ detail }) =>
        onChange({
          pageSize: detail.pageSize ?? pageSize,
          columns: (detail.contentDisplay ?? columns).filter(isColumn),
        })
      }
    />
  );
}
