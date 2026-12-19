import { formatPeriod } from '../../metrics/metrics-format';

const RATE_PATTERN = /^rate\((\d+) (minute|minutes|hour|hours|day|days)\)$/;

/** "Every 5 minutes" for rate(5 minutes); a cron() expression as it is. */
export function formatSchedule(expression: string): string {
  const match = RATE_PATTERN.exec(expression.trim());
  if (!match) return expression || '-';
  const [, amount = '', unit = ''] = match;
  const singular = unit.replace(/s$/, '');
  return `Every ${amount} ${Number(amount) === 1 ? singular : `${singular}s`}`;
}

/** "Last 5 minutes before each run", or "From 10 minutes to 5 minutes before each run". */
export function formatQueryTimeRange(startTimeOffset: number, endTimeOffset: number): string {
  if (startTimeOffset <= 0) return '-';
  if (endTimeOffset <= 0) return `Last ${formatPeriod(startTimeOffset)} before each run`;
  return `From ${formatPeriod(startTimeOffset)} to ${formatPeriod(endTimeOffset)} before each run`;
}

/** The role name of an IAM role ARN, or the text as it is. */
export function roleNameOf(roleArn: string): string {
  const marker = ':role/';
  const index = roleArn.indexOf(marker);
  return index === -1
    ? roleArn
    : roleArn
        .slice(index + marker.length)
        .split('/')
        .pop() || roleArn;
}
