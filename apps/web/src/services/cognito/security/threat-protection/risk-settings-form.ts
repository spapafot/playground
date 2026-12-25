import { changedFields } from '../../../../utils/changed-fields';
import { parseFromAddress } from '../../authentication/authentication-format';
import { optionalText, validateEmailAddress } from '../../authentication/authentication-validation';
import type {
  NotificationTemplate,
  RiskNotification,
  RiskResponse,
  RiskSettings,
} from '../security-types';
import { validateIpRange } from './ip-range';
import {
  RISK_ACTIONS,
  RISK_LEVEL_LABELS,
  RISK_LEVELS,
  type RiskLevel,
} from './threat-protection-format';

const MAX_IP_RANGES = 200;
const MAX_SUBJECT_LENGTH = 140;
const MIN_BODY_LENGTH = 6;
const MAX_BODY_LENGTH = 20_000;

function isSame(first: unknown, second: unknown): boolean {
  return Object.keys(changedFields({ value: first }, { value: second })).length === 0;
}

export const NOTIFICATION_TEMPLATES = ['noActionEmail', 'mfaEmail', 'blockEmail'] as const;
export type NotificationTemplateName = (typeof NOTIFICATION_TEMPLATES)[number];

/** The notification as its fields show it; the SES identity follows from the address. */
export interface NotificationFields extends Pick<RiskNotification, NotificationTemplateName> {
  fromAddress: string;
  senderName: string;
  replyTo: string;
}

export interface RiskSettingsFormValue extends Omit<RiskSettings, 'notification'> {
  notification: NotificationFields;
}

export interface TemplateErrors {
  subject?: string;
  htmlBody?: string;
  textBody?: string;
}

export interface RiskSettingsErrors {
  events?: string;
  /** Under the response of a level. */
  levels: Partial<Record<RiskLevel, string>>;
  fromAddress?: string;
  senderName?: string;
  replyTo?: string;
  templates: Partial<Record<NotificationTemplateName, TemplateErrors>>;
  /** One entry per range, undefined for a valid one. */
  allowedIpRanges: (string | undefined)[];
  blockedIpRanges: (string | undefined)[];
  ipRangeCount?: string;
}

/** What a pool or an app client without a risk configuration has. */
export const DEFAULT_RISK_SETTINGS: RiskSettings = {
  compromisedCredentials: null,
  lowRisk: null,
  mediumRisk: null,
  highRisk: null,
  notification: null,
  allowedIpRanges: [],
  blockedIpRanges: [],
};

/** The response that a level gets when the user leaves the Cognito defaults, which it equals. */
export const DEFAULT_RESPONSE: RiskResponse = { action: 'BLOCK', notify: false };

function toNotificationFields(notification: RiskNotification | null): NotificationFields {
  const { address, senderName } = parseFromAddress(
    notification?.from ?? null,
    notification?.sourceArn ?? null,
  );
  return {
    fromAddress: address ?? '',
    senderName: senderName ?? '',
    replyTo: notification?.replyTo ?? '',
    noActionEmail: notification?.noActionEmail ?? null,
    mfaEmail: notification?.mfaEmail ?? null,
    blockEmail: notification?.blockEmail ?? null,
  };
}

export function toFormValue(settings: RiskSettings): RiskSettingsFormValue {
  return { ...settings, notification: toNotificationFields(settings.notification) };
}

export function notifiesUsers(value: Pick<RiskSettings, RiskLevel>): boolean {
  return RISK_LEVELS.some((level) => value[level]?.notify);
}

export function hasCustomResponses(value: Pick<RiskSettings, RiskLevel>): boolean {
  return RISK_LEVELS.some((level) => value[level] !== null);
}

/** Whether a configuration says nothing, which Cognito cannot tell from having none. */
export function isAllDefaults(settings: RiskSettings): boolean {
  return (
    settings.compromisedCredentials === null &&
    !hasCustomResponses(settings) &&
    settings.notification === null &&
    settings.allowedIpRanges.length + settings.blockedIpRanges.length === 0
  );
}

/** "arn:aws:ses:<region>:<account>:identity/<address>", in the Region and account of the pool. */
function sesIdentityArn(poolArn: string, address: string): string {
  const [, partition, , region, account] = poolArn.split(':');
  return `arn:${partition}:ses:${region}:${account}:identity/${address}`;
}

function toNotification(
  fields: NotificationFields,
  shown: RiskNotification | null,
  poolArn: string,
): RiskNotification | null {
  if (isSame(fields, toNotificationFields(shown))) return shown;
  const before = parseFromAddress(shown?.from ?? null, shown?.sourceArn ?? null);
  const fromAddress = fields.fromAddress.trim();
  const senderName = optionalText(fields.senderName);
  // The identity can be a whole domain, so an address that did not change keeps the one it has
  const hasSameAddress = shown !== null && before.address === fromAddress;
  const hasSameFrom = hasSameAddress && before.senderName === senderName;
  return {
    sourceArn: hasSameAddress ? shown.sourceArn : sesIdentityArn(poolArn, fromAddress),
    from: hasSameFrom ? shown.from : senderName ? `${senderName} <${fromAddress}>` : fromAddress,
    replyTo: optionalText(fields.replyTo),
    noActionEmail: fields.noActionEmail,
    mfaEmail: fields.mfaEmail,
    blockEmail: fields.blockEmail,
  };
}

/**
 * The settings to save. Fields that the form does not show keep what it was opened with. `shown`
 * is the notification that the fields were filled from: an app client starts with its pool's.
 */
