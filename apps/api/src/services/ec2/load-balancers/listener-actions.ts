import type {
  Action,
  FixedResponseActionConfig,
  RedirectActionConfig,
  Rule,
  RuleCondition,
  RuleTransform as SdkRuleTransform,
} from '@aws-sdk/client-elastic-load-balancing-v2';
import { arnId, LoadBalancingRequestError, nameFromArn } from './load-balancing-helpers.js';

const NAME_TAG_KEY = 'Name';

export interface ListenerTargetGroup {
  arn: string;
  name: string;
  weight: number | null;
}

export interface RedirectSummary {
  protocol: string | null;
  host: string | null;
  port: string | null;
  path: string | null;
  query: string | null;
  /** HTTP_301 or HTTP_302 */
  statusCode: string | null;
}

export interface ListenerAction {
  /** forward, redirect, fixed-response, or one Playground only shows (authenticate-oidc). */
  type: string;
  targetGroups: ListenerTargetGroup[];
  /** How long a client keeps its target group; null when stickiness is off. */
  stickinessSeconds: number | null;
  redirect: RedirectSummary | null;
  fixedResponse: {
    statusCode: string | null;
    contentType: string | null;
    messageBody: string | null;
  } | null;
}

export interface ForwardActionInput {
  type: 'forward';
  targetGroups: Array<{ arn: string; weight?: number }>;
  stickinessSeconds?: number;
}

export interface RedirectActionInput {
  type: 'redirect';
  protocol: string;
  host: string;
  port: string;
  path: string;
  query: string;
  statusCode: 'HTTP_301' | 'HTTP_302';
}

export interface FixedResponseActionInput {
  type: 'fixed-response';
  statusCode: string;
  contentType?: string;
  messageBody?: string;
}

export type ListenerActionInput =
  ForwardActionInput | RedirectActionInput | FixedResponseActionInput;

const ROUTING_ACTION_TYPES: ReadonlySet<string> = new Set([
  'forward',
  'redirect',
  'fixed-response',
] satisfies Array<ListenerActionInput['type']>);

export interface QueryStringPair {
  key: string | null;
  value: string;
}

export interface RuleConditionSummary {
  /** path-pattern, host-header, http-header, query-string, http-request-method, source-ip */
  field: string;
  /** For a query-string condition the pairs as text; queryStrings holds them apart. */
  values: string[];
  queryStrings: QueryStringPair[];
  /** The header name of an http-header condition. */
  headerName: string | null;
  /** Whether the values are regular expressions, not text with wildcards. */
  isRegex: boolean;
}

export type RuleConditionInput =
  | { field: 'path-pattern' | 'host-header'; values: string[]; isRegex?: boolean }
  | { field: 'http-request-method' | 'source-ip'; values: string[] }
  | { field: 'http-header'; headerName: string; values: string[]; isRegex?: boolean }
  | { field: 'query-string'; queryStrings: Array<{ key?: string; value: string }> };

/** Rewrites the request before the actions run. Playground shows it and leaves it as it is. */
export interface RuleTransform {
  /** url-rewrite or host-header-rewrite */
  type: string;
  regex: string;
  replace: string;
}

export interface RuleSummary {
  ruleId: string;
  arn: string;
  /** The Name tag. */
  name: string | null;
  /** A number as text, or "default". */
  priority: string;
  isDefault: boolean;
  conditions: RuleConditionSummary[];
  transforms: RuleTransform[];
  actions: ListenerAction[];
}

function toTargetGroups(action: Action): ListenerTargetGroup[] {
  const weighted = action.ForwardConfig?.TargetGroups ?? [];
  if (weighted.length > 0) {
    return weighted.map((group) => ({
      arn: group.TargetGroupArn ?? '',
      name: nameFromArn(group.TargetGroupArn ?? ''),
      weight: group.Weight ?? null,
    }));
  }
  const arn = action.TargetGroupArn;
  return arn ? [{ arn, name: nameFromArn(arn), weight: null }] : [];
}

function toRedirect(redirect: RedirectActionConfig): RedirectSummary {
  return {
    protocol: redirect.Protocol ?? null,
    host: redirect.Host ?? null,
    port: redirect.Port ?? null,
    path: redirect.Path ?? null,
    query: redirect.Query ?? null,
    statusCode: redirect.StatusCode ?? null,
  };
}

function toFixedResponse(response: FixedResponseActionConfig) {
  return {
    statusCode: response.StatusCode ?? null,
    contentType: response.ContentType ?? null,
    messageBody: response.MessageBody ?? null,
  };
}

function toListenerAction(action: Action): ListenerAction {
  const stickiness = action.ForwardConfig?.TargetGroupStickinessConfig;
  return {
    type: action.Type ?? '',
    targetGroups: toTargetGroups(action),
    stickinessSeconds: stickiness?.Enabled ? (stickiness.DurationSeconds ?? null) : null,
    redirect: action.RedirectConfig ? toRedirect(action.RedirectConfig) : null,
    fixedResponse: action.FixedResponseConfig ? toFixedResponse(action.FixedResponseConfig) : null,
  };
}

/** In the order they run: the emulator answers them in the order they were sent. */
export function toListenerActions(actions: readonly Action[] = []): ListenerAction[] {
  return [...actions]
    .sort((left, right) => (left.Order ?? 0) - (right.Order ?? 0))
    .map(toListenerAction);
}

