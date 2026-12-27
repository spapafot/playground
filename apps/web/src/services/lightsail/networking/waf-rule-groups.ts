// The WAF rule groups of a distribution and the settings of the three that need some.
import type {
  DistributionWaf,
  WafResponseCodes,
  WafRuleGroup,
  WafRuleGroupSettings,
} from './networking-types';

const MEDIUM_PLAN = 'medium_1_0';
const LARGE_PLAN = 'large_1_0';
const MAX_PATH_LENGTH = 256;
const MAX_FIELD_LENGTH = 512;
const MAX_STATUS_CODES = 10;
const MAX_STATUS_CODE = 999;
const NO_VALUE = 'none';

/** What a rule group has to know about the application before it can be turned on. */
export type WafSettingsKind = 'login' | 'sign-up' | 'bots';

export interface WafRuleGroupInfo {
  name: string;
  label: string;
  description: string;
  /** Only with the largest plan. */
  needsLargePlan: boolean;
  settingsKind?: WafSettingsKind;
}

export const WAF_RULE_GROUPS: readonly WafRuleGroupInfo[] = [
  {
    name: 'AWSManagedRulesCommonRuleSet',
    label: 'Core rule set',
    description: 'Blocks common attacks on web applications.',
    needsLargePlan: false,
  },
  {
    name: 'AWSManagedRulesKnownBadInputsRuleSet',
    label: 'Known bad inputs',
    description: 'Blocks requests that look for known weak points.',
    needsLargePlan: false,
  },
  {
    name: 'AWSManagedRulesAnonymousIpList',
    label: 'Anonymous IP list',
    description: 'Blocks viewers behind a VPN, a proxy or another service that hides them.',
    needsLargePlan: false,
  },
  {
    name: 'AWSManagedRulesAdminProtectionRuleSet',
    label: 'Admin protection',
    description: 'Blocks access to pages for administrators.',
    needsLargePlan: true,
  },
  {
    name: 'AWSManagedRulesSQLiRuleSet',
    label: 'SQL database',
    description: 'Blocks SQL injection.',
    needsLargePlan: true,
  },
  {
    name: 'AWSManagedRulesLinuxRuleSet',
    label: 'Linux operating system',
    description: 'Blocks attacks on Linux, such as reading its files.',
    needsLargePlan: true,
  },
  {
    name: 'AWSManagedRulesUnixRuleSet',
    label: 'POSIX operating system',
    description: 'Blocks attacks on POSIX systems, such as running commands.',
    needsLargePlan: true,
  },
  {
    name: 'AWSManagedRulesWindowsRuleSet',
    label: 'Windows operating system',
    description: 'Blocks attacks on Windows, such as running PowerShell commands.',
    needsLargePlan: true,
  },
  {
    name: 'AWSManagedRulesPHPRuleSet',
    label: 'PHP application',
    description: 'Blocks attacks on PHP, such as calls of unsafe functions.',
    needsLargePlan: true,
  },
  {
    name: 'AWSManagedRulesWordPressRuleSet',
    label: 'WordPress application',
    description: 'Blocks attacks on WordPress sites.',
    needsLargePlan: true,
  },
  {
    name: 'AWSManagedRulesAmazonIpReputationList',
    label: 'Amazon IP reputation list',
    description: 'Blocks addresses that Amazon knows for bots and attacks.',
    needsLargePlan: true,
  },
  {
    name: 'AWSManagedRulesATPRuleSet',
    label: 'Account takeover prevention',
    description: 'Watches the login page for stolen passwords.',
    needsLargePlan: true,
    settingsKind: 'login',
  },
  {
    name: 'AWSManagedRulesACFPRuleSet',
    label: 'Account creation fraud prevention',
    description: 'Watches the sign-up page for fake accounts.',
    needsLargePlan: true,
    settingsKind: 'sign-up',
  },
  {
    name: 'AWSManagedRulesBotControlRuleSet',
    label: 'Bot control',
    description: 'Watches and limits requests of bots.',
    needsLargePlan: true,
    settingsKind: 'bots',
  },
];

export function offersWaf(bundleId: string | null): boolean {
  return bundleId === MEDIUM_PLAN || bundleId === LARGE_PLAN;
}

/** Why a rule group can't be turned on with a plan; null when it can. */
export function ruleGroupBlocker(group: WafRuleGroupInfo, bundleId: string | null): string | null {
  if (!offersWaf(bundleId)) return 'The plan of this distribution does not include WAF.';
  return group.needsLargePlan && bundleId !== LARGE_PLAN
    ? 'This rule group needs the largest distribution plan.'
    : null;
}

