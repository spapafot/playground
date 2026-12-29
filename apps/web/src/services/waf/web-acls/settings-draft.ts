import { changedFields } from '../../../utils/changed-fields';
import type { FieldTexts } from '../../../utils/edited-form';
import {
  type ActionDraft,
  type ActionErrors,
  describeAction,
  findActionErrors,
  hasActionErrors,
  toAction,
  toActionDraft,
} from '../rules/action-draft';
import type { SettingsEdit, WebAclDetail, WebAclSettings } from '../waf-types';

/** What WAF uses for a web ACL without an own immunity time, in seconds. */
const DEFAULT_IMMUNITY_TIME = 300;
const IMMUNITY_TIME_MAX = 259_200;
const CAPTCHA_IMMUNITY_TIME_MIN = 60;
const CHALLENGE_IMMUNITY_TIME_MIN = 300;
const DESCRIPTION_LENGTH_MAX = 256;
/** The characters that WAF takes. A description has at least three of them. */
const DESCRIPTION_PATTERN = /^[\w+=:#@/\-,.][\w+=:#@/\-,.\s]+[\w+=:#@/\-,.]$/;
const DOMAIN_PATTERN = /^[a-z\d]([\w-]*[a-z\d])?(\.[a-z\d]([\w-]*[a-z\d])?)+$/i;

/** The fields of the panel "Manage details". */
export interface SettingsDraft {
  description: string;
  defaultAction: ActionDraft;
  captchaImmunityTime: string;
  challengeImmunityTime: string;
  tokenDomains: string[];
}

export interface SettingsErrors {
  description?: string;
  defaultAction?: ActionErrors;
  captchaImmunityTime?: string;
  challengeImmunityTime?: string;
  /** By the position of the domain. */
  tokenDomains?: (string | undefined)[];
}

/** The settings as the API stores them, to say what the form was opened with. */
export function toWebAclSettings({ description, document }: WebAclDetail) {
  return {
    description,
    defaultAction: document.DefaultAction ?? {},
    captchaImmunityTime: document.CaptchaConfig?.ImmunityTimeProperty?.ImmunityTime ?? null,
    challengeImmunityTime: document.ChallengeConfig?.ImmunityTimeProperty?.ImmunityTime ?? null,
    tokenDomains: document.TokenDomains ?? [],
  } satisfies WebAclSettings;
}

export function toSettingsDraft(webAcl: WebAclDetail): SettingsDraft {
  const settings = toWebAclSettings(webAcl);
  return {
    description: settings.description ?? '',
    defaultAction: toActionDraft(settings.defaultAction, 'Allow'),
    captchaImmunityTime: String(settings.captchaImmunityTime ?? DEFAULT_IMMUNITY_TIME),
    challengeImmunityTime: String(settings.challengeImmunityTime ?? DEFAULT_IMMUNITY_TIME),
    tokenDomains: settings.tokenDomains,
  };
}

export function findDescriptionError(description: string): string | undefined {
  const text = description.trim();
  if (text.length > DESCRIPTION_LENGTH_MAX) {
    return `The description can have up to ${DESCRIPTION_LENGTH_MAX} characters.`;
  }
  if (!text || DESCRIPTION_PATTERN.test(text)) return undefined;
  return 'Enter at least 3 characters. Valid characters are A-Z, a-z, 0-9, spaces and + = : # @ / - , . _';
}

function findImmunityTimeError(value: string, min: number): string | undefined {
  const time = Number(value);
  const isValid = value.trim() !== '' && Number.isInteger(time);
  return isValid && time >= min && time <= IMMUNITY_TIME_MAX
    ? undefined
    : `Enter a whole number from ${min} to ${IMMUNITY_TIME_MAX.toLocaleString('en-US')} seconds.`;
}

export function findSettingsErrors(draft: SettingsDraft): SettingsErrors {
  return {
    description: findDescriptionError(draft.description),
    defaultAction: findActionErrors(draft.defaultAction),
    captchaImmunityTime: findImmunityTimeError(
      draft.captchaImmunityTime,
      CAPTCHA_IMMUNITY_TIME_MIN,
    ),
    challengeImmunityTime: findImmunityTimeError(
      draft.challengeImmunityTime,
      CHALLENGE_IMMUNITY_TIME_MIN,
    ),
    tokenDomains: draft.tokenDomains.map((domain) =>
      DOMAIN_PATTERN.test(domain.trim())
        ? undefined
        : 'Enter a domain name without a protocol, such as example.com.',
    ),
  };
}

export function hasSettingsErrors(errors: SettingsErrors): boolean {
  const { description, defaultAction, captchaImmunityTime, challengeImmunityTime } = errors;
  return (
    Boolean(description ?? captchaImmunityTime ?? challengeImmunityTime) ||
    (defaultAction !== undefined && hasActionErrors(defaultAction)) ||
    Boolean(errors.tokenDomains?.some(Boolean))
  );
}

/** What the fields say, to name the stored values that a second save replaces. */
export function describeSettings(draft: SettingsDraft): FieldTexts {
  return {
    Description: draft.description,
    'Default action': describeAction(draft.defaultAction),
    'CAPTCHA immunity time': draft.captchaImmunityTime,
    'Challenge immunity time': draft.challengeImmunityTime,
    'Token domains': draft.tokenDomains.join(', '),
  };
}

function toSettings(draft: Partial<SettingsDraft>, webAcl: WebAclDetail): WebAclSettings {
  const { description, defaultAction, captchaImmunityTime, challengeImmunityTime, tokenDomains } =
    draft;
  return {
    ...(description !== undefined && { description: description.trim() || null }),
    ...(defaultAction && {
      defaultAction: toAction(defaultAction, webAcl.document.DefaultAction),
    }),
    ...(captchaImmunityTime !== undefined && { captchaImmunityTime: Number(captchaImmunityTime) }),
    ...(challengeImmunityTime !== undefined && {
      challengeImmunityTime: Number(challengeImmunityTime),
    }),
    ...(tokenDomains && { tokenDomains: tokenDomains.map((domain) => domain.trim()) }),
  };
}

/** Only the settings that the user changed, each with the stored value that the form showed. */
export function toSettingsEdit(
  webAcl: WebAclDetail,
  opened: SettingsDraft,
  values: SettingsDraft,
): SettingsEdit {
  const settings = toSettings(changedFields(opened, values), webAcl);
  const stored = toWebAclSettings(webAcl);
  const loaded = Object.fromEntries(
    (Object.keys(settings) as (keyof typeof stored)[]).map((name) => [name, stored[name]]),
  );
  return { settings, loaded };
}
