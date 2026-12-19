import type { Deployment, MethodSetting, PatchOperation, Stage } from '@aws-sdk/client-api-gateway';
import { escapePatchKey } from '../rest-methods/method-patches.js';
import { type RestStage, toIsoDate, toRestStage } from '../rest-apis/rest-api-mappers.js';

/** The method settings key for every method of every resource, the stage's own settings. */
const ALL_METHODS_KEY = '*/*';
const ALL_METHODS_PATH = '/*/*';
/** API Gateway stores -1 as the limit of a stage whose throttling is turned off. */
export const THROTTLING_OFF = -1;

export type LoggingLevel = 'OFF' | 'ERROR' | 'INFO';

export interface StageLogging {
  level: LoggingLevel;
  dataTrace: boolean;
  detailedMetrics: boolean;
}

/** Limits null mean the stage has none of its own and follows the account's. */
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

export interface RestDeployment {
  id: string;
  description: string | null;
  createdDate: string | null;
  /** Stages serving the deployment; a canary shows as "<stage> (canary)". */
  stages: string[];
}

function toLoggingLevel(level: string | undefined): LoggingLevel {
  return level === 'ERROR' || level === 'INFO' ? level : 'OFF';
}

function toThrottling(settings: MethodSetting | undefined): StageThrottling {
  const rateLimit = settings?.throttlingRateLimit;
  const burstLimit = settings?.throttlingBurstLimit;
  if (rateLimit === THROTTLING_OFF || burstLimit === THROTTLING_OFF) {
    return { enabled: false, rateLimit: null, burstLimit: null };
  }
  return { enabled: true, rateLimit: rateLimit ?? null, burstLimit: burstLimit ?? null };
}

export function toRestStageDetail(stage: Stage, invokeUrl: string): RestStageDetail {
  const settings = stage.methodSettings?.[ALL_METHODS_KEY];
  const accessLog = stage.accessLogSettings;
  const canary = stage.canarySettings;
  return {
    ...toRestStage(stage, invokeUrl),
    variables: stage.variables ?? {},
    tracingEnabled: stage.tracingEnabled ?? false,
    clientCertificateId: stage.clientCertificateId || null,
    logging: {
      level: toLoggingLevel(settings?.loggingLevel),
      dataTrace: settings?.dataTraceEnabled ?? false,
      detailedMetrics: settings?.metricsEnabled ?? false,
    },
    throttling: toThrottling(settings),
    accessLog: accessLog?.destinationArn
      ? { destinationArn: accessLog.destinationArn, format: accessLog.format ?? '' }
      : null,
    canary: canary
      ? {
          percentTraffic: canary.percentTraffic ?? 0,
          deploymentId: canary.deploymentId || null,
          stageVariableOverrides: canary.stageVariableOverrides ?? {},
          useStageCache: canary.useStageCache ?? false,
        }
      : null,
  };
}

function replaceWhenChanged(path: string, current: string, wanted: string): PatchOperation[] {
  return current === wanted ? [] : [{ op: 'replace', path, value: wanted }];
}

/**
 * The operations that turn the stage into the wanted settings. Only changed values are sent:
 * the emulator refuses turning on logging or data tracing while the account has no CloudWatch
 * Logs role, so resending them would block every other change to such a stage.
 */
export function stageSettingsPatches(
  current: RestStageDetail,
  wanted: StageSettingsInput,
): PatchOperation[] {
  const wantedRate = wanted.throttling.enabled ? wanted.throttling.rateLimit : THROTTLING_OFF;
  const wantedBurst = wanted.throttling.enabled ? wanted.throttling.burstLimit : THROTTLING_OFF;
  const currentRate = current.throttling.enabled ? current.throttling.rateLimit : THROTTLING_OFF;
  const currentBurst = current.throttling.enabled ? current.throttling.burstLimit : THROTTLING_OFF;
  const operations: PatchOperation[] = [
    ...replaceWhenChanged('/description', current.description ?? '', wanted.description),
    ...replaceWhenChanged(
      '/tracingEnabled',
      String(current.tracingEnabled),
      String(wanted.tracingEnabled),
    ),
    ...replaceWhenChanged(
      '/clientCertificateId',
      current.clientCertificateId ?? '',
      wanted.clientCertificateId ?? '',
    ),
    ...replaceWhenChanged(
      `${ALL_METHODS_PATH}/logging/loglevel`,
      current.logging.level,
      wanted.logging.level,
    ),
    ...replaceWhenChanged(
      `${ALL_METHODS_PATH}/logging/dataTrace`,
      String(current.logging.dataTrace),
      String(wanted.logging.dataTrace),
    ),
    ...replaceWhenChanged(
      `${ALL_METHODS_PATH}/metrics/enabled`,
      String(current.logging.detailedMetrics),
      String(wanted.logging.detailedMetrics),
    ),
    ...replaceWhenChanged(
      `${ALL_METHODS_PATH}/throttling/rateLimit`,
      String(currentRate),
      String(wantedRate),
    ),
    ...replaceWhenChanged(
      `${ALL_METHODS_PATH}/throttling/burstLimit`,
      String(currentBurst),
      String(wantedBurst),
    ),
  ];
  if (!wanted.accessLog) {
    if (current.accessLog) operations.push({ op: 'remove', path: '/accessLogSettings' });
    return operations;
  }
  return [
    ...operations,
    ...replaceWhenChanged(
      '/accessLogSettings/destinationArn',
      current.accessLog?.destinationArn ?? '',
      wanted.accessLog.destinationArn,
    ),
    ...replaceWhenChanged(
      '/accessLogSettings/format',
      current.accessLog?.format ?? '',
      wanted.accessLog.format,
    ),
  ];
}

export function variablePatches(
  basePath: string,
  current: Record<string, string>,
  wanted: Record<string, string>,
): PatchOperation[] {
  const operations: PatchOperation[] = Object.keys(current)
    .filter((name) => !(name in wanted))
    .map((name) => ({ op: 'remove', path: `${basePath}/${escapePatchKey(name)}` }));
  for (const [name, value] of Object.entries(wanted)) {
    if (current[name] !== value) {
      operations.push({ op: 'replace', path: `${basePath}/${escapePatchKey(name)}`, value });
    }
  }
  return operations;
}

export function canaryPatches(
  current: CanarySettings | null,
  wanted: CanaryInput,
): PatchOperation[] {
  return [
    ...replaceWhenChanged(
      '/canarySettings/percentTraffic',
      current ? String(current.percentTraffic) : '',
      String(wanted.percentTraffic),
    ),
    ...replaceWhenChanged(
      '/canarySettings/useStageCache',
      current ? String(current.useStageCache) : '',
      String(wanted.useStageCache),
    ),
    ...variablePatches(
      '/canarySettings/stageVariableOverrides',
      current?.stageVariableOverrides ?? {},
      wanted.stageVariableOverrides,
    ),
  ];
}

export function toRestDeployment(deployment: Deployment, stages: Stage[]): RestDeployment {
  const id = deployment.id ?? '';
  const serving = stages.flatMap((stage) => {
    const names: string[] = [];
    if (stage.deploymentId === id) names.push(stage.stageName ?? '');
    if (stage.canarySettings?.deploymentId === id) names.push(`${stage.stageName ?? ''} (canary)`);
    return names;
  });
  return {
    id,
    description: deployment.description || null,
    createdDate: toIsoDate(deployment.createdDate),
    stages: serving.sort(),
  };
}
