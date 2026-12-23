import { DescribeTaskDefinitionCommand } from '@aws-sdk/client-ecs';
import { ListRuleNamesByTargetCommand } from '@aws-sdk/client-eventbridge';
import { DEFAULT_EVENT_BUS_NAME } from '../../eventbridge/buses/bus-service.js';
import {
  createRule,
  deleteRule,
  getRule,
  updateRule,
  type RuleDetail,
  type RuleState,
} from '../../eventbridge/rules/rule-service.js';
import type { RuleTarget, RuleTargetInput } from '../../eventbridge/rules/rule-target.js';
import { getClusterArn } from '../clusters/clusters-service.js';
import {
  invalidParameter,
  notFound,
  taskDefinitionName,
  type ContainerOverrideInput,
  type NetworkInput,
  type NetworkSettings,
} from '../ecs-common.js';
import type { EcsContext } from '../ecs-context.js';
import { withRollback } from '../with-rollback.js';
import { ensureEventsRole } from './events-role.js';
import { readContainerOverrides, toOverrideInput } from './override-input.js';

const FARGATE = 'FARGATE';
const AWSVPC_NETWORK_MODE = 'awsvpc';

export interface ScheduledTask {
  ruleName: string;
  ruleArn: string;
  description: string | null;
  state: RuleState;
  scheduleExpression: string;
  /** "family:revision", or a family when the rule follows its latest revision. */
  taskDefinition: string;
  taskCount: number;
  launchType: string;
  network: NetworkSettings | null;
  roleArn: string | null;
  containerOverrides: ContainerOverrideInput[];
  /** The rule's targets besides these tasks, for example a queue added in EventBridge. */
  otherTargetCount: number;
}

export interface ScheduledTaskInput {
  description?: string;
  scheduleExpression: string;
  /** "family:revision" or a family. */
  taskDefinition: string;
  taskCount: number;
  network?: NetworkInput;
  containerOverrides: ContainerOverrideInput[];
  /** Without a role, ecsEventsRole is used, and made when the account has none. */
  roleArn?: string;
}

interface TaskDefinitionFacts {
  arn: string;
  containerNames: string[];
}

/** The rule's tasks on this cluster; null for a rule that has none or runs on events. */
function toScheduledTask(rule: RuleDetail, clusterArn: string): ScheduledTask | null {
  const target = rule.targets.find((candidate) => candidate.arn === clusterArn);
  if (!target?.ecsTask || !rule.scheduleExpression) return null;
  const { ecsTask } = target;
  return {
    ruleName: rule.name,
    ruleArn: rule.arn,
    description: rule.description,
    state: rule.state,
    scheduleExpression: rule.scheduleExpression,
    taskDefinition: taskDefinitionName(ecsTask.taskDefinitionArn) ?? '',
    taskCount: ecsTask.taskCount,
    launchType: ecsTask.launchType,
    network:
      ecsTask.subnets.length > 0
        ? {
            subnets: ecsTask.subnets,
            securityGroups: ecsTask.securityGroups,
            assignPublicIp: ecsTask.assignPublicIp,
          }
        : null,
    roleArn: target.roleArn,
    containerOverrides: readContainerOverrides(target.input),
    otherTargetCount: rule.targets.length - 1,
  };
}

/** Null when the rule was deleted since it was listed, or never existed. */
async function findRule(context: EcsContext, ruleName: string): Promise<RuleDetail | null> {
  try {
    return await getRule(context.eventBridge, DEFAULT_EVENT_BUS_NAME, ruleName);
  } catch (error) {
    if (error instanceof Error && error.name === 'ResourceNotFoundException') return null;
    throw error;
  }
}

async function listRuleNames(context: EcsContext, targetArn: string): Promise<string[]> {
  const ruleNames: string[] = [];
  let nextToken: string | undefined;
  do {
    const page = await context.eventBridge
      .eventbridge()
      .send(new ListRuleNamesByTargetCommand({ TargetArn: targetArn, NextToken: nextToken }));
    ruleNames.push(...(page.RuleNames ?? []));
    nextToken = page.NextToken;
  } while (nextToken);
  return ruleNames;
}

export async function listScheduledTasks(
  context: EcsContext,
  clusterName: string,
): Promise<ScheduledTask[]> {
  const clusterArn = await getClusterArn(context, clusterName);
  const ruleNames = await listRuleNames(context, clusterArn);
  const rules = await Promise.all(ruleNames.map((ruleName) => findRule(context, ruleName)));
  return rules.flatMap((rule) => (rule && toScheduledTask(rule, clusterArn)) ?? []);
}

async function describeScheduledTask(
  context: EcsContext,
  clusterName: string,
  ruleName: string,
): Promise<{ rule: RuleDetail; scheduledTask: ScheduledTask; clusterArn: string }> {
  const clusterArn = await getClusterArn(context, clusterName);
  const rule = await findRule(context, ruleName);
  const scheduledTask = rule && toScheduledTask(rule, clusterArn);
  if (!rule || !scheduledTask) {
    throw notFound(
      'ScheduledTaskNotFoundException',
      `The cluster ${clusterName} has no scheduled task ${ruleName}.`,
    );
  }
  return { rule, scheduledTask, clusterArn };
}

