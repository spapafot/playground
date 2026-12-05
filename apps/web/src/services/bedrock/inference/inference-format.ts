import { EMPTY_VALUE } from '../../../config';
import type { ModelOptions } from '../bedrock-types';
import type { StatusDisplay } from '../bedrock-format';
export { formatUtcOffset } from '../bedrock-format';

const REGION_NAMES: Record<string, string> = {
  'us-east-1': 'US East (N. Virginia)',
  'us-east-2': 'US East (Ohio)',
  'us-west-1': 'US West (N. California)',
  'us-west-2': 'US West (Oregon)',
};

/** "US West (Oregon) us-west-2", as the console's "AWS Regions" column. */
export function formatRegionName(region: string): string {
  const name = REGION_NAMES[region];
  return name ? `${name} ${region}` : region || EMPTY_VALUE;
}

export function formatProfileType(type: string | null): string {
  if (type === 'SYSTEM_DEFINED') return 'System-defined';
  if (type === 'APPLICATION') return 'Application';
  return type ?? EMPTY_VALUE;
}

export function formatRouterType(type: string | null): string {
  if (type === 'custom') return 'Configured';
  if (type === 'default') return 'Default';
  return type ?? EMPTY_VALUE;
}

export function formatQualityDifference(value: number | null): string {
  return value === null ? EMPTY_VALUE : `${value}%`;
}

export type { StatusDisplay };

const RESOURCE_STATUSES: Record<string, StatusDisplay> = {
  ACTIVE: { type: 'success', label: 'Active' },
  AVAILABLE: { type: 'success', label: 'Available' },
};

/** Inference profile and prompt router statuses. */
export function resourceStatus(status: string | null): StatusDisplay | null {
  if (!status) return null;
  return RESOURCE_STATUSES[status] ?? { type: 'info', label: status };
}

const JOB_STATUSES: Record<string, StatusDisplay> = {
  Submitted: { type: 'pending', label: 'Submitted' },
  Validating: { type: 'in-progress', label: 'Validating' },
  Scheduled: { type: 'pending', label: 'Scheduled' },
  InProgress: { type: 'in-progress', label: 'In progress' },
  Stopping: { type: 'in-progress', label: 'Stopping' },
  Completed: { type: 'success', label: 'Completed' },
  PartiallyCompleted: { type: 'warning', label: 'Partially completed' },
  Failed: { type: 'error', label: 'Failed' },
  Stopped: { type: 'stopped', label: 'Stopped' },
  Expired: { type: 'stopped', label: 'Expired' },
};

export function jobStatus(status: string | null): StatusDisplay | null {
  if (!status) return null;
  return JOB_STATUSES[status] ?? { type: 'info', label: status };
}

/** Statuses StopModelInvocationJob applies to. */
const STOPPABLE_JOB_STATUSES = new Set(['Submitted', 'Validating', 'Scheduled', 'InProgress']);
/** Statuses that still change by themselves, so the pages refresh. */
const RUNNING_JOB_STATUSES = new Set([...STOPPABLE_JOB_STATUSES, 'Stopping']);

export function isJobStoppable(status: string | null): boolean {
  return status !== null && STOPPABLE_JOB_STATUSES.has(status);
}

export function isJobRunning(status: string | null): boolean {
  return status !== null && RUNNING_JOB_STATUSES.has(status);
}

export function formatRecordCounts(
  records: { total: number; processed: number; success: number; error: number } | null,
): string {
  if (!records) return EMPTY_VALUE;
  return `${records.processed} of ${records.total} processed, ${records.success} succeeded, ${records.error} failed`;
}

export function formatTimeout(hours: number | null): string {
  if (hours === null) return EMPTY_VALUE;
  return `${hours} hour${hours === 1 ? '' : 's'}`;
}

const lastUpdatedFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'UTC',
});

/** "Nov 20, 2026, 8:41 AM UTC", as the routers' "Last Updated". */
export function formatLastUpdated(timestamp: number): string {
  if (!timestamp) return EMPTY_VALUE;
  return `${lastUpdatedFormatter.format(new Date(timestamp))} UTC`;
}

