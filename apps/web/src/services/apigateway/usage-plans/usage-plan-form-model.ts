import { changedFields } from '../../../utils/changed-fields';
import { type TagDraft, toTagMap, validateTags } from '../../../utils/tags';
import { formatQuota, formatThrottle } from './usage-plan-format';
import type {
  CreateUsagePlanInput,
  QuotaPeriod,
  UsagePlan,
  UsagePlanChanges,
  UsagePlanSettings,
} from './usage-plans-types';

const MAX_NAME_LENGTH = 1024;
const MAX_DESCRIPTION_LENGTH = 1024;
/** API Gateway's account-level ceilings for a plan: 10,000 requests per second, 5,000 burst. */
const MAX_RATE_LIMIT = 10_000;
const MAX_BURST_LIMIT = 5_000;
const MAX_QUOTA_LIMIT = 2_147_483_647;
const WHOLE_NUMBER_PATTERN = /^\d+$/;
const DECIMAL_PATTERN = /^\d+(\.\d+)?$/;

export interface ApiStageDraft {
  apiId: string | null;
  stage: string | null;
}

export interface UsagePlanFormValues {
  name: string;
  description: string;
  throttleEnabled: boolean;
  rateLimit: string;
  burstLimit: string;
  quotaEnabled: boolean;
  quotaLimit: string;
  quotaPeriod: QuotaPeriod;
  apiStages: ApiStageDraft[];
  tags: TagDraft[];
}

export interface ApiStageErrors {
  apiId?: string;
  stage?: string;
}

export interface UsagePlanFormErrors {
  name?: string;
  description?: string;
  rateLimit?: string;
  burstLimit?: string;
  quotaLimit?: string;
  apiStages: ApiStageErrors[];
  tags: Array<string | null>;
}

export function createDefaultUsagePlanValues(): UsagePlanFormValues {
  return {
    name: '',
    description: '',
    throttleEnabled: false,
    rateLimit: '',
    burstLimit: '',
    quotaEnabled: false,
    quotaLimit: '',
    quotaPeriod: 'MONTH',
    apiStages: [],
    tags: [],
  };
}

export function usagePlanToValues(plan: UsagePlan): UsagePlanFormValues {
  return {
    ...createDefaultUsagePlanValues(),
    name: plan.name,
    description: plan.description ?? '',
    throttleEnabled: plan.throttle !== null,
    rateLimit: plan.throttle ? String(plan.throttle.rateLimit) : '',
    burstLimit: plan.throttle ? String(plan.throttle.burstLimit) : '',
    quotaEnabled: plan.quota !== null,
    quotaLimit: plan.quota ? String(plan.quota.limit) : '',
    quotaPeriod: plan.quota?.period ?? 'MONTH',
  };
}

function validateRate(text: string): string | undefined {
  const rate = Number(text);
  return DECIMAL_PATTERN.test(text.trim()) && rate > 0 && rate <= MAX_RATE_LIMIT
    ? undefined
    : `Enter a rate above 0 and up to ${MAX_RATE_LIMIT} requests per second.`;
}

function validateWholeNumber(text: string, max: number): string | undefined {
  const value = Number(text);
  return WHOLE_NUMBER_PATTERN.test(text.trim()) && value >= 1 && value <= max
    ? undefined
    : `Enter a whole number from 1 to ${max}.`;
}

function validateApiStages(apiStages: ApiStageDraft[]): ApiStageErrors[] {
  const seen = new Set<string>();
  return apiStages.map((apiStage) => {
    if (!apiStage.apiId) return { apiId: 'Choose an API.' };
    if (!apiStage.stage) return { stage: 'Choose a stage.' };
    const key = `${apiStage.apiId}:${apiStage.stage}`;
    if (seen.has(key)) return { stage: 'This API stage is in the list already.' };
    seen.add(key);
    return {};
  });
}

