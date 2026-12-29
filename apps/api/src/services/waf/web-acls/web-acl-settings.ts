import { isDeepStrictEqual } from 'node:util';
import type {
  AssociatedResourceType,
  AssociationConfig,
  CaptchaConfig,
  ChallengeConfig,
  DefaultAction,
  Rule,
  SizeInspectionLimit,
  VisibilityConfig,
  WebACL,
} from '@aws-sdk/client-wafv2';
import { z } from 'zod';
import { changedSinceOpenedError } from '../../shared/loaded-state.js';
import { mergeList } from '../../shared/merge-edit.js';
import { fromWafJson, toWafJson, type WafJson } from '../rule-json.js';
import { descriptionSchema, type WafKey, withoutMembers } from '../waf-common.js';
import { webAclSubject } from './web-acl-store.js';

const IMMUNITY_TIME_MAX = 259_200;
const CAPTCHA_IMMUNITY_TIME_MIN = 60;
const CHALLENGE_IMMUNITY_TIME_MIN = 300;
const SIZE_LIMITS = ['KB_8', 'KB_16', 'KB_32', 'KB_48', 'KB_64'] as const;

const immunityTime = (min: number) => z.number().int().min(min).max(IMMUNITY_TIME_MAX).nullable();

/** "Allow" or "Block" with its options, in the JSON form of AWS. */
export const defaultActionSchema = z
  .union([
    z.strictObject({ Allow: z.looseObject({}) }),
    z.strictObject({ Block: z.looseObject({}) }),
  ])
  .transform((action): WafJson => action);

/** What a web ACL or a rule keeps of its requests, and under which name. */
const visibilitySchema = z.strictObject({
  sampledRequests: z.boolean().optional(),
  cloudWatchMetrics: z.boolean().optional(),
  metricName: z.string().min(1).max(255).optional(),
});

type VisibilitySettings = z.output<typeof visibilitySchema>;

/** The settings of a web ACL that forms edit. A request has only those of its form. */
export const webAclSettingsSchema = z.strictObject({
  description: descriptionSchema.optional(),
  defaultAction: defaultActionSchema.optional(),
  /** In seconds; null for the 300 seconds that WAF uses without a setting. */
  captchaImmunityTime: immunityTime(CAPTCHA_IMMUNITY_TIME_MIN).optional(),
  challengeImmunityTime: immunityTime(CHALLENGE_IMMUNITY_TIME_MIN).optional(),
  tokenDomains: z.array(z.string().min(1).max(253)).optional(),
  /** How much of a request body WAF inspects, by resource type; null for the default. */
  bodySizeLimits: z.record(z.string(), z.enum(SIZE_LIMITS).nullable()).optional(),
  /** Of the requests that get the default action. */
  ...visibilitySchema.shape,
  /** The same settings of rules, by the name of the rule. */
  ruleVisibility: z.record(z.string(), visibilitySchema).optional(),
});

export type WebAclSettings = z.output<typeof webAclSettingsSchema>;

/** The settings that a form was opened with. WAF stores them, so no limit of a form applies. */
export const loadedSettingsSchema = z
  .strictObject({
    description: z.string().nullable().optional(),
    defaultAction: z.record(z.string(), z.unknown()).optional(),
    captchaImmunityTime: z.number().nullable().optional(),
    challengeImmunityTime: z.number().nullable().optional(),
    tokenDomains: z.array(z.string()).optional(),
    bodySizeLimits: z.record(z.string(), z.string().nullable()).optional(),
    sampledRequests: z.boolean().optional(),
    cloudWatchMetrics: z.boolean().optional(),
    metricName: z.string().optional(),
    ruleVisibility: z.record(z.string(), visibilitySchema).optional(),
  })
  .transform((settings) => settings as WebAclSettings);

function toBodySizeLimits(
  config: AssociationConfig | undefined,
): Record<string, SizeInspectionLimit> {
  const limits = Object.entries(config?.RequestBody ?? {}).flatMap(([resourceType, setting]) =>
    setting?.DefaultSizeInspectionLimit
      ? [[resourceType, setting.DefaultSizeInspectionLimit] as const]
      : [],
  );
  return Object.fromEntries(limits);
}

