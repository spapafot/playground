import {
  CreateUsagePlanCommand,
  CreateUsagePlanKeyCommand,
  DeleteUsagePlanCommand,
  DeleteUsagePlanKeyCommand,
  GetUsageCommand,
  GetUsagePlanCommand,
  paginateGetRestApis,
  paginateGetUsagePlanKeys,
  paginateGetUsagePlans,
  type PatchOperation,
  UpdateUsagePlanCommand,
  type UsagePlan as UsagePlanShape,
} from '@aws-sdk/client-api-gateway';
import { GetApisCommand } from '@aws-sdk/client-apigatewayv2';
import { assertLoadedState, changedSinceOpenedError } from '../../shared/loaded-state.js';
import type { ApigatewayContext } from '../apigateway-context.js';
import { replaceWhenChanged } from '../rest-methods/method-patches.js';
import { restResourceArn, setRestResourceTags } from '../rest-resource-tags.js';

export const QUOTA_PERIODS = ['DAY', 'WEEK', 'MONTH'] as const;
export type QuotaPeriod = (typeof QUOTA_PERIODS)[number];

export interface UsagePlanThrottle {
  rateLimit: number;
  burstLimit: number;
}

export interface UsagePlanQuota {
  limit: number;
  period: QuotaPeriod | null;
  /** On which day of the week or month the period begins, 0 for the first one. */
  offset: number;
}

const DAY_OFFSET_LIMITS: Record<QuotaPeriod, number> = { DAY: 0, WEEK: 6, MONTH: 27 };

export interface UsagePlanStage {
  apiId: string;
  /** Null when the API is gone or the list of APIs was not read. */
  apiName: string | null;
  /** REST or WEBSOCKET, the two kinds of API a usage plan takes; null like apiName. */
  apiProtocol: UsagePlanApiProtocol | null;
  stage: string;
}

export type UsagePlanApiProtocol = 'REST' | 'WEBSOCKET';

/** The name and kind of each API a plan can hold, by API ID. */
export type UsagePlanApis = Map<string, { name: string; protocol: UsagePlanApiProtocol }>;

export interface UsagePlan {
  id: string;
  name: string;
  description: string | null;
  throttle: UsagePlanThrottle | null;
  quota: UsagePlanQuota | null;
  apiStages: UsagePlanStage[];
  tags: Record<string, string>;
}

export interface UsagePlanKey {
  id: string;
  name: string;
  type: string;
  /** Requests counted today, and what is left of the quota; null without a quota or calls. */
  usedToday: number | null;
  remaining: number | null;
}

export interface UsagePlanSettings {
  name: string;
  description: string;
  throttle: UsagePlanThrottle | null;
  quota: { limit: number; period: QuotaPeriod } | null;
}

/** Only the settings that change, also inside the limits. */
export interface UpdateUsagePlanInput {
  name?: string;
  description?: string;
  throttle?: Partial<UsagePlanThrottle> | null;
  quota?: { limit?: number; period?: QuotaPeriod } | null;
  /** Whether the plan had each limit when the form was opened, to refuse a save from an older one. */
  loaded?: { throttle?: boolean; quota?: boolean };
}

export interface CreateUsagePlanInput extends UsagePlanSettings {
  apiStages: { apiId: string; stage: string }[];
  tags: Record<string, string>;
}

function isQuotaPeriod(value: string | undefined): value is QuotaPeriod {
  return QUOTA_PERIODS.some((period) => period === value);
}

export function toUsagePlan(plan: UsagePlanShape, apis: UsagePlanApis): UsagePlan {
  return {
    id: plan.id ?? '',
    name: plan.name ?? '',
    description: plan.description || null,
    throttle: plan.throttle
      ? { rateLimit: plan.throttle.rateLimit ?? 0, burstLimit: plan.throttle.burstLimit ?? 0 }
      : null,
    quota: plan.quota
      ? {
          limit: plan.quota.limit ?? 0,
          period: isQuotaPeriod(plan.quota.period) ? plan.quota.period : null,
          offset: plan.quota.offset ?? 0,
        }
      : null,
    apiStages: (plan.apiStages ?? []).map((apiStage) => {
      const api = apis.get(apiStage.apiId ?? '');
      return {
        apiId: apiStage.apiId ?? '',
        apiName: api?.name ?? null,
        apiProtocol: api?.protocol ?? null,
        stage: apiStage.stage ?? '',
      };
    }),
    tags: plan.tags ?? {},
  };
}

