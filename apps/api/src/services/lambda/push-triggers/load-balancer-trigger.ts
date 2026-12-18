import { randomBytes } from 'node:crypto';
import {
  CreateRuleCommand,
  CreateTargetGroupCommand,
  DeleteRuleCommand,
  DeleteTargetGroupCommand,
  DeregisterTargetsCommand,
  DescribeTargetGroupsCommand,
  DescribeTargetHealthCommand,
  type Listener,
  type LoadBalancer,
  paginateDescribeListeners,
  paginateDescribeLoadBalancers,
  paginateDescribeRules,
  RegisterTargetsCommand,
  type Rule,
  type RuleCondition,
} from '@aws-sdk/client-elastic-load-balancing-v2';
import { z } from 'zod';
import { apiError, arnSchema } from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';
import {
  connectWithPermission,
  emptyWhenMissing,
  permittedSources,
  revokePermissions,
  type TriggerFields,
  type TriggerTarget,
} from './trigger-target.js';

const PRINCIPAL = 'elasticloadbalancing.amazonaws.com';
const APPLICATION_TYPE = 'application';
const PATH_FIELD = 'path-pattern';
const HOST_FIELD = 'host-header';
const MAX_CONDITION_LENGTH = 128;
const TARGET_GROUP_PREFIX = 'lambda-trigger-';
const TARGET_GROUP_SUFFIX_BYTES = 6;

export const loadBalancerTriggerSchema = z.object({
  source: z.literal('elasticloadbalancing'),
  listenerArn: arnSchema,
  path: z.string().startsWith('/').max(MAX_CONDITION_LENGTH),
  host: z.string().min(1).max(MAX_CONDITION_LENGTH).optional(),
});

export interface LoadBalancerTrigger extends TriggerFields<'elasticloadbalancing'> {
  loadBalancerName: string;
  /** For example "HTTP:80". */
  listener: string;
  ruleArn: string;
  isDefaultRule: boolean;
  path: string | null;
  host: string | null;
  targetGroupArn: string;
}

function listenerLabel({ Protocol: protocol, Port: port }: Listener): string {
  return `${protocol}:${port}`;
}

async function listListeners(
  context: LambdaContext,
  loadBalancer: LoadBalancer,
): Promise<Listener[]> {
  const listeners: Listener[] = [];
  const pages = paginateDescribeListeners(
    { client: context.loadBalancing() },
    { LoadBalancerArn: loadBalancer.LoadBalancerArn },
  );
  for await (const page of pages) listeners.push(...(page.Listeners ?? []));
  return listeners;
}

async function listLoadBalancers(
  context: LambdaContext,
  loadBalancerArns?: string[],
): Promise<LoadBalancer[]> {
  const loadBalancers: LoadBalancer[] = [];
  const pages = paginateDescribeLoadBalancers(
    { client: context.loadBalancing() },
    { LoadBalancerArns: loadBalancerArns },
  );
  for await (const page of pages) loadBalancers.push(...(page.LoadBalancers ?? []));
  return loadBalancers.filter(({ Type: type }) => type === APPLICATION_TYPE);
}

async function listRules(context: LambdaContext, listenerArn: string): Promise<Rule[]> {
  const rules: Rule[] = [];
  const pages = paginateDescribeRules(
    { client: context.loadBalancing() },
    { ListenerArn: listenerArn },
  );
  for await (const page of pages) rules.push(...(page.Rules ?? []));
  return rules;
}

/** Every listener of the Application Load Balancers, for the "Listener" picker. */
export async function listListenerOptions(
  context: LambdaContext,
): Promise<{ arn: string; name: string }[]> {
  const loadBalancers = await listLoadBalancers(context);
  const options = await Promise.all(
    loadBalancers.map(async (loadBalancer) => {
      const listeners = await listListeners(context, loadBalancer);
      return listeners.map((listener) => ({
        arn: listener.ListenerArn ?? '',
        name: `${loadBalancer.LoadBalancerName} (${listenerLabel(listener)})`,
      }));
    }),
  );
  return options.flat();
}

function forwardsTo(rule: Rule, targetGroupArn: string): boolean {
  return (rule.Actions ?? []).some(
    ({ TargetGroupArn: arn, ForwardConfig: forward }) =>
      arn === targetGroupArn ||
      (forward?.TargetGroups ?? []).some((group) => group.TargetGroupArn === targetGroupArn),
  );
}

function conditionText(rule: Rule, field: string): string | null {
  const condition = rule.Conditions?.find((item) => item.Field === field);
  const values =
    condition?.PathPatternConfig?.Values ??
    condition?.HostHeaderConfig?.Values ??
    condition?.Values ??
    [];
  return values.length > 0 ? values.join(', ') : null;
}

