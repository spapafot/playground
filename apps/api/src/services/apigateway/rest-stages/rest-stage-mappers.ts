import type { Deployment, MethodSetting, PatchOperation, Stage } from '@aws-sdk/client-api-gateway';
import { assertLoadedState, changedSinceOpenedError } from '../../shared/loaded-state.js';
import {
  escapePatchKey,
  type MapChanges,
  replaceWhenChanged,
} from '../rest-methods/method-patches.js';
import { type RestStage, toIsoDate, toRestStage } from '../rest-apis/rest-api-mappers.js';

/** The method settings key for every method of every resource, the stage's own settings. */
const ALL_METHODS_KEY = '*/*';
const ALL_METHODS_PATH = '/*/*';
/** API Gateway stores -1 as the limit of a stage whose throttling is turned off. */
export const THROTTLING_OFF = -1;
/** What the refusal of a save from an older state names. */
const THROTTLING_SUBJECT = 'The throttling of the stage';
const ACCESS_LOG_SUBJECT = 'The access logging of the stage';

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
  /** The web ACL of AWS WAF that checks the requests to the stage. */
  webAclArn: string | null;
  logging: StageLogging;
  throttling: StageThrottling;
  accessLog: AccessLogSettings | null;
  canary: CanarySettings | null;
}

/** Only the settings that change, also inside the groups. Null turns a group off. */
export interface StageSettingsInput {
  description?: string;
  tracingEnabled?: boolean;
  clientCertificateId?: string | null;
  webAclArn?: string | null;
  logging?: Partial<StageLogging>;
  throttling?: { rateLimit?: number; burstLimit?: number } | null;
  accessLog?: Partial<AccessLogSettings> | null;
  /** Whether each group was on when the form was opened, to refuse a save from an older state. */
  loaded?: { throttling?: boolean; accessLog?: boolean };
}

/** Only the settings that change. */
export interface CanaryInput {
  percentTraffic?: number;
  stageVariableOverrides?: MapChanges<string>;
  useStageCache?: boolean;
}

export interface NewCanaryInput {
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
    webAclArn: stage.webAclArn || null,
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

/** Null turns throttling off. */
function throttlingPatches(
  current: StageThrottling,
  wanted: StageSettingsInput['throttling'],
  wasEnabled: boolean | undefined,
): PatchOperation[] {
  if (wanted === undefined) return [];
  if (wanted) assertLoadedState(THROTTLING_SUBJECT, wasEnabled, current.enabled);
  const rateLimit = wanted === null ? THROTTLING_OFF : wanted.rateLimit;
  const burstLimit = wanted === null ? THROTTLING_OFF : wanted.burstLimit;
  // One limit alone would leave the other one at "off"
  if (!current.enabled && (rateLimit === undefined || burstLimit === undefined)) {
    throw changedSinceOpenedError(THROTTLING_SUBJECT);
  }
  const currentRate = current.enabled ? current.rateLimit : THROTTLING_OFF;
  const currentBurst = current.enabled ? current.burstLimit : THROTTLING_OFF;
  return [
    ...replaceWhenChanged(
      `${ALL_METHODS_PATH}/throttling/rateLimit`,
      String(currentRate),
      rateLimit?.toString(),
    ),
    ...replaceWhenChanged(
      `${ALL_METHODS_PATH}/throttling/burstLimit`,
      String(currentBurst),
      burstLimit?.toString(),
    ),
  ];
}

/** Null turns access logging off. */
function accessLogPatches(
  current: AccessLogSettings | null,
  wanted: StageSettingsInput['accessLog'],
  wasEnabled: boolean | undefined,
): PatchOperation[] {
  if (wanted === undefined) return [];
  if (wanted === null) return current ? [{ op: 'remove', path: '/accessLogSettings' }] : [];
  assertLoadedState(ACCESS_LOG_SUBJECT, wasEnabled, current !== null);
  // A destination or a format alone is no working access log
  if (!current && (wanted.destinationArn === undefined || wanted.format === undefined)) {
    throw changedSinceOpenedError(ACCESS_LOG_SUBJECT);
  }
  return [
    ...replaceWhenChanged(
      '/accessLogSettings/destinationArn',
      current?.destinationArn ?? '',
      wanted.destinationArn,
    ),
    ...replaceWhenChanged('/accessLogSettings/format', current?.format ?? '', wanted.format),
  ];
}

/** The operations that make the changes in the stage as it is now. */
export function stageSettingsPatches(
  current: RestStageDetail,
  wanted: StageSettingsInput,
): PatchOperation[] {
  return [
    ...replaceWhenChanged('/description', current.description ?? '', wanted.description),
    ...replaceWhenChanged(
      '/tracingEnabled',
      String(current.tracingEnabled),
      wanted.tracingEnabled?.toString(),
    ),
    ...replaceWhenChanged(
      '/clientCertificateId',
      current.clientCertificateId ?? '',
      wanted.clientCertificateId === null ? '' : wanted.clientCertificateId,
    ),
    ...replaceWhenChanged(
      `${ALL_METHODS_PATH}/logging/loglevel`,
      current.logging.level,
      wanted.logging?.level,
    ),
    ...replaceWhenChanged(
      `${ALL_METHODS_PATH}/logging/dataTrace`,
      String(current.logging.dataTrace),
      wanted.logging?.dataTrace?.toString(),
    ),
    ...replaceWhenChanged(
      `${ALL_METHODS_PATH}/metrics/enabled`,
      String(current.logging.detailedMetrics),
      wanted.logging?.detailedMetrics?.toString(),
    ),
    ...throttlingPatches(current.throttling, wanted.throttling, wanted.loaded?.throttling),
    ...accessLogPatches(current.accessLog, wanted.accessLog, wanted.loaded?.accessLog),
  ];
}

/** The variables that the changes do not name stay. UpdateStage adds one with "replace" too. */
export function variablePatches(
  basePath: string,
  current: Record<string, string>,
  changes: MapChanges<string> = {},
): PatchOperation[] {
  return Object.entries(changes).flatMap(([name, value]): PatchOperation[] => {
    const path = `${basePath}/${escapePatchKey(name)}`;
    if (value === null) return name in current ? [{ op: 'remove', path }] : [];
    return current[name] === value ? [] : [{ op: 'replace', path, value }];
  });
}

/** The first operation on a stage without a canary creates one. */
export function canaryPatches(
  current: CanarySettings | null,
  wanted: CanaryInput,
): PatchOperation[] {
  return [
    ...replaceWhenChanged(
      '/canarySettings/percentTraffic',
      current ? String(current.percentTraffic) : '',
      wanted.percentTraffic?.toString(),
    ),
    ...replaceWhenChanged(
      '/canarySettings/useStageCache',
      current ? String(current.useStageCache) : '',
      wanted.useStageCache?.toString(),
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