export function toRiskSettings(
  value: RiskSettingsFormValue,
  opened: RiskSettings,
  poolArn: string,
  shown: RiskNotification | null = opened.notification,
): RiskSettings {
  const settings: RiskSettings = {
    ...value,
    notification: opened.notification,
    allowedIpRanges: value.allowedIpRanges.map((range) => range.trim()),
    blockedIpRanges: value.blockedIpRanges.map((range) => range.trim()),
  };
  if (!hasCustomResponses(value)) {
    // Without a response there is nothing to notify about
    return { ...settings, notification: hasCustomResponses(opened) ? null : opened.notification };
  }
  if (!notifiesUsers(value)) return settings;
  return {
    ...settings,
    notification: toNotification(value.notification, shown, poolArn),
  };
}

type FormSettings = RiskSettingsFormValue;

/** The user cannot be asked to repair settings that the form was opened with. */
function validateLevels(value: FormSettings, opened: FormSettings): RiskSettingsErrors['levels'] {
  const errors: RiskSettingsErrors['levels'] = {};
  RISK_LEVELS.forEach((level, index) => {
    const lower = RISK_LEVELS[index - 1];
    const response = value[level];
    const lowerResponse = lower && value[lower];
    if (!response || !lower || !lowerResponse) return;
    const isUntouched = isSame([response, lowerResponse], [opened[level], opened[lower]]);
    if (isUntouched) return;
    if (RISK_ACTIONS.indexOf(response.action) < RISK_ACTIONS.indexOf(lowerResponse.action)) {
      errors[level] =
        `Choose a response that is at least as restrictive as the one for ${RISK_LEVEL_LABELS[lower].toLowerCase()}.`;
    }
  });
  return errors;
}

function validateIpRanges(
  ranges: readonly string[],
  opened: readonly string[],
): (string | undefined)[] {
  return ranges.map((range, index) => {
    const earlier = ranges.slice(0, index);
    if (opened.includes(range) && !earlier.includes(range)) return undefined;
    return validateIpRange(range, earlier);
  });
}

function validateBody(body: string | null): string | undefined {
  if (body === null) return undefined;
  if (body.length >= MIN_BODY_LENGTH && body.length <= MAX_BODY_LENGTH) return undefined;
  return `Enter ${MIN_BODY_LENGTH} to ${MAX_BODY_LENGTH.toLocaleString('en-US')} characters.`;
}

function validateTemplate(template: NotificationTemplate | null): TemplateErrors | undefined {
  if (!template) return undefined;
  const subjectLength = template.subject.trim().length;
  const hasBody = template.htmlBody !== null || template.textBody !== null;
  const errors: TemplateErrors = {
    subject:
      subjectLength === 0 || subjectLength > MAX_SUBJECT_LENGTH
        ? `Enter 1 to ${MAX_SUBJECT_LENGTH} characters.`
        : undefined,
    htmlBody: hasBody ? validateBody(template.htmlBody) : 'Enter an HTML or a plaintext message.',
    textBody: validateBody(template.textBody),
  };
  return Object.values(errors).some(Boolean) ? errors : undefined;
}

function validateNotification(
  { notification, ...value }: FormSettings,
  { notification: opened, ...openedValue }: FormSettings,
): Pick<RiskSettingsErrors, 'fromAddress' | 'senderName' | 'replyTo' | 'templates'> {
  if (!notifiesUsers(value)) return { templates: {} };
  // Users can be notified already although no address is stored
  const isNew = !notifiesUsers(openedValue);
  const { fromAddress, senderName, replyTo } = notification;
  return {
    fromAddress:
      isNew || fromAddress !== opened.fromAddress
        ? validateEmailAddress(fromAddress, true)
        : undefined,
    senderName:
      senderName !== opened.senderName && /[<>]/.test(senderName)
        ? 'The sender name cannot contain < or >.'
        : undefined,
    replyTo: replyTo === opened.replyTo ? undefined : validateEmailAddress(replyTo, false),
    templates: Object.fromEntries(
      NOTIFICATION_TEMPLATES.flatMap((name) => {
        if (isSame(notification[name], opened[name])) return [];
        const errors = validateTemplate(notification[name]);
        return errors ? [[name, errors]] : [];
      }),
    ),
  };
}

/** Checks what the user changed since the form was opened with `opened`. */
export function validateRiskSettings(
  value: RiskSettingsFormValue,
  openedSettings: RiskSettings,
): RiskSettingsErrors {
  const opened = toFormValue(openedSettings);
  const hasTooManyRanges = (['allowedIpRanges', 'blockedIpRanges'] as const).some(
    (list) => value[list].length > Math.max(MAX_IP_RANGES, opened[list].length),
  );
  return {
    events:
      value.compromisedCredentials?.events.length === 0 ? 'Choose at least one event.' : undefined,
    levels: validateLevels(value, opened),
    ...validateNotification(value, opened),
    allowedIpRanges: validateIpRanges(value.allowedIpRanges, opened.allowedIpRanges),
    blockedIpRanges: validateIpRanges(value.blockedIpRanges, opened.blockedIpRanges),
    ipRangeCount: hasTooManyRanges
      ? `Each list can have up to ${MAX_IP_RANGES} IP address ranges.`
      : undefined,
  };
}

export function hasErrors(errors: RiskSettingsErrors): boolean {
  return Object.values(errors).some((error: unknown) => {
    if (Array.isArray(error)) return error.some(Boolean);
    if (typeof error === 'object' && error !== null) return Object.keys(error).length > 0;
    return error !== undefined;
  });
}