/** The last part of an ARN after "/", or the value itself. */
export function arnResourceId(arn: string): string {
  const slash = arn.indexOf('/');
  return slash === -1 ? arn : arn.slice(slash + 1);
}

/** The model id a model or inference profile ARN names (after "foundation-model/"). */
function modelIdOfArn(arn: string): string {
  return arnResourceId(arn);
}

/** A batch job's modelId can be a model id or a model ARN. */
export function toModelId(modelIdOrArn: string): string {
  return modelIdOrArn.startsWith('arn:') ? modelIdOfArn(modelIdOrArn) : modelIdOrArn;
}

export interface ModelNames {
  /** "Claude 3 Haiku" for a model id or model ARN; the id itself when the catalog lacks it. */
  modelName: (modelIdOrArn: string) => string;
  /** The provider of a model id or ARN, or null. */
  providerOf: (modelIdOrArn: string) => string | null;
  /** For an inference profile ARN, the model name behind it ("Claude 3 Haiku"). */
  profileModelName: (profileArn: string) => string;
  /** For an inference profile ARN, its name ("US Anthropic Claude 3 Haiku"). */
  profileName: (profileArn: string) => string;
  /** For an inference profile ARN, the model id of its first Region. */
  profileModelId: (profileArn: string) => string | null;
}

// "US Anthropic Claude 3 Haiku" names the model "Anthropic Claude 3 Haiku" without its geography
const PROFILE_GEOGRAPHY_PREFIX = /^(US|EU|APAC|AU|CA|JP|GLOBAL|US-GOV)\s+/i;

/** "anthropic" for anthropic.claude-3-haiku-20240307-v1:0: the model family of a model id. */
export function modelFamily(modelId: string): string {
  return modelId.split('.')[0] ?? modelId;
}

/**
 * Name lookups over the shared model options; everything falls back to ids. The emulator's
 * catalog lacks several models its system profiles route to (Claude 3 Haiku, Llama 3.2), so
 * those take the profile's name without its geography prefix.
 */
export function buildModelNames(options: ModelOptions | undefined): ModelNames {
  const models = new Map((options?.models ?? []).map((model) => [model.modelId, model]));
  const profiles = new Map(
    (options?.inferenceProfiles ?? []).map((profile) => [profile.arn, profile]),
  );
  // The catalog's provider of each model family, for models the catalog itself lacks
  const providersByFamily = new Map(
    (options?.models ?? []).map((model) => [modelFamily(model.modelId), model.providerName]),
  );
  const namesFromProfiles = new Map<string, string>();
  for (const profile of options?.inferenceProfiles ?? []) {
    for (const modelArn of profile.modelArns) {
      namesFromProfiles.set(
        modelIdOfArn(modelArn),
        profile.name.replace(PROFILE_GEOGRAPHY_PREFIX, ''),
      );
    }
  }

  function modelName(modelIdOrArn: string): string {
    const modelId = toModelId(modelIdOrArn);
    return models.get(modelId)?.modelName ?? namesFromProfiles.get(modelId) ?? modelId;
  }

  function profileModelId(profileArn: string): string | null {
    const modelArn = profiles.get(profileArn)?.modelArns[0];
    return modelArn ? modelIdOfArn(modelArn) : null;
  }

  return {
    modelName,
    providerOf: (modelIdOrArn) => {
      const modelId = toModelId(modelIdOrArn);
      return (
        models.get(modelId)?.providerName ?? providersByFamily.get(modelFamily(modelId)) ?? null
      );
    },
    profileModelName: (profileArn) => {
      if (!profileArn.includes('inference-profile/')) return modelName(profileArn);
      const modelId = profileModelId(profileArn);
      return modelId ? modelName(modelId) : arnResourceId(profileArn);
    },
    profileName: (profileArn) => profiles.get(profileArn)?.name ?? arnResourceId(profileArn),
    profileModelId,
  };
}
