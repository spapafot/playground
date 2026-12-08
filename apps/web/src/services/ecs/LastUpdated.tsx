import Box from '@cloudscape-design/components/box';

const MINUTES_PER_HOUR = 60;

const lastUpdatedDateFormatter = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  month: 'long',
  day: 'numeric',
});

/**
 * The ECS list headers' "Last updated" time, as captured: "November 20, 2026, 11:14 (UTC+2:00)",
 * without seconds and with an unpadded hour in the offset.
 */
export function formatLastUpdated(updatedAt: number): string {
  const date = new Date(updatedAt);
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const offsetMinutes = -date.getTimezoneOffset();
  const sign = offsetMinutes < 0 ? '-' : '+';
  const offsetHours = Math.floor(Math.abs(offsetMinutes) / MINUTES_PER_HOUR);
  const offsetRest = String(Math.abs(offsetMinutes) % MINUTES_PER_HOUR).padStart(2, '0');
  const offset = `${sign}${offsetHours}:${offsetRest}`;
  return `${lastUpdatedDateFormatter.format(date)}, ${hours}:${minutes} (UTC${offset})`;
}

/** "Last updated" over the time of the last load, left of a list's refresh button. */
export function LastUpdated({ updatedAt }: { updatedAt: number }) {
  if (updatedAt === 0) return null;
  return (
    <Box textAlign="right" fontSize="body-s" color="text-body-secondary">
      <div>Last updated</div>
      <div>{formatLastUpdated(updatedAt)}</div>
    </Box>
  );
}
