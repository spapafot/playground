import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';

import type { StatusDisplay } from '../dynamodb-format';
import { formatLastUpdated } from '../dynamodb-format';

interface LastUpdatedProps {
  /** When the shown data was fetched, as react-query's dataUpdatedAt; 0 when never. */
  updatedAt: number;
  onRefresh: () => void;
  isRefreshing: boolean;
  /** For example "Refresh table details". */
  refreshAriaLabel: string;
}

/** The console's "Last updated" text and its icon-only refresh button, for header actions. */
export function LastUpdated({
  updatedAt,
  onRefresh,
  isRefreshing,
  refreshAriaLabel,
}: LastUpdatedProps) {
  return (
    <SpaceBetween direction="horizontal" size="xs" alignItems="center">
      <Box variant="small" color="text-body-secondary">
        Last updated
        <br />
        {updatedAt > 0 ? formatLastUpdated(updatedAt) : '-'}
      </Box>
      <Button
        iconName="refresh"
        ariaLabel={refreshAriaLabel}
        loading={isRefreshing}
        onClick={onRefresh}
      />
    </SpaceBetween>
  );
}

export function StatusLabel({ display }: { display: StatusDisplay }) {
  return <StatusIndicator type={display.type}>{display.text}</StatusIndicator>;
}