function toVisibilitySettings(config: VisibilityConfig | undefined): Required<VisibilitySettings> {
  return {
    sampledRequests: config?.SampledRequestsEnabled ?? false,
    cloudWatchMetrics: config?.CloudWatchMetricsEnabled ?? false,
    metricName: config?.MetricName ?? '',
  };
}

export function toWebAclSettings(webAcl: WebACL): Required<Omit<WebAclSettings, 'ruleVisibility'>> {
  return {
    description: webAcl.Description || null,
    defaultAction: toWafJson<WafJson>(webAcl.DefaultAction ?? {}),
    captchaImmunityTime: webAcl.CaptchaConfig?.ImmunityTimeProperty?.ImmunityTime ?? null,
    challengeImmunityTime: webAcl.ChallengeConfig?.ImmunityTimeProperty?.ImmunityTime ?? null,
    tokenDomains: webAcl.TokenDomains ?? [],
    bodySizeLimits: toBodySizeLimits(webAcl.AssociationConfig),
    ...toVisibilitySettings(webAcl.VisibilityConfig),
  };
}

/** `value` as the only member `name` of a group, or no group once it would be empty. */
function withMember<Group extends object>(
  group: Group | undefined,
  name: keyof Group,
  value: Group[keyof Group] | null,
): Group | undefined {
  const others = withoutMembers((group ?? {}) as Group, [name]);
  const members = value === null ? others : { ...others, [name]: value };
  return Object.keys(members).length > 0 ? (members as Group) : undefined;
}

function withImmunityTime(
  config: CaptchaConfig | ChallengeConfig | undefined,
  time: number | null,
): CaptchaConfig | ChallengeConfig | undefined {
  const property = time === null ? null : { ...config?.ImmunityTimeProperty, ImmunityTime: time };
  return withMember(config, 'ImmunityTimeProperty', property);
}

function withBodySizeLimits(
  config: AssociationConfig | undefined,
  limits: NonNullable<WebAclSettings['bodySizeLimits']>,
): AssociationConfig | undefined {
  let requestBody = config?.RequestBody;
  for (const [resourceType, limit] of Object.entries(limits)) {
    const type = resourceType as AssociatedResourceType;
    const setting = requestBody?.[type];
    if ((setting?.DefaultSizeInspectionLimit ?? null) === limit) continue;
    requestBody = withMember(
      requestBody,
      type,
      limit && { ...setting, DefaultSizeInspectionLimit: limit },
    );
  }
  if (requestBody === config?.RequestBody) return config;
  return withMember(config, 'RequestBody', requestBody ?? null);
}

function withVisibility(
  config: VisibilityConfig | undefined,
  { sampledRequests, cloudWatchMetrics, metricName }: VisibilitySettings,
): VisibilityConfig | undefined {
  const changes: Partial<VisibilityConfig> = {
    ...(sampledRequests !== undefined && { SampledRequestsEnabled: sampledRequests }),
    ...(cloudWatchMetrics !== undefined && { CloudWatchMetricsEnabled: cloudWatchMetrics }),
    ...(metricName !== undefined && { MetricName: metricName }),
  };
  return Object.keys(changes).length > 0 ? ({ ...config, ...changes } as VisibilityConfig) : config;
}

/** Each setting that is in `settings`, put on the web ACL. Everything else stays as it is. */
function withSettings(webAcl: WebACL, settings: WebAclSettings): WebACL {
  const changed: WebACL = { ...webAcl };
  if (settings.description !== undefined) changed.Description = settings.description ?? '';
  if (settings.defaultAction) {
    changed.DefaultAction = fromWafJson<DefaultAction>(settings.defaultAction);
  }
  if (settings.captchaImmunityTime !== undefined) {
    changed.CaptchaConfig = withImmunityTime(webAcl.CaptchaConfig, settings.captchaImmunityTime);
  }
  if (settings.challengeImmunityTime !== undefined) {
    changed.ChallengeConfig = withImmunityTime(
      webAcl.ChallengeConfig,
      settings.challengeImmunityTime,
    );
  }
  if (settings.tokenDomains) {
    changed.TokenDomains = settings.tokenDomains.length > 0 ? settings.tokenDomains : undefined;
  }
  if (settings.bodySizeLimits) {
    changed.AssociationConfig = withBodySizeLimits(
      webAcl.AssociationConfig,
      settings.bodySizeLimits,
    );
  }
  changed.VisibilityConfig = withVisibility(webAcl.VisibilityConfig, settings);
  return changed;
}

