/** Mirrors the API's security area (apps/api/src/services/cognito/security). */

import type { ThreatProtectionMode } from '../cognito-types';

export interface WebAclSummary {
  name: string;
  arn: string;
  description: string | null;
}

export interface ThreatProtectionModes {
  standardAuthMode: ThreatProtectionMode;
  /** The API takes no "OFF" here: custom authentication can only be turned on. */
  customAuthMode: ThreatProtectionMode;
}

export type CompromisedCredentialsEvent = 'SIGN_IN' | 'SIGN_UP' | 'PASSWORD_CHANGE';
export type RiskAction = 'NO_ACTION' | 'MFA_IF_CONFIGURED' | 'MFA_REQUIRED' | 'BLOCK';

export interface RiskResponse {
  action: RiskAction;
  notify: boolean;
}

export interface NotificationTemplate {
  subject: string;
  htmlBody: string | null;
  textBody: string | null;
}

/** A template that is null is Cognito's own. */
export interface RiskNotification {
  sourceArn: string;
  from: string | null;
  replyTo: string | null;
  blockEmail: NotificationTemplate | null;
  mfaEmail: NotificationTemplate | null;
  noActionEmail: NotificationTemplate | null;
}

export interface CompromisedCredentials {
  action: 'BLOCK' | 'NO_ACTION';
  events: CompromisedCredentialsEvent[];
}

/** A setting that is null follows Cognito's default. */
export interface RiskSettings {
  compromisedCredentials: CompromisedCredentials | null;
  lowRisk: RiskResponse | null;
  mediumRisk: RiskResponse | null;
  highRisk: RiskResponse | null;
  notification: RiskNotification | null;
  allowedIpRanges: string[];
  blockedIpRanges: string[];
}

export interface RiskSettingsChanges extends Partial<RiskSettings> {
  /** The settings that the form was opened with. */
  loaded: RiskSettings;
}

export type LogDestinationType = 'LOG_GROUP' | 'S3_BUCKET' | 'FIREHOSE_STREAM';

export interface LogDestination {
  type: LogDestinationType;
  arn: string;
}

/** An object, so that a query without a destination still has data. */
export interface UserActivityLogs {
  destination: LogDestination | null;
}
