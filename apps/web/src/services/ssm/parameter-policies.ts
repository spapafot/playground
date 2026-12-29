import {
  type DateTimeValue,
  EMPTY_DATE_TIME,
  fromIso,
  isDateTimeComplete,
  utcToIso,
} from '../../components/date-time-value';
import { formatGmt } from './ssm-format';
import type { AwsParameterPolicy, ParameterPolicy } from './ssm-types';

const POLICY_VERSION = '1.0';
const MAX_POLICIES = 10;
const HOUR_MS = 60 * 60 * 1000;
const UNIT_MS: Readonly<Record<TimeUnit, number>> = { Hours: HOUR_MS, Days: 24 * HOUR_MS };
/** Six digits keep the time that they add up to a valid date. */
const AMOUNT_PATTERN = /^[1-9]\d{0,5}$/;
const AMOUNT_ERROR = 'Enter a whole number from 1 to 999999.';

export type TimeUnit = 'Hours' | 'Days';
export type ExpirationKind = 'none' | 'absolute' | 'relative';
export type NotificationType = 'ExpirationNotification' | 'NoChangeNotification';

/** Built without a capture: the console shows them only in an open menu. */
export const NOTIFICATION_TYPE_LABELS: Readonly<Record<NotificationType, string>> = {
  ExpirationNotification: 'Expiration notification',
  NoChangeNotification: 'No change notification',
};

export interface NotificationDraft {
  /** Null until the user chooses one. A row without a type and a value is not saved. */
  type: NotificationType | null;
  amount: string;
  unit: TimeUnit;
}

export interface PoliciesDraft {
  expiration: ExpirationKind;
  /** In UTC. */
  expiresAt: DateTimeValue;
  expiresIn: { amount: string; unit: TimeUnit };
  notifications: NotificationDraft[];
}

export interface PoliciesErrors {
  expiration?: string;
  /** By row. */
  notifications?: readonly (NotificationErrors | null)[];
  /** About all of them. */
  count?: string;
}

interface NotificationErrors {
  type?: string;
  amount?: string;
}

export const EMPTY_NOTIFICATION: NotificationDraft = { type: null, amount: '', unit: 'Hours' };

export const EMPTY_POLICIES: PoliciesDraft = {
  expiration: 'none',
  expiresAt: EMPTY_DATE_TIME,
  expiresIn: { amount: '', unit: 'Hours' },
  // The console opens with one empty row
  notifications: [EMPTY_NOTIFICATION],
};

function isEmptyRow({ type, amount }: NotificationDraft): boolean {
  return type === null && amount.trim() === '';
}

function parsePolicy(text: string): AwsParameterPolicy | null {
  try {
    const { Type, Version, Attributes } = JSON.parse(text) as Partial<AwsParameterPolicy>;
    if (typeof Type !== 'string' || typeof Attributes !== 'object') return null;
    return { Type, Version: Version ?? POLICY_VERSION, Attributes };
  } catch {
    return null;
  }
}

/** When the parameter deletes itself, in milliseconds, or null for never. */
export function expirationTime(policies: readonly ParameterPolicy[]): number | null {
  const expiration = policies
    .map(({ text }) => parsePolicy(text))
    .find((policy) => policy?.Type === 'Expiration');
  const time = Date.parse(expiration?.Attributes.Timestamp ?? '');
  return Number.isNaN(time) ? null : time;
}

function toUnit(unit: string | undefined): TimeUnit | null {
  return unit === 'Hours' || unit === 'Days' ? unit : null;
}

function toNotification({ Type, Attributes }: AwsParameterPolicy): NotificationDraft | null {
  if (Type !== 'ExpirationNotification' && Type !== 'NoChangeNotification') return null;
  const amount = Type === 'ExpirationNotification' ? Attributes.Before : Attributes.After;
  const unit = toUnit(Attributes.Unit);
  return amount === undefined || unit === null ? null : { type: Type, amount, unit };
}

function toUtcDateTime(timestamp: string | undefined): DateTimeValue | null {
  const date = new Date(timestamp ?? '');
  return Number.isNaN(date.getTime()) ? null : fromIso(date.toISOString());
}

