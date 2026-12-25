import type { ThreatProtectionMode } from '../../cognito-types';
import type {
  CompromisedCredentialsEvent,
  RiskAction,
  RiskResponse,
  RiskSettings,
} from '../security-types';

export const COGNITO_DEFAULTS_TEXT = 'Cognito defaults';

export const ENFORCEMENT_LABELS: Record<ThreatProtectionMode, string> = {
  OFF: 'No enforcement',
  AUDIT: 'Audit only',
  ENFORCED: 'Full function',
};

export const EVENT_LABELS: Record<CompromisedCredentialsEvent, string> = {
  SIGN_IN: 'Sign-in',
  SIGN_UP: 'Sign-up',
  PASSWORD_CHANGE: 'Password change',
};
export const COMPROMISED_CREDENTIALS_EVENTS = Object.keys(
  EVENT_LABELS,
) as CompromisedCredentialsEvent[];

/** From the least to the most restrictive response. */
export const RISK_ACTIONS: readonly RiskAction[] = [
  'NO_ACTION',
  'MFA_IF_CONFIGURED',
  'MFA_REQUIRED',
  'BLOCK',
];

export const RISK_ACTION_LABELS: Record<RiskAction, string> = {
  NO_ACTION: 'Allow sign-in',
  MFA_IF_CONFIGURED: 'Optional MFA',
  MFA_REQUIRED: 'Require MFA',
  BLOCK: 'Block sign-in',
};

export const RISK_ACTION_DESCRIPTIONS: Record<RiskAction, string> = {
  NO_ACTION: 'Users sign in without an additional factor.',
  MFA_IF_CONFIGURED: 'Users who have set up an additional factor must use it.',
  MFA_REQUIRED: 'Users must use an additional factor. Users without one are blocked.',
  BLOCK: 'Cognito refuses the sign-in.',
};

/** From the lowest to the highest risk. */
export const RISK_LEVELS = ['lowRisk', 'mediumRisk', 'highRisk'] as const;
export type RiskLevel = (typeof RISK_LEVELS)[number];

export const RISK_LEVEL_LABELS: Record<RiskLevel, string> = {
  lowRisk: 'Low risk',
  mediumRisk: 'Medium risk',
  highRisk: 'High risk',
};

export const SETTING_LABELS: Record<keyof RiskSettings, string> = {
  compromisedCredentials: 'Compromised credentials',
  ...RISK_LEVEL_LABELS,
  notification: 'Email messages',
  allowedIpRanges: 'Always-allow',
  blockedIpRanges: 'Always-block',
};

export function formatRiskResponse(response: RiskResponse | null): string {
  if (!response) return COGNITO_DEFAULTS_TEXT;
  const label = RISK_ACTION_LABELS[response.action];
  return response.notify ? `${label}, notify user` : label;
}

export function formatCompromisedCredentials(settings: RiskSettings): {
  events: string;
  response: string;
} {
  const { compromisedCredentials } = settings;
  if (!compromisedCredentials) {
    return { events: COGNITO_DEFAULTS_TEXT, response: COGNITO_DEFAULTS_TEXT };
  }
  return {
    events: compromisedCredentials.events.map((event) => EVENT_LABELS[event]).join(', '),
    response: RISK_ACTION_LABELS[compromisedCredentials.action],
  };
}
