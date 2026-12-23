import {
  ListTagsForResourceCommand,
  TagResourceCommand,
  UntagResourceCommand,
  type CapacityProviderStrategyItem as SdkStrategyItem,
  type NetworkConfiguration,
  type Tag,
} from '@aws-sdk/client-ecs';
import { z } from 'zod';
import type { EcsContext } from './ecs-context.js';

/** Helpers shared by the clusters, services and tasks areas. */

const MAX_TAG_COUNT = 50;
const MAX_TAG_KEY_LENGTH = 128;
const MAX_TAG_VALUE_LENGTH = 256;
const MAX_STRATEGY_WEIGHT = 1000;
const MAX_STRATEGY_BASE = 100_000;
// Tags under aws: belong to ECS (aws:ecs:clusterName on service tasks); TagResource refuses them
const SYSTEM_TAG_PREFIX = 'aws:';

/** Cluster and service names: 1 to 255 letters, digits, hyphens and underscores. */
export const ECS_NAME_PATTERN = /^[a-zA-Z0-9_-]{1,255}$/;
export const ecsNameSchema = z
  .string()
  .regex(ECS_NAME_PATTERN, 'Use 1 to 255 letters, numbers, hyphens and underscores');

export const tagMapSchema = z
  .record(z.string().trim().min(1).max(MAX_TAG_KEY_LENGTH), z.string().max(MAX_TAG_VALUE_LENGTH))
  .refine((tags) => Object.keys(tags).length <= MAX_TAG_COUNT, {
    message: `Up to ${MAX_TAG_COUNT} tags`,
  });

export const tagsBodySchema = z.object({ tags: tagMapSchema });

export const capacityProviderStrategySchema = z
  .array(
    z.object({
      capacityProvider: z.string().min(1),
      weight: z.number().int().min(0).max(MAX_STRATEGY_WEIGHT),
      base: z.number().int().min(0).max(MAX_STRATEGY_BASE).default(0),
    }),
  )
  .min(1);

const MAX_PLATFORM_VERSION_LENGTH = 32;
const MAX_ROLE_ARN_LENGTH = 2048;
const MAX_COMMAND_LENGTH = 8192;
const MAX_ENVIRONMENT_NAME_LENGTH = 255;
const MAX_ENVIRONMENT_VALUE_LENGTH = 8192;

/** Either a launch type or a capacity provider strategy; neither uses the cluster default. */
export const computeSchema = z.object({
  launchType: z.literal('FARGATE').optional(),
  capacityProviderStrategy: capacityProviderStrategySchema.optional(),
  platformVersion: z.string().min(1).max(MAX_PLATFORM_VERSION_LENGTH).optional(),
});

export type ComputeInput = z.infer<typeof computeSchema>;

/** The awsvpc settings of a task or service, as the forms send them. */
export const networkInputSchema = z.object({
  subnets: z.array(z.string().min(1)).min(1),
  securityGroups: z.array(z.string().min(1)).default([]),
  assignPublicIp: z.boolean(),
});

export type NetworkInput = z.infer<typeof networkInputSchema>;

export const roleArnSchema = z
  .string()
  .max(MAX_ROLE_ARN_LENGTH)
  .startsWith('arn:', 'Role ARNs start with "arn:"');

/** What a run changes in a container of the task definition. */
export const containerOverrideSchema = z.object({
  name: z.string().min(1),
  command: z.array(z.string().max(MAX_COMMAND_LENGTH)).optional(),
  environment: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(MAX_ENVIRONMENT_NAME_LENGTH),
        value: z.string().max(MAX_ENVIRONMENT_VALUE_LENGTH),
      }),
    )
    .optional(),
});

export type ContainerOverrideInput = z.infer<typeof containerOverrideSchema>;
export type TagMap = Record<string, string>;

export interface CapacityProviderStrategyItem {
  capacityProvider: string;
  weight: number;
  base: number;
}

export interface NetworkSettings {
  subnets: string[];
  securityGroups: string[];
  assignPublicIp: boolean;
}

/** An error the global handler maps to 404, for a describe call that answers no item. */
export function notFound(name: string, message: string): Error {
  return Object.assign(new Error(message), { name, $metadata: { httpStatusCode: 404 } });
}