/** What is on now and not part of a plan. */
export interface WafOutsidePlan {
  /** All of WAF, or the names of some rule groups. */
  toTurnOff: 'all' | string[];
  /** The labels of the rule groups that go off. */
  ruleGroups: string[];
}

/**
 * The protection that has to go off with a plan; null for none. Lightsail lets it stay on after a
 * change of the plan, but then refuses every other change of the distribution.
 */
export function wafOutsidePlan(
  waf: DistributionWaf,
  bundleId: string | null,
): WafOutsidePlan | null {
  if (!waf.isEnabled) return null;
  const isOn = new Set(waf.ruleGroups.map(({ name }) => name));
  const groups = listedRuleGroups(waf.ruleGroups).filter(
    (group) => isOn.has(group.name) && ruleGroupBlocker(group, bundleId) !== null,
  );
  const ruleGroups = groups.map(({ label }) => label);
  if (!offersWaf(bundleId)) return { toTurnOff: 'all', ruleGroups };
  return groups.length > 0 ? { toTurnOff: groups.map(({ name }) => name), ruleGroups } : null;
}

/** The offered rule groups, and those that are on without being offered. */
export function listedRuleGroups(stored: readonly WafRuleGroup[]): WafRuleGroupInfo[] {
  const offered = new Set(WAF_RULE_GROUPS.map(({ name }) => name));
  const others = stored
    .filter(({ name }) => !offered.has(name))
    .map(({ name }) => ({ name, label: name, description: '', needsLargePlan: false }));
  return [...WAF_RULE_GROUPS, ...others];
}

export type WafPayloadType = 'JSON' | 'FORM_ENCODED';
export type WafInspectionLevel = 'COMMON' | 'TARGETED';

export const PAYLOAD_TYPE_LABELS: Record<WafPayloadType, string> = {
  JSON: 'JSON',
  FORM_ENCODED: 'Form encoded',
};
export const INSPECTION_LEVEL_LABELS: Record<WafInspectionLevel, string> = {
  COMMON: 'Common',
  TARGETED: 'Targeted',
};

export interface WafSettingsDraft {
  loginPath: string;
  registrationPagePath: string;
  creationPath: string;
  /** Null when the stored settings do not name one. */
  payloadType: WafPayloadType | null;
  usernameField: string;
  passwordField: string;
  /** Also counts how many attempts succeed and fail. */
  inspectsResponses: boolean;
  /** "200, 302" */
  successCodes: string;
  failureCodes: string;
  inspectionLevel: WafInspectionLevel;
}

export type WafSettingsErrors = Partial<Record<keyof WafSettingsDraft, string>>;

/** The fields that an error is about, for errorsOfChanges. */
export const WAF_ERROR_SOURCES: Partial<
  Record<keyof WafSettingsDraft, readonly (keyof WafSettingsDraft)[]>
> = {
  usernameField: ['payloadType', 'usernameField'],
  passwordField: ['payloadType', 'passwordField'],
  successCodes: ['inspectsResponses', 'successCodes'],
  failureCodes: ['inspectsResponses', 'successCodes', 'failureCodes'],
};

function toPayloadType(stored: string | null): WafPayloadType | null {
  return stored === 'JSON' || stored === 'FORM_ENCODED' ? stored : null;
}

export function toWafSettingsDraft(stored: WafRuleGroup | undefined): WafSettingsDraft {
  const { atpConfig, acfpConfig, botControlConfig } = stored ?? {};
  const application = atpConfig ?? acfpConfig;
  const inspection = application?.responseInspection;
  return {
    loginPath: atpConfig?.loginPath ?? '',
    registrationPagePath: acfpConfig?.registrationPagePath ?? '',
    creationPath: acfpConfig?.creationPath ?? '',
    payloadType: application ? toPayloadType(application.payloadType) : 'JSON',
    usernameField: atpConfig?.usernameField ?? '',
    passwordField: atpConfig?.passwordField ?? '',
    inspectsResponses: Boolean(inspection),
    successCodes: (inspection?.successCodes ?? []).join(', '),
    failureCodes: (inspection?.failureCodes ?? []).join(', '),
    inspectionLevel: botControlConfig?.inspectionLevel === 'TARGETED' ? 'TARGETED' : 'COMMON',
  };
}

function parseCodes(text: string): number[] {
  return text
    .split(/[\s,]+/)
    .filter(Boolean)
    .map(Number);
}