export interface SettingsEdit {
  settings: WebAclSettings;
  /** The same settings as the form was opened with. */
  loaded: WebAclSettings;
}

/**
 * The entries that the user changed between `loaded` and `edited`. Refused when somebody else
 * changed the same one meanwhile, unless it was the same change.
 */
function changedEntries<Settings extends object>(
  subject: string,
  { current, edited, loaded }: { current: Settings; edited: Settings; loaded: Settings },
): Partial<Settings> {
  const names = (Object.keys(edited) as (keyof Settings)[]).filter(
    (name) => !isDeepStrictEqual(edited[name], loaded[name]),
  );
  const isInConflict = names.some(
    (name) =>
      !isDeepStrictEqual(current[name] ?? null, loaded[name] ?? null) &&
      !isDeepStrictEqual(current[name] ?? null, edited[name] ?? null),
  );
  if (isInConflict) throw changedSinceOpenedError(subject);
  return Object.fromEntries(names.map((name) => [name, edited[name]])) as Partial<Settings>;
}

/** The rules with the changed settings of some of them. */
function withRuleVisibility(
  rules: readonly Rule[],
  subject: string,
  edited: NonNullable<WebAclSettings['ruleVisibility']>,
  loaded: WebAclSettings['ruleVisibility'],
): Rule[] {
  const removed = Object.keys(edited).find((name) => !rules.some((rule) => rule.Name === name));
  if (removed !== undefined) {
    throw changedSinceOpenedError(`The rule ${removed}`, 'was removed');
  }
  return rules.map((rule) => {
    const settings = edited[rule.Name ?? ''];
    if (!settings) return rule;
    const changes = changedEntries<VisibilitySettings>(subject, {
      current: toVisibilitySettings(rule.VisibilityConfig),
      edited: settings,
      loaded: loaded?.[rule.Name ?? ''] ?? {},
    });
    return { ...rule, VisibilityConfig: withVisibility(rule.VisibilityConfig, changes) };
  });
}

/** Puts what the form changed on the web ACL, unless somebody else changed the same setting. */
export function changeSettings(webAcl: WebACL, key: WafKey, edit: SettingsEdit): WebACL {
  const subject = `The setting of ${webAclSubject(key)}`;
  const current = toWebAclSettings(webAcl);
  const { tokenDomains, bodySizeLimits, ruleVisibility, ...edited } = edit.settings;
  const changes: WebAclSettings = changedEntries<WebAclSettings>(subject, {
    current,
    edited,
    loaded: edit.loaded,
  });
  if (tokenDomains && !isDeepStrictEqual(tokenDomains, edit.loaded.tokenDomains)) {
    changes.tokenDomains = mergeList(subject, {
      current: current.tokenDomains,
      edited: tokenDomains,
      loaded: edit.loaded.tokenDomains,
    });
  }
  if (bodySizeLimits) {
    changes.bodySizeLimits = changedEntries(subject, {
      current: current.bodySizeLimits,
      edited: bodySizeLimits,
      loaded: edit.loaded.bodySizeLimits ?? {},
    }) as Record<string, SizeInspectionLimit | null>;
  }
  const changed = withSettings(webAcl, changes);
  if (!ruleVisibility) return changed;
  const rules = withRuleVisibility(
    webAcl.Rules ?? [],
    subject,
    ruleVisibility,
    edit.loaded.ruleVisibility,
  );
  return { ...changed, Rules: rules };
}