export function validateUsagePlan(values: UsagePlanFormValues): UsagePlanFormErrors {
  return {
    name: !values.name.trim()
      ? 'Enter a name.'
      : values.name.trim().length > MAX_NAME_LENGTH
        ? `The name can have up to ${MAX_NAME_LENGTH} characters.`
        : undefined,
    description:
      values.description.length > MAX_DESCRIPTION_LENGTH
        ? `The description can have up to ${MAX_DESCRIPTION_LENGTH} characters.`
        : undefined,
    rateLimit: values.throttleEnabled ? validateRate(values.rateLimit) : undefined,
    burstLimit: values.throttleEnabled
      ? validateWholeNumber(values.burstLimit, MAX_BURST_LIMIT)
      : undefined,
    quotaLimit: values.quotaEnabled
      ? validateWholeNumber(values.quotaLimit, MAX_QUOTA_LIMIT)
      : undefined,
    apiStages: validateApiStages(values.apiStages),
    tags: validateTags(values.tags),
  };
}

export function hasUsagePlanErrors(errors: UsagePlanFormErrors): boolean {
  return Boolean(
    errors.name ||
    errors.description ||
    errors.rateLimit ||
    errors.burstLimit ||
    errors.quotaLimit ||
    errors.apiStages.some((stageErrors) => stageErrors.apiId || stageErrors.stage) ||
    errors.tags.some((message) => message !== null),
  );
}

export function buildUsagePlanSettings(values: UsagePlanFormValues): UsagePlanSettings {
  return {
    name: values.name.trim(),
    description: values.description,
    throttle: values.throttleEnabled
      ? { rateLimit: Number(values.rateLimit), burstLimit: Number(values.burstLimit) }
      : null,
    quota: values.quotaEnabled
      ? { limit: Number(values.quotaLimit), period: values.quotaPeriod }
      : null,
  };
}

/**
 * What the user changed since the form was opened, or null for nothing. Limits that the `stored`
 * plan does not have go in whole, as one of them alone would not turn them on.
 */
export function usagePlanChanges(
  opened: UsagePlan,
  values: UsagePlanFormValues,
  stored: UsagePlan,
): UsagePlanChanges | null {
  const loaded = buildUsagePlanSettings(usagePlanToValues(opened));
  const changes = changedFields(loaded, buildUsagePlanSettings(values));
  if (Object.keys(changes).length === 0) return null;
  const { throttle, quota } = changes;
  const isThrottled = stored.throttle !== null;
  const hasQuota = stored.quota !== null;
  return {
    ...changes,
    ...(throttle &&
      loaded.throttle &&
      isThrottled && { throttle: changedFields(loaded.throttle, throttle) }),
    ...(quota && loaded.quota && hasQuota && { quota: changedFields(loaded.quota, quota) }),
    ...((throttle || quota) && {
      loaded: { ...(throttle && { throttle: isThrottled }), ...(quota && { quota: hasQuota }) },
    }),
  };
}

/** For a save that was refused: which limits the plan has now, unlike when the form opened. */
export function describeSwitchedLimits(opened: UsagePlan, stored: UsagePlan): string {
  const { throttle, quota } = stored;
  const sentences: string[] = [];
  if ((throttle === null) !== (opened.throttle === null)) {
    sentences.push(
      throttle ? `Throttling is on now: ${formatThrottle(throttle)}.` : 'Throttling is off now.',
    );
  }
  if ((quota === null) !== (opened.quota === null)) {
    sentences.push(quota ? `The quota is on now: ${formatQuota(quota)}.` : 'The quota is off now.');
  }
  return sentences.join(' ');
}

export function buildCreateUsagePlanInput(values: UsagePlanFormValues): CreateUsagePlanInput {
  return {
    ...buildUsagePlanSettings(values),
    apiStages: values.apiStages.map((apiStage) => ({
      apiId: apiStage.apiId ?? '',
      stage: apiStage.stage ?? '',
    })),
    tags: toTagMap(values.tags),
  };
}
