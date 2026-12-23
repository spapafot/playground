import Box from '@cloudscape-design/components/box';
import StatusIndicator, {
  type StatusIndicatorProps,
} from '@cloudscape-design/components/status-indicator';

import { MISSING_VALUE } from '../ec2-format';
import type {
  Elbv2LoadBalancerType,
  KeyValueAttribute,
  ListenerAction,
  ListenerSummary,
  LoadBalancerType,
  RuleCondition,
  RuleTransform,
} from './load-balancer-types';

export const LOAD_BALANCER_TYPE_LABELS: Readonly<Record<LoadBalancerType, string>> = {
  application: 'Application',
  network: 'Network',
  gateway: 'Gateway',
  classic: 'Classic',
};

const STATES: Readonly<Record<string, { type: StatusIndicatorProps.Type; label: string }>> = {
  active: { type: 'success', label: 'Active' },
  provisioning: { type: 'in-progress', label: 'Provisioning' },
  active_impaired: { type: 'warning', label: 'Active impaired' },
  failed: { type: 'error', label: 'Failed' },
};

export function LoadBalancerStateIndicator({ state }: { state: string | null }) {
  if (!state) return <>{MISSING_VALUE}</>;
  const known = STATES[state];
  return <StatusIndicator type={known?.type ?? 'info'}>{known?.label ?? state}</StatusIndicator>;
}

/** "HTTP:80", or the Gateway Load Balancer's "IP listener" that has no protocol or port. */
export function listenerLabel(listener: Pick<ListenerSummary, 'protocol' | 'port'>): string {
  return listener.protocol ? `${listener.protocol}:${listener.port ?? ''}` : 'IP listener';
}

/** "listener HTTP:80" in a sentence, or only "listener" for the one of a Gateway Load Balancer. */
export function namedListener(listener: Pick<ListenerSummary, 'protocol' | 'port'>): string {
  return listener.protocol ? `listener ${listenerLabel(listener)}` : 'listener';
}

/** The part of the traffic a target group gets, for example "25%". */
export function weightPercent(weights: readonly number[], index: number): string {
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const share = total === 0 ? 0 : ((weights[index] ?? 0) / total) * 100;
  return `${Number(share.toFixed(1))}%`;
}

/** " (weight 1, 25%)" next to a target group that shares the traffic, otherwise nothing. */
export function weightSuffix(weights: readonly number[], index: number): string {
  return weights.length > 1
    ? ` (weight ${weights[index] ?? 0}, ${weightPercent(weights, index)})`
    : '';
}

/** Actions that run before the routing action. Playground shows them and cannot write them. */
const PRE_ROUTING_ACTION_LABELS: Readonly<Record<string, string>> = {
  'authenticate-oidc': 'Authenticate users: OpenID Connect',
  'authenticate-cognito': 'Authenticate users: Amazon Cognito',
  'jwt-validation': 'Validate tokens: JSON web token (JWT)',
};

export function describeAction(action: ListenerAction): string {
  if (action.type === 'forward') {
    const weights = action.targetGroups.map((group) => group.weight ?? 0);
    const names = action.targetGroups
      .map((group, index) => `${group.name}${weightSuffix(weights, index)}`)
      .join(', ');
    return `Forward to target group: ${names || MISSING_VALUE}`;
  }
  if (action.type === 'redirect' && action.redirect) {
    const { protocol, host, port, path, query, statusCode } = action.redirect;
    const target = `${protocol ?? ''}://${host ?? ''}:${port ?? ''}${path ?? ''}`;
    return `Redirect to ${target}${query ? `?${query}` : ''} (${statusCode ?? ''})`;
  }
  if (action.type === 'fixed-response' && action.fixedResponse) {
    return `Return fixed response: ${action.fixedResponse.statusCode ?? ''}`;
  }
  return PRE_ROUTING_ACTION_LABELS[action.type] ?? action.type;
}

const CONDITION_LABELS: Readonly<Record<string, string>> = {
  'path-pattern': 'Path pattern',
  'host-header': 'Host header',
  'http-request-method': 'HTTP request method',
  'query-string': 'Query string',
  'source-ip': 'Source IP',
};

export function describeCondition(condition: RuleCondition): string {
  const label =
    condition.field === 'http-header'
      ? `HTTP header ${condition.headerName ?? ''}`
      : (CONDITION_LABELS[condition.field] ?? condition.field);
  const values =
    condition.field === 'query-string'
      ? condition.queryStrings.map(({ key, value }) => (key ? `${key}=${value}` : value))
      : condition.values;
  const verb = condition.isRegex ? 'matches the regular expression' : 'is';
  return `${label} ${verb} ${values.join(' or ')}`;
}

const TRANSFORM_LABELS: Readonly<Record<string, string>> = {
  'url-rewrite': 'URL rewrite',
  'host-header-rewrite': 'Host header rewrite',
};

export function describeTransform({ type, regex, replace }: RuleTransform): string {
  return `${TRANSFORM_LABELS[type] ?? type}: ${regex} to ${replace}`;
}

/** The conditions, transforms and actions of a rule, for the tables that list rules. */
export function TextLines({ lines }: { lines: readonly string[] }) {
  if (lines.length === 0) return <>{MISSING_VALUE}</>;
  return lines.map((line, index) => <Box key={index}>{line}</Box>);
}

export interface AttributeDefinition {
  key: string;
  label: string;
  kind: 'switch' | 'seconds' | 'choice';
  min?: number;
  max?: number;
  /** The values of a "choice" attribute. */
  options?: ReadonlyArray<{ value: string; label: string }>;
}

const DELETION_PROTECTION: AttributeDefinition = {
  key: 'deletion_protection.enabled',
  label: 'Deletion protection',
  kind: 'switch',
};
const CROSS_ZONE: AttributeDefinition = {
  key: 'load_balancing.cross_zone.enabled',
  label: 'Cross-zone load balancing',
  kind: 'switch',
};
const MAX_IDLE_TIMEOUT_SECONDS = 4000;

/** The attributes Playground shows and edits per type; the emulator stores each of them. */
export const LOAD_BALANCER_ATTRIBUTES: Readonly<
  Record<Elbv2LoadBalancerType, readonly AttributeDefinition[]>
> = {
  application: [
    DELETION_PROTECTION,
    {
      key: 'idle_timeout.timeout_seconds',
      label: 'Connection idle timeout',
      kind: 'seconds',
      min: 1,
      max: MAX_IDLE_TIMEOUT_SECONDS,
    },
    { key: 'routing.http2.enabled', label: 'HTTP/2', kind: 'switch' },
    {
      key: 'routing.http.drop_invalid_header_fields.enabled',
      label: 'Drop invalid header fields',
      kind: 'switch',
    },
  ],
  network: [DELETION_PROTECTION, CROSS_ZONE],
  gateway: [DELETION_PROTECTION, CROSS_ZONE],
};

export function formatSwitch(enabled: boolean): string {
  return enabled ? 'On' : 'Off';
}

export function formatAttribute(
  definition: AttributeDefinition,
  attributes: readonly KeyValueAttribute[],
): string {
  const value = attributes.find((attribute) => attribute.key === definition.key)?.value;
  if (value === undefined || value === '') return MISSING_VALUE;
  if (definition.kind === 'switch') return formatSwitch(value === 'true');
  if (definition.kind === 'choice') {
    return definition.options?.find((option) => option.value === value)?.label ?? value;
  }
  return `${value} seconds`;
}
