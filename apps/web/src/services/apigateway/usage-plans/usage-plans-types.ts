export const QUOTA_PERIODS = ['DAY', 'WEEK', 'MONTH'] as const;
export type QuotaPeriod = (typeof QUOTA_PERIODS)[number];

export interface UsagePlanThrottle {
  rateLimit: number;
  burstLimit: number;
}

export interface UsagePlanStage {
  apiId: string;
  apiName: string | null;
  /** REST or WEBSOCKET; null when the API is gone. */
  apiProtocol: 'REST' | 'WEBSOCKET' | null;
  stage: string;
}

export interface UsagePlan {
  id: string;
  name: string;
  description: string | null;
  throttle: UsagePlanThrottle | null;
  quota: { limit: number; period: QuotaPeriod | null } | null;
  apiStages: UsagePlanStage[];
  tags: Record<string, string>;
}

export interface UsagePlanKey {
  id: string;
  name: string;
  type: string;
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
export interface UsagePlanChanges {
  name?: string;
  description?: string;
  throttle?: Partial<UsagePlanThrottle> | null;
  quota?: { limit?: number; period?: QuotaPeriod } | null;
  /** Whether the plan had a changed limit; the API refuses it when that is no longer so. */
  loaded?: { throttle?: boolean; quota?: boolean };
}

export interface ApiStageInput {
  apiId: string;
  stage: string;
}

export interface CreateUsagePlanInput extends UsagePlanSettings {
  apiStages: ApiStageInput[];
  tags: Record<string, string>;
}
