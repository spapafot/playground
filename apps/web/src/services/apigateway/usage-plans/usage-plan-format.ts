import { EMPTY_VALUE } from '../../../config';
import type { QuotaPeriod, UsagePlan } from './usage-plans-types';

const PERIOD_LABELS: Record<QuotaPeriod, string> = { DAY: 'day', WEEK: 'week', MONTH: 'month' };

function requests(count: number): string {
  return count === 1 ? '1 request' : `${count.toLocaleString('en-US')} requests`;
}

/** "5 requests per second, burst 10" or "-" without throttling. */
export function formatThrottle(throttle: UsagePlan['throttle']): string {
  if (!throttle) return EMPTY_VALUE;
  return `${requests(throttle.rateLimit)} per second, burst ${throttle.burstLimit}`;
}

/** "100 requests per day" or "-" without a quota. */
export function formatQuota(quota: UsagePlan['quota']): string {
  if (!quota) return EMPTY_VALUE;
  const period = quota.period ? ` per ${PERIOD_LABELS[quota.period]}` : '';
  return `${requests(quota.limit)}${period}`;
}
