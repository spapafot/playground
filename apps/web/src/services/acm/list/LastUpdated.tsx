import Box from '@cloudscape-design/components/box';

import { formatAcmDate } from '../acm-format';

/** "Last updated" over the time of the last load, left of the refresh button. */
export function LastUpdated({ updatedAt }: { updatedAt: number }) {
  if (updatedAt === 0) return null;
  return (
    <Box
      variant="p"
      textAlign="right"
      fontSize="body-s"
      color="text-status-inactive"
      padding="n"
      margin="n"
    >
      Last updated
      <br />
      {formatAcmDate(new Date(updatedAt).toISOString())}
    </Box>
  );
}