function pathError(path: string): string | undefined {
  const text = path.trim();
  return text.startsWith('/') && text.length <= MAX_PATH_LENGTH
    ? undefined
    : `Enter a path that starts with /, up to ${MAX_PATH_LENGTH} characters.`;
}

function fieldError(field: string, payloadType: WafPayloadType | null): string | undefined {
  const text = field.trim();
  if (!text || text.length > MAX_FIELD_LENGTH) {
    return `Enter the name of the field, up to ${MAX_FIELD_LENGTH} characters.`;
  }
  return payloadType === 'JSON' && !text.startsWith('/')
    ? 'Start the field of a JSON payload with /, such as /form/username.'
    : undefined;
}

function codesError(text: string): string | undefined {
  const codes = parseCodes(text);
  const areValid = codes.every(
    (code) => Number.isInteger(code) && code >= 0 && code <= MAX_STATUS_CODE,
  );
  return areValid && codes.length > 0 && codes.length <= MAX_STATUS_CODES
    ? undefined
    : `Enter 1 to ${MAX_STATUS_CODES} status codes from 0 to ${MAX_STATUS_CODE}, separated by commas.`;
}

export function wafSettingsErrors(
  kind: WafSettingsKind,
  draft: WafSettingsDraft,
): WafSettingsErrors {
  if (kind === 'bots') return {};
  const errors: WafSettingsErrors =
    kind === 'login'
      ? {
          loginPath: pathError(draft.loginPath),
          usernameField: fieldError(draft.usernameField, draft.payloadType),
          passwordField: fieldError(draft.passwordField, draft.payloadType),
        }
      : {
          registrationPagePath: pathError(draft.registrationPagePath),
          creationPath: pathError(draft.creationPath),
        };
  if (!draft.payloadType) errors.payloadType = 'Choose a payload type.';
  if (draft.inspectsResponses) {
    const successCodes = parseCodes(draft.successCodes);
    errors.successCodes = codesError(draft.successCodes);
    errors.failureCodes =
      codesError(draft.failureCodes) ??
      (parseCodes(draft.failureCodes).some((code) => successCodes.includes(code))
        ? 'A status code means success or failure, not both.'
        : undefined);
  }
  return Object.fromEntries(Object.entries(errors).filter(([, message]) => message !== undefined));
}

export function toWafRuleGroupSettings(
  kind: WafSettingsKind,
  draft: WafSettingsDraft,
): WafRuleGroupSettings {
  if (kind === 'bots') return { botControlConfig: { inspectionLevel: draft.inspectionLevel } };
  const payloadType = draft.payloadType ?? undefined;
  const responseInspection: WafResponseCodes | undefined = draft.inspectsResponses
    ? {
        successCodes: parseCodes(draft.successCodes),
        failureCodes: parseCodes(draft.failureCodes),
      }
    : undefined;
  if (kind === 'login') {
    return {
      atpConfig: {
        loginPath: draft.loginPath.trim() || undefined,
        payloadType,
        usernameField: draft.usernameField.trim() || undefined,
        passwordField: draft.passwordField.trim() || undefined,
        responseInspection,
      },
    };
  }
  return {
    acfpConfig: {
      registrationPagePath: draft.registrationPagePath.trim() || undefined,
      creationPath: draft.creationPath.trim() || undefined,
      payloadType,
      responseInspection,
    },
  };
}

/** Every setting with its label, for the alert about stored settings that a save replaces. */
export function describeWafSettings(kind: WafSettingsKind, stored: WafRuleGroup): string {
  const draft = toWafSettingsDraft(stored);
  if (kind === 'bots') return `inspection level ${INSPECTION_LEVEL_LABELS[draft.inspectionLevel]}`;
  const parts =
    kind === 'login'
      ? [
          `login path ${draft.loginPath || NO_VALUE}`,
          `username field ${draft.usernameField || NO_VALUE}`,
          `password field ${draft.passwordField || NO_VALUE}`,
        ]
      : [
          `registration page path ${draft.registrationPagePath || NO_VALUE}`,
          `account creation path ${draft.creationPath || NO_VALUE}`,
        ];
  parts.push(
    `payload type ${draft.payloadType ? PAYLOAD_TYPE_LABELS[draft.payloadType] : NO_VALUE}`,
  );
  parts.push(
    draft.inspectsResponses
      ? `success codes ${draft.successCodes}, failure codes ${draft.failureCodes}`
      : 'no response inspection',
  );
  return parts.join(', ');
}