/** The fields of stored policies, or null when the form has no fields for one of them. */
export function toPoliciesDraft(policies: readonly ParameterPolicy[]): PoliciesDraft | null {
  const draft: PoliciesDraft = { ...EMPTY_POLICIES, notifications: [] };
  for (const { text } of policies) {
    const policy = parsePolicy(text);
    if (policy?.Type === 'Expiration') {
      const expiresAt = toUtcDateTime(policy.Attributes.Timestamp);
      if (!expiresAt) return null;
      draft.expiration = 'absolute';
      draft.expiresAt = expiresAt;
      continue;
    }
    const notification = policy && toNotification(policy);
    if (!notification) return null;
    draft.notifications.push(notification);
  }
  return draft.notifications.length > 0 ? draft : { ...draft, notifications: [EMPTY_NOTIFICATION] };
}

function expirationError({ expiration, expiresAt, expiresIn }: PoliciesDraft): string | undefined {
  if (expiration === 'relative') {
    return AMOUNT_PATTERN.test(expiresIn.amount.trim()) ? undefined : AMOUNT_ERROR;
  }
  if (expiration === 'none') return undefined;
  if (!isDateTimeComplete(expiresAt)) return 'Enter a date and a time.';
  return new Date(utcToIso(expiresAt)) > new Date()
    ? undefined
    : 'Enter a time in the future. The parameter is deleted at this time.';
}

function notificationErrors(
  row: NotificationDraft,
  expiration: ExpirationKind,
): NotificationErrors | null {
  if (isEmptyRow(row)) return null;
  const errors: NotificationErrors = {};
  if (row.type === null) errors.type = 'Select a notification type.';
  if (row.type === 'ExpirationNotification' && expiration === 'none') {
    errors.type = 'This notification needs a parameter expiration.';
  }
  if (!AMOUNT_PATTERN.test(row.amount.trim())) errors.amount = AMOUNT_ERROR;
  return Object.keys(errors).length > 0 ? errors : null;
}

/** Undefined when the policies can be saved. */
export function validatePolicies(draft: PoliciesDraft): PoliciesErrors | undefined {
  const rows = draft.notifications.map((row) => notificationErrors(row, draft.expiration));
  const count =
    draft.notifications.filter((row) => !isEmptyRow(row)).length +
    (draft.expiration === 'none' ? 0 : 1);
  const errors: PoliciesErrors = {
    ...(expirationError(draft) && { expiration: expirationError(draft) }),
    ...(rows.some((row) => row !== null) && { notifications: rows }),
    ...(count > MAX_POLICIES && {
      count: `A parameter can have up to ${MAX_POLICIES} policies, with its expiration.`,
    }),
  };
  return Object.keys(errors).length > 0 ? errors : undefined;
}

/** Call it only with a valid draft. */
export function toAwsPolicies(draft: PoliciesDraft, now = new Date()): AwsParameterPolicy[] {
  const { expiration, expiresAt, expiresIn, notifications } = draft;
  const Timestamp =
    expiration === 'absolute'
      ? utcToIso(expiresAt)
      : new Date(now.getTime() + Number(expiresIn.amount) * UNIT_MS[expiresIn.unit]).toISOString();
  const expirations =
    expiration === 'none'
      ? []
      : [{ Type: 'Expiration', Version: POLICY_VERSION, Attributes: { Timestamp } }];
  return [
    ...expirations,
    ...notifications.flatMap(({ type, amount, unit }): AwsParameterPolicy[] => {
      if (type === null) return [];
      const amountName = type === 'ExpirationNotification' ? 'Before' : 'After';
      return [
        {
          Type: type,
          Version: POLICY_VERSION,
          Attributes: { [amountName]: amount.trim(), Unit: unit },
        },
      ];
    }),
  ];
}

function unitText(amount: string, unit: TimeUnit): string {
  const name = unit.toLowerCase();
  return `${amount} ${amount === '1' ? name.slice(0, -1) : name}`;
}

/** One stored policy in words, or its JSON when it is none of the three. */
export function describePolicy({ text }: ParameterPolicy): string {
  const policy = parsePolicy(text);
  if (policy?.Type === 'Expiration' && toUtcDateTime(policy.Attributes.Timestamp)) {
    return `Deletes the parameter on ${formatGmt(policy.Attributes.Timestamp ?? null)}`;
  }
  const notification = policy && toNotification(policy);
  if (!notification) return text;
  const time = unitText(notification.amount, notification.unit);
  return notification.type === 'ExpirationNotification'
    ? `Sends an event ${time} before the expiration`
    : `Sends an event when the parameter has not changed for ${time}`;
}

const EXPIRATION_LABEL = 'Expiration';

export function policyTypeLabel(type: string): string {
  if (type === 'ExpirationNotification' || type === 'NoChangeNotification') {
    return NOTIFICATION_TYPE_LABELS[type];
  }
  return type === 'Expiration' ? EXPIRATION_LABEL : type;
}
