import { wholeNumberError } from '../shared/whole-number';
import type { IdleTimeouts } from './network-interface-types';

export type IdleTimeoutKey = keyof IdleTimeouts;
export type IdleTimeoutDraft = Record<IdleTimeoutKey, string>;

interface IdleTimeoutField {
  key: IdleTimeoutKey;
  label: string;
  min: number;
  max: number;
}

export const IDLE_TIMEOUT_FIELDS: readonly IdleTimeoutField[] = [
  { key: 'tcpEstablished', label: 'TCP established timeout', min: 60, max: 432_000 },
  { key: 'udpStream', label: 'UDP stream timeout', min: 60, max: 180 },
  { key: 'udp', label: 'UDP timeout', min: 30, max: 60 },
];

/** What a network interface uses until a timeout is set. */
export const DEFAULT_IDLE_TIMEOUTS: Record<IdleTimeoutKey, number> = {
  tcpEstablished: 432_000,
  udpStream: 180,
  udp: 30,
};

export function toIdleTimeoutDraft(timeouts: IdleTimeouts): IdleTimeoutDraft {
  const text = (key: IdleTimeoutKey) => String(timeouts[key] ?? DEFAULT_IDLE_TIMEOUTS[key]);
  return { tcpEstablished: text('tcpEstablished'), udpStream: text('udpStream'), udp: text('udp') };
}

export function idleTimeoutErrors(
  draft: IdleTimeoutDraft,
): Partial<Record<IdleTimeoutKey, string>> {
  return Object.fromEntries(
    IDLE_TIMEOUT_FIELDS.flatMap(({ key, min, max }) => {
      const error = wholeNumberError(draft[key], min, max);
      return error ? [[key, error]] : [];
    }),
  );
}

/**
 * What to send when a timeout differs from the current ones, otherwise undefined. It names the
 * timeouts that are already set too, because the emulator resets the ones that are left out.
 */
export function idleTimeoutChange(
  draft: IdleTimeoutDraft,
  current: IdleTimeouts,
): Partial<Record<IdleTimeoutKey, number>> | undefined {
  const initial = toIdleTimeoutDraft(current);
  const isChanged = (key: IdleTimeoutKey) => draft[key].trim() !== initial[key];
  if (!IDLE_TIMEOUT_FIELDS.some(({ key }) => isChanged(key))) return undefined;
  return Object.fromEntries(
    IDLE_TIMEOUT_FIELDS.filter(({ key }) => isChanged(key) || current[key] !== null).map(
      ({ key }) => [key, Number(draft[key])],
    ),
  );
}
