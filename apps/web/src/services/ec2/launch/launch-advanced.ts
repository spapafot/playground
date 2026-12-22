import {
  EMPTY_DATE_TIME,
  fromIso,
  isDateTimeComplete,
  isDateTimeEmpty,
  utcToIso,
} from '../../../components/date-time-value';
import type { DateTimeValue } from '../../../components/date-time-value';
import type { BandwidthWeighting } from '../instances/instances-types';
import type {
  LaunchSettingsInput,
  LaunchTemplateData,
  Switch,
} from '../launch-templates/launch-templates-types';
import type { InstanceTypeSummary } from '../shared/ec2-shared-types';

const PRICE_PATTERN = /^\d+(\.\d{1,6})?$/;

export type SpotRequestType = 'one-time' | 'persistent';
export type SpotInterruptionBehavior = 'hibernate' | 'stop' | 'terminate';

/** "Customize Spot Instance options"; every field can stay empty. */
export interface SpotDraft {
  maxPrice: string;
  requestType: SpotRequestType | null;
  /** In UTC. */
  validUntil: DateTimeValue;
  interruptionBehavior: SpotInterruptionBehavior | null;
}

export interface SpotDraftErrors {
  maxPrice?: string;
  validUntil?: string;
}

/** "Specify CPU options"; the counts come from what the instance type offers. */
export interface CpuCountDraft {
  coreCount: number;
  threadsPerCore: number;
}

/** The fields of Advanced details that depend on the instance type or have parts of their own. */
export interface AdvancedDraft {
  hostnameType: 'ip-name' | 'resource-name' | null;
  resourceNameDnsARecord: boolean;
  resourceNameDnsAaaaRecord: boolean;
  autoRecovery: 'default' | 'disabled' | null;
  stopProtection: boolean | null;
  cpuCredits: 'standard' | 'unlimited' | null;
  ebsOptimized: boolean | null;
  bandwidthWeighting: BandwidthWeighting | null;
  /** null: On-Demand, or not included in the template. */
  spot: SpotDraft | null;
  nitroEnclave: boolean | null;
  /** null: "Use default CPU options". */
  cpuCounts: CpuCountDraft | null;
  nestedVirtualization: Switch | null;
  amdSevSnp: Switch | null;
}

export const EMPTY_ADVANCED_DRAFT: AdvancedDraft = {
  hostnameType: null,
  resourceNameDnsARecord: false,
  resourceNameDnsAaaaRecord: false,
  autoRecovery: null,
  stopProtection: null,
  cpuCredits: null,
  ebsOptimized: null,
  bandwidthWeighting: null,
  spot: null,
  nitroEnclave: null,
  cpuCounts: null,
  nestedVirtualization: null,
  amdSevSnp: null,
};

export const EMPTY_SPOT_DRAFT: SpotDraft = {
  maxPrice: '',
  requestType: null,
  validUntil: EMPTY_DATE_TIME,
  interruptionBehavior: null,
};

/** The CPU counts "Specify CPU options" starts from: what the type runs with by default. */
export function defaultCpuCounts(instanceType: InstanceTypeSummary): CpuCountDraft {
  const { validCores, validThreadsPerCore } = instanceType.launchSupport;
  return {
    coreCount: instanceType.details.cores ?? validCores.at(-1) ?? 1,
    threadsPerCore: instanceType.details.threadsPerCore ?? validThreadsPerCore.at(-1) ?? 1,
  };
}

/** What of the draft stays when the instance type changes: only what the new type supports. */
export function fitAdvancedDraft<Draft extends AdvancedDraft>(
  draft: Draft,
  instanceType: InstanceTypeSummary | undefined,
): Draft {
  // The valid counts differ from type to type
  if (!instanceType) return { ...draft, cpuCounts: null };
  const { details, launchSupport } = instanceType;
  const isEbsOptional = details.ebsOptimizationSupport === 'supported';
  const keepsWeighting = launchSupport.bandwidthWeightings.includes(draft.bandwidthWeighting ?? '');
  return {
    ...draft,
    cpuCounts: null,
    cpuCredits: details.burstablePerformanceSupport ? draft.cpuCredits : null,
    ebsOptimized: isEbsOptional ? draft.ebsOptimized : null,
    bandwidthWeighting: keepsWeighting ? draft.bandwidthWeighting : null,
    nitroEnclave: launchSupport.nitroEnclaves ? draft.nitroEnclave : null,
    nestedVirtualization: launchSupport.nestedVirtualization ? draft.nestedVirtualization : null,
    amdSevSnp: launchSupport.amdSevSnp ? draft.amdSevSnp : null,
  };
}

/** A one-time request can only terminate its instance and has no end date. */
export function withSpotRequestType(
  spot: SpotDraft,
  requestType: SpotRequestType | null,
): SpotDraft {
  if (requestType === 'persistent') return { ...spot, requestType };
  return {
    ...spot,
    requestType,
    validUntil: EMPTY_DATE_TIME,
    interruptionBehavior: spot.interruptionBehavior === 'terminate' ? 'terminate' : null,
  };
}

