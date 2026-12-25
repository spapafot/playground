import Box from '@cloudscape-design/components/box';

import { formatConfirmationStatus } from '../user-format';
import type { UserStatus } from '../users-groups-types';

/** "Confirmed" is green in the console, the other values were not captured. */
export function ConfirmationStatus({ status }: { status: UserStatus }) {
  const label = formatConfirmationStatus(status);
  if (status !== 'CONFIRMED') return label;
  return (
    <Box variant="span" color="text-status-success">
      {label}
    </Box>
  );
}
