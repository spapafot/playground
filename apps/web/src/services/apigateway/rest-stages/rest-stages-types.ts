import type { RestStage } from '../apigateway-types';
import type { MapChanges } from '../map-changes';

export type LoggingLevel = 'OFF' | 'ERROR' | 'INFO';

export interface StageLogging {
  level: LoggingLevel;
  dataTrace: boolean;
  detailedMetrics: boolean;
}

/** Null limits mean the stage has none of its own and follows the account's. */
export interface StageThrottling {
  enabled: boolean;
  rateLimit: number | null;
  burstLimit: number | null;
}

export interface AccessLogSettings {
  destinationArn: string;
  format: string;
}

export interface CanarySettings {
  percentTraffic: number;
  deploymentId: string | null;
  stageVariableOverrides: Record<string, string>;
  useStageCache: boolean;
}

export interface RestStageDetail extends RestStage {
  variables: Record<string, string>;
  tracingEnabled: boolean;
  clientCertificateId: string | null;
  /** The web ACL of AWS WAF that checks the requests to the stage. */
  webAclArn: string | null;
  logging: StageLogging;
  throttling: StageThrottling;
  accessLog: AccessLogSettings | null;
  canary: CanarySettings | null;
}

/** Only the settings that change, also inside the groups. Null turns a group off. */
export interface StageSettingsChanges {
  description?: string;
  tracingEnabled?: boolean;
  clientCertificateId?: string | null;
  webAclArn?: string | null;
  logging?: Partial<StageLogging>;
  throttling?: { rateLimit?: number; burstLimit?: number } | null;
  accessLog?: Partial<AccessLogSettings> | null;
  /** Whether a changed group was on; the API refuses the change when it is the other way by now. */
  loaded?: { throttling?: boolean; accessLog?: boolean };
}

/** Only the settings that change. */
export interface CanaryChanges {
  percentTraffic?: number;
  stageVariableOverrides?: MapChanges<string>;
}

export interface CanaryInput {
  percentTraffic: number;
  stageVariableOverrides: Record<string, string>;
  useStageCache: boolean;
}

export interface CreateStageInput {
  stageName: string;
  deploymentId: string;
  description: string;
  variables: Record<string, string>;
}

export interface RestDeployment {
  id: string;
  description: string | null;
  createdDate: string | null;
  /** Stages serving the deployment; a canary shows as "<stage> (canary)". */
  stages: string[];
}