export function validateSpotDraft(spot: SpotDraft | null, now: Date): SpotDraftErrors | undefined {
  if (!spot) return undefined;
  const errors: SpotDraftErrors = {};
  if (spot.maxPrice && (!PRICE_PATTERN.test(spot.maxPrice) || Number(spot.maxPrice) === 0)) {
    errors.maxPrice = 'Enter a price in dollars above 0, such as 0.05.';
  }
  if (!isDateTimeEmpty(spot.validUntil)) {
    if (!isDateTimeComplete(spot.validUntil)) {
      errors.validUntil = 'Enter a date and a time.';
    } else if (new Date(utcToIso(spot.validUntil)) <= now) {
      errors.validUntil = 'Enter a time in the future.';
    }
  }
  return Object.keys(errors).length > 0 ? errors : undefined;
}

function hostnameOptionsOf(draft: AdvancedDraft): LaunchSettingsInput['hostnameOptions'] {
  const { hostnameType, resourceNameDnsARecord, resourceNameDnsAaaaRecord } = draft;
  // Left out, the instance follows the settings of its subnet
  if (!hostnameType && !resourceNameDnsARecord && !resourceNameDnsAaaaRecord) return undefined;
  return {
    ...(hostnameType ? { hostnameType } : {}),
    resourceNameDnsARecord,
    resourceNameDnsAaaaRecord,
  };
}

function spotOf(spot: SpotDraft | null): LaunchSettingsInput['spot'] {
  if (!spot) return undefined;
  return {
    ...(spot.maxPrice ? { maxPrice: spot.maxPrice } : {}),
    ...(spot.requestType ? { requestType: spot.requestType } : {}),
    ...(isDateTimeComplete(spot.validUntil) ? { validUntil: utcToIso(spot.validUntil) } : {}),
    ...(spot.interruptionBehavior ? { interruptionBehavior: spot.interruptionBehavior } : {}),
  };
}

function cpuOptionsOf(draft: AdvancedDraft): LaunchSettingsInput['cpuOptions'] {
  const options = {
    ...(draft.cpuCounts ?? {}),
    ...(draft.nestedVirtualization ? { nestedVirtualization: draft.nestedVirtualization } : {}),
    ...(draft.amdSevSnp ? { amdSevSnp: draft.amdSevSnp } : {}),
  };
  return Object.keys(options).length > 0 ? options : undefined;
}

export function advancedSettingsOf(draft: AdvancedDraft): Partial<LaunchSettingsInput> {
  return {
    hostnameOptions: hostnameOptionsOf(draft),
    autoRecovery: draft.autoRecovery ?? undefined,
    stopProtection: draft.stopProtection ?? undefined,
    cpuCredits: draft.cpuCredits ?? undefined,
    ebsOptimized: draft.ebsOptimized ?? undefined,
    bandwidthWeighting: draft.bandwidthWeighting ?? undefined,
    spot: spotOf(draft.spot),
    nitroEnclave: draft.nitroEnclave ?? undefined,
    cpuOptions: cpuOptionsOf(draft),
  };
}

function oneOf<Value extends string>(
  values: readonly Value[],
  value: string | null | undefined,
): Value | null {
  return values.find((item) => item === value) ?? null;
}

export function switchOf(value: string | null | undefined): Switch | null {
  return oneOf(['enabled', 'disabled'], value);
}

function spotDraftFrom(data: LaunchTemplateData): SpotDraft | null {
  if (data.instanceMarketType !== 'spot') return null;
  const options = data.spotOptions;
  return {
    maxPrice: options?.maxPrice ?? '',
    requestType: oneOf(['one-time', 'persistent'], options?.requestType),
    validUntil: fromIso(options?.validUntil),
    interruptionBehavior: oneOf(['hibernate', 'stop', 'terminate'], options?.interruptionBehavior),
  };
}

export function advancedDraftFrom(data: LaunchTemplateData): AdvancedDraft {
  const { hostnameOptions, cpuOptions } = data;
  return {
    hostnameType: oneOf(['ip-name', 'resource-name'], hostnameOptions?.hostnameType),
    resourceNameDnsARecord: hostnameOptions?.resourceNameDnsARecord ?? false,
    resourceNameDnsAaaaRecord: hostnameOptions?.resourceNameDnsAaaaRecord ?? false,
    autoRecovery: oneOf(['default', 'disabled'], data.autoRecovery),
    stopProtection: data.stopProtection,
    cpuCredits: oneOf(['standard', 'unlimited'], data.creditSpecification),
    ebsOptimized: data.ebsOptimized,
    bandwidthWeighting: oneOf(['default', 'vpc-1', 'ebs-1'], data.bandwidthWeighting),
    spot: spotDraftFrom(data),
    nitroEnclave: data.nitroEnclave,
    cpuCounts:
      cpuOptions?.coreCount && cpuOptions.threadsPerCore
        ? { coreCount: cpuOptions.coreCount, threadsPerCore: cpuOptions.threadsPerCore }
        : null,
    nestedVirtualization: switchOf(cpuOptions?.nestedVirtualization),
    amdSevSnp: switchOf(cpuOptions?.amdSevSnp),
  };
}
