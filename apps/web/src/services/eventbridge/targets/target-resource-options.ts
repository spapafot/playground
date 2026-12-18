import { request } from '../../../api/client';
import type { TargetKind } from '../eventbridge-types';

export interface TargetResourceOption {
  arn: string;
  name: string;
}

interface ResourceSource {
  /** The Playground list that offers the resources. */
  path: string;
  /** The key of the list in the answer. */
  listKey: string;
  nameKey: string;
  arnKey: string;
}

/** What the field can list: the targets, and the table streams that a pipe reads from. */
export type ResourceKind = TargetKind | 'dynamodb';

/** The kinds whose resources Playground can list. Every other kind takes a typed ARN. */
const RESOURCE_SOURCES: Partial<Record<ResourceKind, ResourceSource>> = {
  sqs: { path: '/sqs/queues', listKey: 'queues', nameKey: 'name', arnKey: 'arn' },
  sns: { path: '/sns/topics', listKey: 'topics', nameKey: 'name', arnKey: 'arn' },
  lambda: {
    path: '/lambda/functions',
    listKey: 'functions',
    nameKey: 'functionName',
    arnKey: 'functionArn',
  },
  dynamodb: {
    path: '/eventbridge/table-streams',
    listKey: 'tableStreams',
    nameKey: 'tableName',
    arnKey: 'streamArn',
  },
  events: { path: '/eventbridge/buses', listKey: 'eventBuses', nameKey: 'name', arnKey: 'arn' },
  'api-destination': {
    path: '/eventbridge/api-destinations',
    listKey: 'apiDestinations',
    nameKey: 'name',
    arnKey: 'arn',
  },
  logs: { path: '/cloudwatch/log-groups', listKey: 'logGroups', nameKey: 'name', arnKey: 'arn' },
  ecs: {
    path: '/ecs/clusters',
    listKey: 'clusters',
    nameKey: 'clusterName',
    arnKey: 'clusterArn',
  },
};

/** CloudWatch Logs ends the ARN of a group with ":*", which a target ARN does not have. */
const ARN_WILDCARD = /:\*$/;

export function hasTargetResourceList(kind: ResourceKind): boolean {
  return RESOURCE_SOURCES[kind] !== undefined;
}

export function targetResourcesQueryKey(kind: ResourceKind): readonly string[] {
  return ['eventbridge', 'target-resources', kind];
}

/** Other services answer these lists, so an entry without a name or ARN is left out. */
export async function listTargetResources(kind: ResourceKind): Promise<TargetResourceOption[]> {
  const source = RESOURCE_SOURCES[kind];
  if (!source) return [];
  const body = await request<Record<string, Array<Record<string, unknown>> | undefined>>(
    source.path,
  );
  return (body[source.listKey] ?? []).flatMap((resource) => {
    const arn = resource[source.arnKey];
    const name = resource[source.nameKey];
    return typeof arn === 'string' && typeof name === 'string'
      ? [{ arn: arn.replace(ARN_WILDCARD, ''), name }]
      : [];
  });
}
