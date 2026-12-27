import Box from '@cloudscape-design/components/box';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { formatPendingValue, pendingModificationLabel } from '../databases-format';

/** The modifications of a DB instance that wait for its maintenance window. */
export function PendingModifications({
  values,
}: {
  values: Record<string, string | number | boolean>;
}) {
  const entries = Object.entries(values);
  if (entries.length === 0) return <>None</>;
  return (
    <SpaceBetween size="xxxs">
      {entries.map(([name, value]) => (
        <Box key={name}>
          {pendingModificationLabel(name)}: {formatPendingValue(value)}
        </Box>
      ))}
    </SpaceBetween>
  );
}
