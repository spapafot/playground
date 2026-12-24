import type { StatusIndicatorProps } from '@cloudscape-design/components/status-indicator';

import { EMPTY_VALUE } from '../../../config';
import type { UserAuthEvent } from './users-groups-types';

const EVENT_TYPE_LABELS: Record<string, string> = {
  SignIn: 'Sign-in',
  SignUp: 'Sign-up',
  ForgotPassword: 'Forgot password',
  PasswordChange: 'Password change',
  ResendCode: 'Resend code',
};

export function eventTypeLabel(eventType: string | null): string {
  if (eventType === null) return EMPTY_VALUE;
  return EVENT_TYPE_LABELS[eventType] ?? eventType;
}

interface StatusDisplay {
  type: StatusIndicatorProps.Type;
  label: string;
}

const RESPONSE_DISPLAYS: Record<string, StatusDisplay> = {
  Pass: { type: 'success', label: 'Pass' },
  Fail: { type: 'error', label: 'Fail' },
  InProgress: { type: 'in-progress', label: 'In progress' },
};

export function eventResponseDisplay(response: string | null): StatusDisplay {
  return RESPONSE_DISPLAYS[response ?? ''] ?? { type: 'info', label: response ?? EMPTY_VALUE };
}

const RISK_LABELS: Record<string, string> = {
  NoRisk: 'No risk',
  AccountTakeover: 'Account takeover',
  Block: 'Blocked',
};

/** The decision with its level, and whether the password was found in a leak. */
export function riskLabel(
  event: Pick<UserAuthEvent, 'riskDecision' | 'riskLevel' | 'compromisedCredentialsDetected'>,
): string {
  const decision = event.riskDecision ?? '';
  const parts = [
    event.riskDecision === null ? null : (RISK_LABELS[decision] ?? decision),
    event.riskLevel === null ? null : `${event.riskLevel.toLowerCase()} level`,
    event.compromisedCredentialsDetected ? 'compromised credentials' : null,
  ].filter((part) => part !== null);
  return parts.length > 0 ? parts.join(', ') : EMPTY_VALUE;
}
