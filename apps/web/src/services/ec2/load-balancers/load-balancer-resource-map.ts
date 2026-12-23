import type {
  GraphEdge,
  GraphNode,
  ResourceMapGraphModel,
} from '../../../components/resource-map/resource-map-graph';
import { ec2Paths } from '../ec2-paths';
import {
  describeTarget,
  healthStateLabel,
  TARGET_TYPE_LABELS,
} from '../target-groups/target-group-format';
import {
  describeAction,
  describeCondition,
  describeTransform,
  listenerLabel,
} from './load-balancer-format';
import type {
  Elbv2LoadBalancerType,
  ListenerAction,
  ListenerSummary,
  LoadBalancerResourceMap,
  ResourceMapTarget,
  ResourceMapTargetGroup,
  RuleSummary,
} from './load-balancer-types';

const STATUS_TYPES: Readonly<Record<string, NonNullable<GraphNode['status']>['type']>> = {
  healthy: 'success',
  unhealthy: 'error',
  unavailable: 'warning',
  initial: 'pending',
  unused: 'stopped',
};

/** The same target can be in two groups, so its node carries the group's ARN. */
function targetNodeId(group: ResourceMapTargetGroup, target: ResourceMapTarget): string {
  return [group.arn, target.id, target.port ?? ''].join('|');
}

function forwardEdges(from: string, actions: readonly ListenerAction[]): GraphEdge[] {
  return actions.flatMap((action) => action.targetGroups.map((group) => ({ from, to: group.arn })));
}

function describeActions(actions: readonly ListenerAction[]): string {
  return actions.map(describeAction).join(', ');
}

/** Two listeners can have rules with the same priority, so the label names the listener. */
function ruleNode(listener: ListenerSummary, rule: RuleSummary): GraphNode {
  const place = `${listenerLabel(listener)} ${rule.isDefault ? 'default' : `priority ${rule.priority}`}`;
  const conditions = rule.conditions.map(describeCondition).join(' and ');
  return {
    id: rule.arn,
    label: rule.name ? `${rule.name} (${place})` : place,
    detail: [conditions, ...rule.transforms.map(describeTransform), describeActions(rule.actions)]
      .filter(Boolean)
      .join('. '),
    href: null,
  };
}

function targetGroupNode(group: ResourceMapTargetGroup): GraphNode {
  const type = TARGET_TYPE_LABELS[group.targetType ?? ''] ?? group.targetType;
  const port = group.protocol ? `${group.protocol}:${group.port ?? ''}` : null;
  return {
    id: group.arn,
    label: group.name,
    detail: [type, port].filter(Boolean).join(', '),
    href: ec2Paths.targetGroup(group.name),
  };
}

function targetNode(group: ResourceMapTargetGroup, target: ResourceMapTarget): GraphNode {
  const { label, href } = describeTarget(group.targetType, target.id);
  const state = target.state ?? 'unknown';
  return {
    id: targetNodeId(group, target),
    label: target.port === null ? label : `${label}:${target.port}`,
    detail: target.description,
    href,
    status: { type: STATUS_TYPES[state] ?? 'info', text: healthStateLabel(state) },
  };
}

/** Listeners, their rules, the target groups and their targets, from left to right. */
export function buildLoadBalancerMap(
  type: Elbv2LoadBalancerType,
  { listeners, targetGroups }: LoadBalancerResourceMap,
): ResourceMapGraphModel {
  // Only an Application Load Balancer has rules; the others forward from the listener
  const hasRules = type === 'application';
  const rules = listeners.flatMap((listener) => listener.rules);
  return {
    columns: [
      {
        title: 'Listeners',
        showCount: true,
        description: 'Check for connection requests',
        empty: 'No listeners',
        nodes: listeners.map((listener) => ({
          id: listener.arn,
          label: listenerLabel(listener),
          detail: hasRules ? null : describeActions(listener.defaultActions),
          href: null,
        })),
      },
      ...(hasRules
        ? [
            {
              title: 'Rules',
              showCount: true,
              description: 'Decide where requests go',
              empty: 'No rules',
              nodes: listeners.flatMap((listener) =>
                listener.rules.map((rule) => ruleNode(listener, rule)),
              ),
            },
          ]
        : []),
      {
        title: 'Target groups',
        showCount: true,
        description: 'Route requests to targets',
        empty: 'No target groups',
        nodes: targetGroups.map(targetGroupNode),
      },
      {
        title: 'Targets',
        showCount: true,
        description: 'Receive the traffic',
        empty: 'No targets',
        nodes: targetGroups.flatMap((group) =>
          group.targets.map((target) => targetNode(group, target)),
        ),
      },
    ],
    edges: [
      ...listeners.flatMap((listener) =>
        hasRules
          ? listener.rules.map((rule) => ({ from: listener.arn, to: rule.arn }))
          : forwardEdges(listener.arn, listener.defaultActions),
      ),
      ...rules.flatMap((rule) => forwardEdges(rule.arn, rule.actions)),
      ...targetGroups.flatMap((group) =>
        group.targets.map((target) => ({ from: group.arn, to: targetNodeId(group, target) })),
      ),
    ],
  };
}

/** The nodes of the unhealthy targets, for the "Unhealthy target map". */
export function unhealthyTargetIds({ targetGroups }: LoadBalancerResourceMap): string[] {
  return targetGroups.flatMap((group) =>
    group.targets
      .filter((target) => target.state === 'unhealthy')
      .map((target) => targetNodeId(group, target)),
  );
}
