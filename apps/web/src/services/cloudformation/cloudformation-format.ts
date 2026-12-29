import { EMPTY_VALUE } from '../../config';

const MINUTES_PER_HOUR = 60;

function twoDigits(value: number): string {
  return String(value).padStart(2, '0');
}

/** Local time as the CloudFormation console writes it: "2026-07-03 16:46:09 UTC+0300". */
export function formatTime(isoTime: string | null | undefined): string {
  if (!isoTime) return EMPTY_VALUE;
  const date = new Date(isoTime);
  if (Number.isNaN(date.getTime())) return EMPTY_VALUE;
  const day = [date.getFullYear(), twoDigits(date.getMonth() + 1), twoDigits(date.getDate())].join(
    '-',
  );
  const time = [date.getHours(), date.getMinutes(), date.getSeconds()].map(twoDigits).join(':');
  // getTimezoneOffset is positive west of UTC, the opposite of the usual notation
  const offset = -date.getTimezoneOffset();
  const hours = twoDigits(Math.floor(Math.abs(offset) / MINUTES_PER_HOUR));
  const minutes = twoDigits(Math.abs(offset) % MINUTES_PER_HOUR);
  return `${day} ${time} UTC${offset < 0 ? '-' : '+'}${hours}${minutes}`;
}

export function formatActivated(isActive: boolean): string {
  return isActive ? 'Activated' : 'Deactivated';
}

export function formatMinutes(minutes: number | null): string {
  if (minutes === null) return EMPTY_VALUE;
  return minutes === 1 ? '1 minute' : `${minutes} minutes`;
}