export async function getScheduledTask(
  context: EcsContext,
  clusterName: string,
  ruleName: string,
): Promise<ScheduledTask> {
  return (await describeScheduledTask(context, clusterName, ruleName)).scheduledTask;
}

/**
 * EventBridge stores a target without looking at it, and a run that ECS refuses shows nowhere, so
 * what the task definition needs is checked here.
 */
async function checkTaskDefinition(
  context: EcsContext,
  input: ScheduledTaskInput,
): Promise<TaskDefinitionFacts> {
  const { taskDefinition } = await context
    .ecs()
    .send(new DescribeTaskDefinitionCommand({ taskDefinition: input.taskDefinition }));
  if (taskDefinition?.networkMode === AWSVPC_NETWORK_MODE && !input.network) {
    throw invalidParameter('Tasks with the awsvpc network mode need at least one subnet.');
  }
  const containerNames = (taskDefinition?.containerDefinitions ?? []).map(({ name = '' }) => name);
  const unknown = input.containerOverrides.find(({ name }) => !containerNames.includes(name));
  if (unknown) {
    throw invalidParameter(`The task definition has no container named ${unknown.name}.`);
  }
  return { arn: taskDefinition?.taskDefinitionArn ?? '', containerNames };
}

function toTarget(
  input: ScheduledTaskInput,
  clusterArn: string,
  roleArn: string,
  taskDefinition: TaskDefinitionFacts,
  current?: RuleTarget,
): RuleTargetInput {
  return {
    ...(current && keepTarget(current)),
    arn: clusterArn,
    roleArn,
    input: toOverrideInput(
      current?.input ?? null,
      input.containerOverrides,
      taskDefinition.containerNames,
    ),
    ecsTask: {
      taskDefinitionArn: taskDefinition.arn,
      taskCount: input.taskCount,
      launchType: current?.ecsTask?.launchType ?? FARGATE,
      subnets: input.network?.subnets ?? [],
      securityGroups: input.network?.securityGroups ?? [],
      assignPublicIp: input.network?.assignPublicIp ?? false,
    },
  };
}

/** A target as it is, in the shape an update takes. */
function keepTarget(target: RuleTarget): RuleTargetInput {
  return {
    id: target.id,
    arn: target.arn,
    roleArn: target.roleArn ?? undefined,
    input: target.input ?? undefined,
    sqsMessageGroupId: target.sqsMessageGroupId ?? undefined,
    kinesisPartitionKeyPath: target.kinesisPartitionKeyPath ?? undefined,
    ecsTask: target.ecsTask ?? undefined,
    http: target.http ?? undefined,
    maximumRetryAttempts: target.maximumRetryAttempts,
    maximumEventAgeInSeconds: target.maximumEventAgeInSeconds,
    deadLetterQueueArn: target.deadLetterQueueArn ?? undefined,
  };
}

export async function createScheduledTask(
  context: EcsContext,
  clusterName: string,
  ruleName: string,
  input: ScheduledTaskInput,
): Promise<ScheduledTask> {
  const clusterArn = await getClusterArn(context, clusterName);
  const taskDefinition = await checkTaskDefinition(context, input);
  await withRollback(async (onFailure) => {
    const roleArn = input.roleArn ?? (await ensureEventsRole(context.eventBridge.iam(), onFailure));
    const { targetError } = await createRule(context.eventBridge, DEFAULT_EVENT_BUS_NAME, {
      name: ruleName,
      description: input.description,
      state: 'ENABLED',
      scheduleExpression: input.scheduleExpression,
      targets: [toTarget(input, clusterArn, roleArn, taskDefinition)],
    });
    if (targetError) {
      // A schedule without its tasks would run nothing
      onFailure(() => deleteRule(context.eventBridge, DEFAULT_EVENT_BUS_NAME, ruleName));
      throw invalidParameter(targetError);
    }
  });
  return getScheduledTask(context, clusterName, ruleName);
}

export async function updateScheduledTask(
  context: EcsContext,
  clusterName: string,
  ruleName: string,
  input: ScheduledTaskInput,
): Promise<ScheduledTask> {
  const { rule, clusterArn } = await describeScheduledTask(context, clusterName, ruleName);
  const taskDefinition = await checkTaskDefinition(context, input);
  const current = rule.targets.find((target) => target.arn === clusterArn);
  await withRollback(async (onFailure) => {
    const roleArn = input.roleArn ?? (await ensureEventsRole(context.eventBridge.iam(), onFailure));
    await updateRule(context.eventBridge, DEFAULT_EVENT_BUS_NAME, ruleName, {
      description: input.description,
      state: rule.state,
      scheduleExpression: input.scheduleExpression,
      targets: rule.targets.map((target) =>
        target === current
          ? toTarget(input, clusterArn, roleArn, taskDefinition, target)
          : keepTarget(target),
      ),
    });
  });
  return getScheduledTask(context, clusterName, ruleName);
}