/**
 * Playground writes one routing action. A sign-in or token action before it can only come from
 * outside Playground, and a change would drop it.
 */
export function assertOnlyRoutingAction(actions: readonly Action[] = []): void {
  const other = actions.find((action) => !ROUTING_ACTION_TYPES.has(action.Type ?? ''));
  if (!other) return;
  throw new LoadBalancingRequestError(
    'UnsupportedAction',
    `Playground cannot change this: saving would remove its ${other.Type} action.`,
  );
}

function toForwardAction(input: ForwardActionInput): Action {
  const [first] = input.targetGroups;
  if (input.targetGroups.length === 1 && input.stickinessSeconds === undefined) {
    return { Type: 'forward', TargetGroupArn: first?.arn };
  }
  return {
    Type: 'forward',
    ForwardConfig: {
      TargetGroups: input.targetGroups.map((group) => ({
        TargetGroupArn: group.arn,
        Weight: group.weight,
      })),
      TargetGroupStickinessConfig:
        input.stickinessSeconds === undefined
          ? { Enabled: false }
          : { Enabled: true, DurationSeconds: input.stickinessSeconds },
    },
  };
}

/** The one routing action of a listener or rule, as the SDK takes it. */
export function toSdkActions(input: ListenerActionInput): Action[] {
  switch (input.type) {
    case 'forward':
      return [toForwardAction(input)];
    case 'redirect':
      return [
        {
          Type: 'redirect',
          RedirectConfig: {
            Protocol: input.protocol,
            Host: input.host,
            Port: input.port,
            Path: input.path,
            Query: input.query,
            StatusCode: input.statusCode,
          },
        },
      ];
    case 'fixed-response':
      return [
        {
          Type: 'fixed-response',
          FixedResponseConfig: {
            StatusCode: input.statusCode,
            ContentType: input.contentType,
            MessageBody: input.messageBody || undefined,
          },
        },
      ];
  }
}

export function toRuleCondition(condition: RuleCondition): RuleConditionSummary {
  const queryStrings = (condition.QueryStringConfig?.Values ?? []).map((pair) => ({
    key: pair.Key ?? null,
    value: pair.Value ?? '',
  }));
  const regexValues =
    condition.PathPatternConfig?.RegexValues ??
    condition.HostHeaderConfig?.RegexValues ??
    condition.HttpHeaderConfig?.RegexValues ??
    condition.RegexValues ??
    [];
  const isRegex = regexValues.length > 0;
  const values =
    condition.PathPatternConfig?.Values ??
    condition.HostHeaderConfig?.Values ??
    condition.HttpHeaderConfig?.Values ??
    condition.HttpRequestMethodConfig?.Values ??
    condition.SourceIpConfig?.Values ??
    (queryStrings.length > 0
      ? queryStrings.map((pair) => (pair.key ? `${pair.key}=${pair.value}` : pair.value))
      : (condition.Values ?? []));
  return {
    field: condition.Field ?? '',
    values: isRegex ? regexValues : values,
    queryStrings,
    headerName: condition.HttpHeaderConfig?.HttpHeaderName ?? null,
    isRegex,
  };
}

/** A condition has text with wildcards or regular expressions, never both. */
function toSdkValues(values: string[], isRegex: boolean | undefined) {
  return isRegex ? { RegexValues: values } : { Values: values };
}

export function toSdkCondition(input: RuleConditionInput): RuleCondition {
  switch (input.field) {
    case 'path-pattern':
      return { Field: input.field, PathPatternConfig: toSdkValues(input.values, input.isRegex) };
    case 'host-header':
      return { Field: input.field, HostHeaderConfig: toSdkValues(input.values, input.isRegex) };
    case 'http-request-method':
      return { Field: input.field, HttpRequestMethodConfig: { Values: input.values } };
    case 'source-ip':
      return { Field: input.field, SourceIpConfig: { Values: input.values } };
    case 'http-header':
      return {
        Field: input.field,
        HttpHeaderConfig: {
          HttpHeaderName: input.headerName,
          ...toSdkValues(input.values, input.isRegex),
        },
      };
    case 'query-string':
      return {
        Field: input.field,
        QueryStringConfig: {
          Values: input.queryStrings.map((pair) => ({
            Key: pair.key || undefined,
            Value: pair.value,
          })),
        },
      };
  }
}

function toRuleTransforms(transform: SdkRuleTransform): RuleTransform[] {
  const { Rewrites: rewrites = [] } =
    transform.UrlRewriteConfig ?? transform.HostHeaderRewriteConfig ?? {};
  return rewrites.map((rewrite) => ({
    type: transform.Type ?? '',
    regex: rewrite.Regex ?? '',
    replace: rewrite.Replace ?? '',
  }));
}

export function toRuleSummary(
  rule: Rule,
  tags: ReadonlyArray<{ key: string; value: string }> = [],
): RuleSummary {
  const arn = rule.RuleArn ?? '';
  return {
    ruleId: arnId(arn),
    arn,
    name: tags.find((tag) => tag.key === NAME_TAG_KEY)?.value || null,
    priority: rule.Priority ?? '',
    isDefault: rule.IsDefault ?? false,
    conditions: (rule.Conditions ?? []).map(toRuleCondition),
    transforms: (rule.Transforms ?? []).flatMap(toRuleTransforms),
    actions: toListenerActions(rule.Actions),
  };
}