function stageValue(apiStage: { apiId: string; stage: string }): string {
  return `${apiStage.apiId}:${apiStage.stage}`;
}

/**
 * Null removes the limits. A single limit goes on top of the stored ones, so it is refused when
 * those were removed since the page was opened.
 */
function limitPatches<Limits extends object>(
  setting: 'throttle' | 'quota',
  current: Limits | null,
  wanted: Partial<Limits> | null | undefined,
  wasSet: boolean | undefined,
): PatchOperation[] {
  if (wanted === undefined) return [];
  if (wanted === null) return current ? [{ op: 'remove', path: `/${setting}` }] : [];
  const subject = `The ${setting} limits of the usage plan`;
  assertLoadedState(subject, wasSet, current !== null);
  const changes = Object.entries(wanted);
  if (!current && changes.length === 1) throw changedSinceOpenedError(subject);
  const stored = new Map<string, unknown>(Object.entries(current ?? {}));
  return changes.flatMap(([name, value]) =>
    replaceWhenChanged(`/${setting}/${name}`, String(stored.get(name) ?? ''), String(value)),
  );
}

/**
 * The page does not show the offset, and API Gateway refuses a period that is too short for the
 * stored one. It checks each operation, so this one goes before the period.
 */
function offsetPatches(
  current: UsagePlanQuota | null,
  wanted: UpdateUsagePlanInput['quota'],
): PatchOperation[] {
  if (!current || !wanted?.period || current.offset <= DAY_OFFSET_LIMITS[wanted.period]) return [];
  return [{ op: 'replace', path: '/quota/offset', value: '0' }];
}

export function usagePlanPatches(current: UsagePlan, input: UpdateUsagePlanInput) {
  return [
    ...replaceWhenChanged('/name', current.name, input.name),
    ...replaceWhenChanged('/description', current.description ?? '', input.description),
    ...limitPatches('throttle', current.throttle, input.throttle, input.loaded?.throttle),
    ...offsetPatches(current.quota, input.quota),
    ...limitPatches('quota', current.quota, input.quota, input.loaded?.quota),
  ];
}

/** Today in UTC as GetUsage takes it. */
function today(now: Date): string {
  return now.toISOString().slice(0, 'yyyy-mm-dd'.length);
}

