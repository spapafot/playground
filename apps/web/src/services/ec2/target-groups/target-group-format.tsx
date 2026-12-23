import StatusIndicator, {
  type StatusIndicatorProps,
} from '@cloudscape-design/components/status-indicator';

import { lambdaPaths } from '../../lambda/lambda-paths';
import { MISSING_VALUE } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import type { AttributeDefinition } from '../load-balancers/load-balancer-format';
import type { TargetGroupSummary } from './target-group-types';

/** The name's place in an ARN split at its colons. */
const FUNCTION_NAME_SEGMENT = 6;
const MAX_DEREGISTRATION_DELAY_SECONDS = 3600;
const MAX_SLOW_START_SECONDS = 900;

export const TARGET_TYPE_LABELS: Readonly<Record<string, string>> = {
  instance: 'Instance',
  ip: 'IP',
  lambda: 'Lambda',
  alb: 'Application Load Balancer',
};

const HEALTH_STATES: Readonly<Record<string, { type: StatusIndicatorProps.Type; label: string }>> =
  {
    healthy: { type: 'success', label: 'Healthy' },
    unhealthy: { type: 'error', label: 'Unhealthy' },
    initial: { type: 'pending', label: 'Initial' },
    unused: { type: 'stopped', label: 'Unused' },
    draining: { type: 'in-progress', label: 'Draining' },
    unavailable: { type: 'warning', label: 'Unavailable' },
  };

export const HEALTH_STATE_ORDER = ['healthy', 'unhealthy', 'unused', 'initial', 'draining'];

export function healthStateLabel(state: string): string {
  return HEALTH_STATES[state]?.label ?? state;
}

export function TargetHealthIndicator({ state }: { state: string | null }) {
  if (!state) return <>{MISSING_VALUE}</>;
  const known = HEALTH_STATES[state];
  return <StatusIndicator type={known?.type ?? 'info'}>{known?.label ?? state}</StatusIndicator>;
}

/** The name and the Playground page of a target; an IP address has no page. */
export function describeTarget(
  targetType: string | null,
  id: string,
): { label: string; href: string | null } {
  if (targetType === 'instance') return { label: id, href: ec2Paths.instance(id) };
  if (targetType === 'alb') {
    // loadbalancer/app/<name>/<id>
    const name = id.split('/').at(-2) ?? id;
    return { label: name, href: ec2Paths.loadBalancer(name) };
  }
  if (targetType === 'lambda') {
    // arn:aws:lambda:<region>:<account>:function:<name>[:<version or alias>]
    const [name = id, qualifier] = id.split(':').slice(FUNCTION_NAME_SEGMENT);
    return {
      label: qualifier ? `${name}:${qualifier}` : name,
      href: lambdaPaths.function(name),
    };
  }
  return { label: id, href: null };
}

export function protocolPort(group: Pick<TargetGroupSummary, 'protocol' | 'port'>): string {
  return group.protocol ? `${group.protocol}: ${group.port ?? ''}` : MISSING_VALUE;
}

export function isHttpTargetGroup(group: Pick<TargetGroupSummary, 'protocol'>): boolean {
  return group.protocol === 'HTTP' || group.protocol === 'HTTPS';
}

const DEREGISTRATION_DELAY: AttributeDefinition = {
  key: 'deregistration_delay.timeout_seconds',
  label: 'Deregistration delay',
  kind: 'seconds',
  min: 0,
  max: MAX_DEREGISTRATION_DELAY_SECONDS,
};

/** The target group attributes Playground shows and edits, by the kind of group. */
export function targetGroupAttributes(group: TargetGroupSummary): readonly AttributeDefinition[] {
  if (group.targetType === 'lambda') {
    return [
      { key: 'lambda.multi_value_headers.enabled', label: 'Multi value headers', kind: 'switch' },
    ];
  }
  if (!isHttpTargetGroup(group)) return [DEREGISTRATION_DELAY];
  return [
    DEREGISTRATION_DELAY,
    { key: 'stickiness.enabled', label: 'Stickiness', kind: 'switch' },
    {
      key: 'slow_start.duration_seconds',
      label: 'Slow start duration',
      kind: 'seconds',
      min: 0,
      max: MAX_SLOW_START_SECONDS,
    },
    {
      key: 'load_balancing.algorithm.type',
      label: 'Load balancing algorithm',
      kind: 'choice',
      options: [
        { value: 'round_robin', label: 'Round robin' },
        { value: 'least_outstanding_requests', label: 'Least outstanding requests' },
        { value: 'weighted_random', label: 'Weighted random' },
      ],
    },
  ];
}
