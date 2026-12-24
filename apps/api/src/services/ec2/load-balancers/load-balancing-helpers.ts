import {
  AddTagsCommand,
  DescribeTagsCommand,
  type ElasticLoadBalancingV2Client,
  RemoveTagsCommand,
  type Tag,
} from '@aws-sdk/client-elastic-load-balancing-v2';
import { toApiError } from '../../../emulator/errors.js';
import { type Ec2Tag, toTags } from '../ec2-mappers.js';

const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;

/**
 * An error shaped like an SDK service error, so toApiError maps it by name: a name ending in
 * NotFound becomes a 404. Used when a listener, rule or target is missing from a list.
 */
export class LoadBalancingRequestError extends Error {
  readonly $metadata = { httpStatusCode: HTTP_BAD_REQUEST };

  constructor(name: string, message: string) {
    super(message);
    this.name = name;
  }
}

/**
 * Runs a request and replaces one error of the emulator, whose text names resources by their
 * ARNs, with a message in plain words. The code stays, and with it the status of the answer.
 */
export async function withPlainError<Result>(
  errorName: string,
  toMessage: (emulatorMessage: string) => string,
  request: () => Promise<Result>,
): Promise<Result> {
  try {
    return await request();
  } catch (error) {
    if (!(error instanceof Error) || error.name !== errorName) throw error;
    throw new LoadBalancingRequestError(errorName, toMessage(error.message));
  }
}

/**
 * Answers 409 when a resource has the name already. The create operations return an existing load
 * balancer or target group when its settings match, so the caller could change it, or delete it
 * in a clean-up, as if it were new.
 */
export async function assertNameIsFree(
  resource: { label: string; errorName: string },
  name: string,
  find: (name: string) => Promise<unknown>,
): Promise<void> {
  try {
    await find(name);
  } catch (error) {
    if (toApiError(error).status === HTTP_NOT_FOUND) return;
    throw error;
  }
  throw new LoadBalancingRequestError(
    resource.errorName,
    `A ${resource.label} named '${name}' already exists. Enter another name.`,
  );
}

/** Application, Network and Gateway Load Balancers share their names; Classic ones have their own. */
export const LOAD_BALANCER_NAME = {
  label: 'load balancer',
  errorName: 'DuplicateLoadBalancerName',
} as const;

/**
 * Answers 409 when another listener has the port. The create operations answer a repeated call with
 * the listener that exists, so nothing would be created, and a clean-up could delete that listener.
 */
export function assertPortIsFree(
  port: number | undefined,
  usedPorts: ReadonlyArray<number | undefined>,
): void {
  if (port === undefined || !usedPorts.includes(port)) return;
  throw new LoadBalancingRequestError(
    'DuplicateListenerException',
    `The load balancer already has a listener on port ${port}. Enter another port.`,
  );
}

/** The last "/" segment of an ARN: the ID of a listener or rule. */
export function arnId(arn: string): string {
  return arn.slice(arn.lastIndexOf('/') + 1);
}

/** loadbalancer/app/<name>/<id> and targetgroup/<name>/<id> carry the name before the ID. */
export function nameFromArn(arn: string): string {
  const parts = arn.split(':').at(-1)?.split('/') ?? [];
  return parts.at(-2) ?? arn;
}

const LOAD_BALANCER_ARN_TYPES: Readonly<Record<string, string>> = {
  app: 'application',
  net: 'network',
  gwy: 'gateway',
};

/** "application", "network" or "gateway", read from loadbalancer/<app|net|gwy>/... */
export function loadBalancerTypeFromArn(arn: string): string | null {
  const resource = arn.split(':').at(-1) ?? '';
  const [, kind] = resource.split('/');
  return (kind && LOAD_BALANCER_ARN_TYPES[kind]) ?? null;
}

/** The tags of one ELBv2 resource: a load balancer, target group, listener or trust store. */
export async function getElbv2Tags(
  client: ElasticLoadBalancingV2Client,
  resourceArn: string,
): Promise<Ec2Tag[]> {
  const response = await client.send(new DescribeTagsCommand({ ResourceArns: [resourceArn] }));
  return toTags(response.TagDescriptions?.[0]?.Tags);
}

export function toElbv2Tags(tags: readonly Ec2Tag[]): Tag[] {
  return tags.map((tag) => ({ Key: tag.key, Value: tag.value }));
}

/** Replaces the tag set, sending only what changed: RemoveTags, then AddTags. */
export async function setElbv2Tags(
  client: ElasticLoadBalancingV2Client,
  resourceArn: string,
  desired: readonly Ec2Tag[],
): Promise<void> {
  const current = await getElbv2Tags(client, resourceArn);
  const desiredKeys = new Set(desired.map((tag) => tag.key));
  const removedKeys = current.map((tag) => tag.key).filter((key) => !desiredKeys.has(key));
  const changed = desired.filter(
    (tag) => !current.some((existing) => existing.key === tag.key && existing.value === tag.value),
  );
  if (removedKeys.length > 0) {
    await client.send(new RemoveTagsCommand({ ResourceArns: [resourceArn], TagKeys: removedKeys }));
  }
  if (changed.length > 0) {
    await client.send(
      new AddTagsCommand({ ResourceArns: [resourceArn], Tags: toElbv2Tags(changed) }),
    );
  }
}

/**
 * The current IDs with the changes of an edit. The dialogs do not send a choice of too few, so when
 * too few are left, the load balancer changed after the dialog had loaded it.
 */
export function changedIds(
  current: readonly string[],
  added: readonly string[],
  removed: readonly string[],
  label: string,
  minimum = 1,
): string[] {
  const kept = current.filter((id) => !removed.includes(id));
  const next = [...new Set([...kept, ...added])];
  if (next.length < minimum) {
    throw new LoadBalancingRequestError(
      'ValidationError',
      `The load balancer has changed since you opened this dialog, so your change would leave it with too few ${label}s. Close the dialog and open it again.`,
    );
  }
  return next;
}

export interface KeyValueAttribute {
  key: string;
  value: string;
}

export function toKeyValueAttributes(
  attributes: ReadonlyArray<{ Key?: string; Value?: string }> | undefined,
): KeyValueAttribute[] {
  return (attributes ?? []).map((attribute) => ({
    key: attribute.Key ?? '',
    value: attribute.Value ?? '',
  }));
}
