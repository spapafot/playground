import { ListEventBusesCommand } from '@aws-sdk/client-eventbridge';
import { ListBucketsCommand } from '@aws-sdk/client-s3';
import { paginateListTopics } from '@aws-sdk/client-sns';
import { paginateListQueues } from '@aws-sdk/client-sqs';
import { listFunctions } from '../functions/functions-service.js';
import type { LambdaContext } from '../lambda-context.js';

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

const LISTERS = {
  queues: listQueues,
  topics: listTopics,
  functions: listFunctionOptions,
  'event-buses': listEventBuses,
  buckets: listBuckets,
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
