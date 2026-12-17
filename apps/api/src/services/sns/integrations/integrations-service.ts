import { paginateDescribeAlarms } from '@aws-sdk/client-cloudwatch';
import { ListEventBusesCommand, ListRuleNamesByTargetCommand } from '@aws-sdk/client-eventbridge';
import { paginateListPipes } from '@aws-sdk/client-pipes';
import { GetBucketNotificationConfigurationCommand, ListBucketsCommand } from '@aws-sdk/client-s3';
import { paginateListSchedules } from '@aws-sdk/client-scheduler';
import type { SnsContext } from '../sns-context.js';

export type IntegrationType = 'alarm' | 'bucket' | 'pipe' | 'rule' | 'schedule';

/** A resource of another service that sends messages to a topic. */
export interface TopicIntegration {
  type: IntegrationType;
  name: string;
  /** The event bus of a rule or the group of a schedule; null for the other types. */
  parent: string | null;
}

async function listAlarms(context: SnsContext, topicArn: string): Promise<TopicIntegration[]> {
  const integrations: TopicIntegration[] = [];
  const pages = paginateDescribeAlarms(
    { client: context.cloudwatch() },
    { ActionPrefix: topicArn, AlarmTypes: ['MetricAlarm', 'CompositeAlarm'] },
  );
  for await (const page of pages) {
    for (const alarm of [...(page.MetricAlarms ?? []), ...(page.CompositeAlarms ?? [])]) {
      // The prefix also matches a longer topic name
      const actions = [
        ...(alarm.AlarmActions ?? []),
        ...(alarm.OKActions ?? []),
        ...(alarm.InsufficientDataActions ?? []),
      ];
      if (!actions.includes(topicArn)) continue;
      integrations.push({ type: 'alarm', name: alarm.AlarmName ?? '', parent: null });
    }
  }
  return integrations;
}

async function listBuckets(context: SnsContext, topicArn: string): Promise<TopicIntegration[]> {
  const { Buckets: buckets = [] } = await context.s3().send(new ListBucketsCommand({}));
  const matches = await Promise.all(
    buckets.map(async ({ Name: name = '' }) => {
      const configuration = await context
        .s3()
        .send(new GetBucketNotificationConfigurationCommand({ Bucket: name }));
      const topics = configuration.TopicConfigurations ?? [];
      return topics.some((topic) => topic.TopicArn === topicArn) ? [name] : [];
    }),
  );
  return matches.flat().map((name) => ({ type: 'bucket', name, parent: null }));
}

async function listRules(context: SnsContext, topicArn: string): Promise<TopicIntegration[]> {
  const { EventBuses: eventBuses = [] } = await context
    .eventbridge()
    .send(new ListEventBusesCommand({}));
  const rules = await Promise.all(
    eventBuses.map(async ({ Name: eventBusName = '' }) => {
      const response = await context
        .eventbridge()
        .send(
          new ListRuleNamesByTargetCommand({ TargetArn: topicArn, EventBusName: eventBusName }),
        );
      return (response.RuleNames ?? []).map((name): TopicIntegration => ({
        type: 'rule',
        name,
        parent: eventBusName,
      }));
    }),
  );
  return rules.flat();
}

async function listPipes(context: SnsContext, topicArn: string): Promise<TopicIntegration[]> {
  const integrations: TopicIntegration[] = [];
  const pages = paginateListPipes({ client: context.pipes() }, { TargetPrefix: topicArn });
  for await (const page of pages) {
    for (const pipe of page.Pipes ?? []) {
      if (pipe.Target !== topicArn) continue;
      integrations.push({ type: 'pipe', name: pipe.Name ?? '', parent: null });
    }
  }
  return integrations;
}

async function listSchedules(context: SnsContext, topicArn: string): Promise<TopicIntegration[]> {
  const integrations: TopicIntegration[] = [];
  for await (const page of paginateListSchedules({ client: context.scheduler() }, {})) {
    for (const schedule of page.Schedules ?? []) {
      if (schedule.Target?.Arn !== topicArn) continue;
      integrations.push({
        type: 'schedule',
        name: schedule.Name ?? '',
        parent: schedule.GroupName ?? null,
      });
    }
  }
  return integrations;
}

export async function listTopicIntegrations(
  context: SnsContext,
  topicArn: string,
): Promise<TopicIntegration[]> {
  const integrations = await Promise.all([
    listAlarms(context, topicArn),
    listRules(context, topicArn),
    listPipes(context, topicArn),
    listSchedules(context, topicArn),
    listBuckets(context, topicArn),
  ]);
  return integrations.flat();
}
