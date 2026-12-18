import { paginateDescribeLogGroups } from '@aws-sdk/client-cloudwatch-logs';
import { DescribeTableCommand, paginateListTables } from '@aws-sdk/client-dynamodb';
import { ListEventBusesCommand } from '@aws-sdk/client-eventbridge';
import { ListBucketsCommand } from '@aws-sdk/client-s3';
import { paginateListTopics } from '@aws-sdk/client-sns';
import { paginateListQueues } from '@aws-sdk/client-sqs';
import { listFunctions } from '../functions/functions-service.js';
import type { LambdaContext } from '../lambda-context.js';
import { listRuleOptions } from '../push-triggers/eventbridge-trigger.js';
import { listIotRuleOptions } from '../push-triggers/iot-trigger.js';
import { listListenerOptions } from '../push-triggers/load-balancer-trigger.js';

/** A resource of another service that a Lambda form can point at. */
export interface ResourceOption {
  arn: string;
  name: string;
}

function lastSegment(text: string, separator: string): string {
  return text.slice(text.lastIndexOf(separator) + 1);
}

/** Queue URLs end in "/<account>/<name>", which is everything the ARN needs beside the Region. */
async function listQueues(context: LambdaContext): Promise<ResourceOption[]> {
  const options: ResourceOption[] = [];
  for await (const page of paginateListQueues({ client: context.sqs() }, {})) {
    for (const url of page.QueueUrls ?? []) {
      const [account = '', name = ''] = url.split('/').slice(-2);
      options.push({ arn: `arn:aws:sqs:${context.region}:${account}:${name}`, name });
    }
  }
  return options;
}

async function listTopics(context: LambdaContext): Promise<ResourceOption[]> {
  const options: ResourceOption[] = [];
  for await (const page of paginateListTopics({ client: context.sns() }, {})) {
    for (const { TopicArn: arn = '' } of page.Topics ?? []) {
      options.push({ arn, name: lastSegment(arn, ':') });
    }
  }
  return options;
}

async function listFunctionOptions(context: LambdaContext): Promise<ResourceOption[]> {
  const functions = await listFunctions(context);
  return functions.map(({ functionArn, functionName }) => ({
    arn: functionArn,
    name: functionName,
  }));
}

async function listEventBuses(context: LambdaContext): Promise<ResourceOption[]> {
  const { EventBuses: buses = [] } = await context
    .eventBridge()
    .send(new ListEventBusesCommand({}));
  return buses.map(({ Arn: arn = '', Name: name = '' }) => ({ arn, name }));
}

/** The buckets of the shared S3 location field. */
export async function listS3Buckets(
  context: LambdaContext,
): Promise<{ name: string; createdAt: string | null }[]> {
  const { Buckets: buckets = [] } = await context.s3().send(new ListBucketsCommand({}));
  return buckets.map(({ Name: name = '', CreationDate: createdAt }) => ({
    name,
    createdAt: createdAt?.toISOString() ?? null,
  }));
}

async function listBuckets(context: LambdaContext): Promise<ResourceOption[]> {
  const buckets = await listS3Buckets(context);
  return buckets.map(({ name }) => ({ arn: `arn:aws:s3:::${name}`, name }));
}

async function listLogGroups(context: LambdaContext): Promise<ResourceOption[]> {
  const options: ResourceOption[] = [];
  for await (const page of paginateDescribeLogGroups({ client: context.logs() }, {})) {
    for (const { logGroupName: name = '', logGroupArn: arn = name } of page.logGroups ?? []) {
      options.push({ arn, name });
    }
  }
  return options;
}

/** The stream of every table that has one, under the name of the table. */
async function listTableStreams(context: LambdaContext): Promise<ResourceOption[]> {
  const client = context.dynamoDb();
  const tableNames: string[] = [];
  for await (const page of paginateListTables({ client }, {})) {
    tableNames.push(...(page.TableNames ?? []));
  }
  const streams = await Promise.all(
    tableNames.map(async (name) => {
      const { Table: table } = await client.send(new DescribeTableCommand({ TableName: name }));
      // A table keeps the ARN of its last stream after the stream was turned off
      const arn = table?.StreamSpecification?.StreamEnabled ? table.LatestStreamArn : undefined;
      return arn ? [{ arn, name }] : [];
    }),
  );
  return streams.flat();
}

const LISTERS = {
  queues: listQueues,
  topics: listTopics,
  functions: listFunctionOptions,
  'event-buses': listEventBuses,
  buckets: listBuckets,
  rules: listRuleOptions,
  'iot-rules': listIotRuleOptions,
  listeners: listListenerOptions,
  'log-groups': listLogGroups,
  'table-streams': listTableStreams,
} as const;

export type ResourceOptionType = keyof typeof LISTERS;
export const RESOURCE_OPTION_TYPES = Object.keys(LISTERS) as [
  ResourceOptionType,
  ...ResourceOptionType[],
];

export function listResourceOptions(
  context: LambdaContext,
  type: ResourceOptionType,
): Promise<ResourceOption[]> {
  return LISTERS[type](context);
}