async function listTargetGroupTriggers(
  context: LambdaContext,
  target: TriggerTarget,
  targetGroupArn: string,
): Promise<LoadBalancerTrigger[]> {
  const client = context.loadBalancing();
  const [{ TargetGroups: [group] = [] }, { TargetHealthDescriptions: health = [] }] =
    await Promise.all([
      client.send(new DescribeTargetGroupsCommand({ TargetGroupArns: [targetGroupArn] })),
      client.send(new DescribeTargetHealthCommand({ TargetGroupArn: targetGroupArn })),
    ]);
  const isRegistered = health.some(({ Target }) => Target?.Id === target.functionArn);
  const loadBalancerArns = group?.LoadBalancerArns ?? [];
  if (!isRegistered || loadBalancerArns.length === 0) return [];

  const triggers: LoadBalancerTrigger[] = [];
  for (const loadBalancer of await listLoadBalancers(context, loadBalancerArns)) {
    for (const listener of await listListeners(context, loadBalancer)) {
      const rules = await listRules(context, listener.ListenerArn ?? '');
      for (const rule of rules.filter((item) => forwardsTo(item, targetGroupArn))) {
        triggers.push({
          id: `elasticloadbalancing:${rule.RuleArn}`,
          source: 'elasticloadbalancing',
          sourceArn: loadBalancer.LoadBalancerArn ?? '',
          loadBalancerName: loadBalancer.LoadBalancerName ?? '',
          listener: listenerLabel(listener),
          ruleArn: rule.RuleArn ?? '',
          isDefaultRule: rule.IsDefault ?? false,
          path: conditionText(rule, PATH_FIELD),
          host: conditionText(rule, HOST_FIELD),
          targetGroupArn,
        });
      }
    }
  }
  return triggers;
}

export async function listLoadBalancerTriggers(
  context: LambdaContext,
  target: TriggerTarget,
): Promise<LoadBalancerTrigger[]> {
  const triggers = await Promise.all(
    permittedSources(target, PRINCIPAL).map((targetGroupArn) =>
      emptyWhenMissing(listTargetGroupTriggers(context, target, targetGroupArn)),
    ),
  );
  return triggers.flat();
}

async function nextPriority(context: LambdaContext, listenerArn: string): Promise<number> {
  const rules = await listRules(context, listenerArn);
  const priorities = rules
    .map(({ Priority: priority }) => Number(priority))
    .filter(Number.isFinite);
  return Math.max(0, ...priorities) + 1;
}

/** A target group of its own, and a listener rule that forwards the path to it. */
export async function createLoadBalancerTrigger(
  context: LambdaContext,
  target: TriggerTarget,
  { listenerArn, path, host }: z.infer<typeof loadBalancerTriggerSchema>,
): Promise<void> {
  const client = context.loadBalancing();
  const priority = await nextPriority(context, listenerArn);
  const { TargetGroups: [group] = [] } = await client.send(
    new CreateTargetGroupCommand({
      Name: `${TARGET_GROUP_PREFIX}${randomBytes(TARGET_GROUP_SUFFIX_BYTES).toString('hex')}`,
      TargetType: 'lambda',
    }),
  );
  const targetGroupArn = group?.TargetGroupArn ?? '';
  const conditions: RuleCondition[] = [
    { Field: PATH_FIELD, PathPatternConfig: { Values: [path] } },
  ];
  if (host) conditions.push({ Field: HOST_FIELD, HostHeaderConfig: { Values: [host] } });
  const permission = { principal: PRINCIPAL, sourceArn: targetGroupArn };
  try {
    await connectWithPermission(context, target, permission, async () => {
      await client.send(
        new RegisterTargetsCommand({
          TargetGroupArn: targetGroupArn,
          Targets: [{ Id: target.functionArn }],
        }),
      );
      await client.send(
        new CreateRuleCommand({
          ListenerArn: listenerArn,
          Priority: priority,
          Conditions: conditions,
          Actions: [{ Type: 'forward', TargetGroupArn: targetGroupArn }],
        }),
      );
    });
  } catch (error) {
    await client
      .send(new DeleteTargetGroupCommand({ TargetGroupArn: targetGroupArn }))
      .catch(() => undefined);
    throw error;
  }
}

/** Deletes the rule, and with its last rule also what Add trigger made for the function. */
export async function removeLoadBalancerTrigger(
  context: LambdaContext,
  target: TriggerTarget,
  { ruleArn, isDefaultRule, targetGroupArn }: LoadBalancerTrigger,
): Promise<void> {
  if (isDefaultRule) {
    throw apiError(
      'OperationNotPermitted',
      400,
      'The listener forwards to this function by default. Change the default action of the listener first.',
    );
  }
  const client = context.loadBalancing();
  await client.send(new DeleteRuleCommand({ RuleArn: ruleArn }));
  const remaining = await listTargetGroupTriggers(context, target, targetGroupArn);
  if (remaining.length > 0) return;
  await client.send(
    new DeregisterTargetsCommand({
      TargetGroupArn: targetGroupArn,
      Targets: [{ Id: target.functionArn }],
    }),
  );
  await revokePermissions(
    context,
    target,
    ({ principal, sourceArn }) => principal === PRINCIPAL && sourceArn === targetGroupArn,
  );
  if (targetGroupArn.includes(`/${TARGET_GROUP_PREFIX}`)) {
    await client.send(new DeleteTargetGroupCommand({ TargetGroupArn: targetGroupArn }));
  }
}