/** An error the global handler maps to 409. */
export function conflict(name: string, message: string): Error {
  return Object.assign(new Error(message), { name, $metadata: { httpStatusCode: 409 } });
}

/** An error the global handler maps to 400, for a value ECS itself would refuse only later. */
export function invalidParameter(message: string): Error {
  return Object.assign(new Error(message), {
    name: 'InvalidParameterException',
    $metadata: { httpStatusCode: 400 },
  });
}

export function chunk<Item>(items: readonly Item[], size: number): Item[][] {
  const chunks: Item[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}

export function toIso(date: Date | undefined): string | null {
  return date ? date.toISOString() : null;
}

/** The last segment of an ARN: a cluster or service name, a task ID. */
export function arnName(arn: string | undefined): string {
  return arn?.split('/').at(-1) ?? '';
}

/** "family:revision" from a task definition ARN. */
export function taskDefinitionName(arn: string | undefined): string | null {
  return arn ? arnName(arn) : null;
}

export function fromSdkTags(tags: readonly Tag[] | undefined): TagMap {
  return Object.fromEntries((tags ?? []).map((tag) => [tag.key ?? '', tag.value ?? '']));
}

export function toSdkTags(tags: TagMap): Tag[] {
  return Object.entries(tags).map(([key, value]) => ({ key, value }));
}

/** Tags for a create call; ECS refuses an empty list in some calls, so none becomes undefined. */
export function toOptionalSdkTags(tags: TagMap): Tag[] | undefined {
  const sdkTags = toSdkTags(tags);
  return sdkTags.length > 0 ? sdkTags : undefined;
}

export function fromSdkStrategy(
  strategy: readonly SdkStrategyItem[] | undefined,
): CapacityProviderStrategyItem[] {
  return (strategy ?? []).map((item) => ({
    capacityProvider: item.capacityProvider ?? '',
    weight: item.weight ?? 0,
    base: item.base ?? 0,
  }));
}

/** The compute fields of CreateService and RunTask: a strategy wins over the launch type. */
export function toSdkCompute(input: ComputeInput): {
  launchType?: 'FARGATE';
  capacityProviderStrategy?: CapacityProviderStrategyItem[];
  platformVersion?: string;
} {
  const strategy = input.capacityProviderStrategy;
  return strategy && strategy.length > 0
    ? { capacityProviderStrategy: strategy, platformVersion: input.platformVersion }
    : { launchType: input.launchType, platformVersion: input.platformVersion };
}

export function toSdkNetwork(network: NetworkInput): NetworkConfiguration {
  return {
    awsvpcConfiguration: {
      subnets: network.subnets,
      securityGroups: network.securityGroups.length > 0 ? network.securityGroups : undefined,
      assignPublicIp: network.assignPublicIp ? 'ENABLED' : 'DISABLED',
    },
  };
}

export function fromSdkNetwork(network: NetworkConfiguration | undefined): NetworkSettings | null {
  const awsvpc = network?.awsvpcConfiguration;
  if (!awsvpc) return null;
  return {
    subnets: awsvpc.subnets ?? [],
    securityGroups: awsvpc.securityGroups ?? [],
    assignPublicIp: awsvpc.assignPublicIp === 'ENABLED',
  };
}

function isUserTag(key: string): boolean {
  return !key.startsWith(SYSTEM_TAG_PREFIX);
}

/**
 * Replaces the user tags of a cluster, service or task with the given set. Tags under "aws:"
 * stay as they are: ECS adds them and refuses changes to them.
 */
export async function replaceTags(
  context: EcsContext,
  resourceArn: string,
  tags: TagMap,
): Promise<void> {
  const current = await context.ecs().send(new ListTagsForResourceCommand({ resourceArn }));
  const removedKeys = Object.keys(fromSdkTags(current.tags)).filter(
    (key) => isUserTag(key) && !(key in tags),
  );
  if (removedKeys.length > 0) {
    await context.ecs().send(new UntagResourceCommand({ resourceArn, tagKeys: removedKeys }));
  }
  const userTags = Object.fromEntries(Object.entries(tags).filter(([key]) => isUserTag(key)));
  if (Object.keys(userTags).length > 0) {
    await context.ecs().send(new TagResourceCommand({ resourceArn, tags: toSdkTags(userTags) }));
  }
}
