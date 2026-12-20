import type { RestStage } from '../apigateway-types';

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
  logging: StageLogging;
  throttling: StageThrottling;
  accessLog: AccessLogSettings | null;
  canary: CanarySettings | null;
}

export interface StageSettingsInput {
  description: string;
  tracingEnabled: boolean;
  clientCertificateId: string | null;
  logging: StageLogging;
  throttling: { enabled: boolean; rateLimit: number; burstLimit: number };
  accessLog: AccessLogSettings | null;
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