export function createUsagePlansService(
  context: ApigatewayContext,
  now: () => Date = () => new Date(),
) {
  async function readPlanApis(): Promise<UsagePlanApis> {
    const apis: UsagePlanApis = new Map();
    for await (const page of paginateGetRestApis({ client: context.rest() }, {})) {
      for (const api of page.items ?? []) {
        apis.set(api.id ?? '', { name: api.name ?? '', protocol: 'REST' });
      }
    }
    let nextToken: string | undefined;
    do {
      const page = await context.http().send(new GetApisCommand({ NextToken: nextToken }));
      for (const api of page.Items ?? []) {
        if (api.ProtocolType === 'WEBSOCKET') {
          apis.set(api.ApiId ?? '', { name: api.Name ?? '', protocol: 'WEBSOCKET' });
        }
      }
      nextToken = page.NextToken;
    } while (nextToken);
    return apis;
  }

  async function listUsagePlans(): Promise<UsagePlan[]> {
    const plans: UsagePlanShape[] = [];
    for await (const page of paginateGetUsagePlans({ client: context.rest() }, {})) {
      plans.push(...(page.items ?? []));
    }
    const apis = await readPlanApis();
    return plans
      .map((plan) => toUsagePlan(plan, apis))
      .sort((left, right) => left.name.localeCompare(right.name));
  }

  async function getUsagePlan(usagePlanId: string): Promise<UsagePlan> {
    const plan = await context.rest().send(new GetUsagePlanCommand({ usagePlanId }));
    return toUsagePlan(plan, await readPlanApis());
  }

  async function createUsagePlan(input: CreateUsagePlanInput): Promise<UsagePlan> {
    const created = await context.rest().send(
      new CreateUsagePlanCommand({
        name: input.name,
        description: input.description || undefined,
        throttle: input.throttle ?? undefined,
        quota: input.quota ?? undefined,
        apiStages: input.apiStages.length > 0 ? input.apiStages : undefined,
        tags: Object.keys(input.tags).length > 0 ? input.tags : undefined,
      }),
    );
    return toUsagePlan(created, await readPlanApis());
  }

  async function updateUsagePlan(
    usagePlanId: string,
    input: UpdateUsagePlanInput,
  ): Promise<UsagePlan> {
    const patchOperations = usagePlanPatches(await getUsagePlan(usagePlanId), input);
    if (patchOperations.length > 0) {
      await context.rest().send(new UpdateUsagePlanCommand({ usagePlanId, patchOperations }));
    }
    return getUsagePlan(usagePlanId);
  }

  /** API Gateway refuses to delete a plan with API stages, so they are removed first. */
  async function deleteUsagePlan(usagePlanId: string): Promise<void> {
    const plan = await getUsagePlan(usagePlanId);
    if (plan.apiStages.length > 0) {
      await context.rest().send(
        new UpdateUsagePlanCommand({
          usagePlanId,
          patchOperations: plan.apiStages.map((apiStage) => ({
            op: 'remove',
            path: '/apiStages',
            value: stageValue(apiStage),
          })),
        }),
      );
    }
    await context.rest().send(new DeleteUsagePlanCommand({ usagePlanId }));
  }

  async function addApiStage(
    usagePlanId: string,
    apiStage: { apiId: string; stage: string },
  ): Promise<UsagePlan> {
    await context.rest().send(
      new UpdateUsagePlanCommand({
        usagePlanId,
        patchOperations: [{ op: 'add', path: '/apiStages', value: stageValue(apiStage) }],
      }),
    );
    return getUsagePlan(usagePlanId);
  }

  async function removeApiStage(
    usagePlanId: string,
    apiStage: { apiId: string; stage: string },
  ): Promise<UsagePlan> {
    await context.rest().send(
      new UpdateUsagePlanCommand({
        usagePlanId,
        patchOperations: [{ op: 'remove', path: '/apiStages', value: stageValue(apiStage) }],
      }),
    );
    return getUsagePlan(usagePlanId);
  }

  async function listUsagePlanKeys(usagePlanId: string): Promise<UsagePlanKey[]> {
    const keys: UsagePlanKey[] = [];
    for await (const page of paginateGetUsagePlanKeys(
      { client: context.rest() },
      { usagePlanId },
    )) {
      for (const key of page.items ?? []) {
        keys.push({
          id: key.id ?? '',
          name: key.name ?? '',
          type: key.type ?? 'API_KEY',
          usedToday: null,
          remaining: null,
        });
      }
    }
    const day = today(now());
    const usage = await context
      .rest()
      .send(new GetUsageCommand({ usagePlanId, startDate: day, endDate: day }));
    return keys
      .map((key) => {
        // One [used, remaining] pair per day of the range, which here is today only
        const [used, remaining] = usage.items?.[key.id]?.[0] ?? [];
        return { ...key, usedToday: used ?? null, remaining: remaining ?? null };
      })
      .sort((left, right) => left.name.localeCompare(right.name));
  }

  async function addUsagePlanKey(usagePlanId: string, keyId: string): Promise<void> {
    await context
      .rest()
      .send(new CreateUsagePlanKeyCommand({ usagePlanId, keyId, keyType: 'API_KEY' }));
  }

  async function removeUsagePlanKey(usagePlanId: string, keyId: string): Promise<void> {
    await context.rest().send(new DeleteUsagePlanKeyCommand({ usagePlanId, keyId }));
  }

  async function listKeyUsagePlans(keyId: string): Promise<UsagePlan[]> {
    const plans: UsagePlanShape[] = [];
    for await (const page of paginateGetUsagePlans({ client: context.rest() }, { keyId })) {
      plans.push(...(page.items ?? []));
    }
    const apis = await readPlanApis();
    return plans
      .map((plan) => toUsagePlan(plan, apis))
      .sort((left, right) => left.name.localeCompare(right.name));
  }

  async function setUsagePlanTags(
    usagePlanId: string,
    tags: Record<string, string>,
    loaded?: Record<string, string>,
  ): Promise<void> {
    await setRestResourceTags(
      context.rest(),
      restResourceArn(context.region, `/usageplans/${usagePlanId}`),
      tags,
      loaded,
    );
  }

  return {
    listUsagePlans,
    getUsagePlan,
    createUsagePlan,
    updateUsagePlan,
    deleteUsagePlan,
    addApiStage,
    removeApiStage,
    listUsagePlanKeys,
    addUsagePlanKey,
    removeUsagePlanKey,
    listKeyUsagePlans,
    setUsagePlanTags,
  };
}

export type UsagePlansService = ReturnType<typeof createUsagePlansService>;
