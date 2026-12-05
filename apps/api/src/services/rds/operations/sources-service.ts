import {
  paginateDescribeDBClusters,
  paginateDescribeDBClusterSnapshots,
  paginateDescribeDBInstances,
  paginateDescribeDBParameterGroups,
  paginateDescribeDBProxies,
  paginateDescribeDBSnapshots,
  paginateDescribeIntegrations,
} from '@aws-sdk/client-rds';
import type { RdsContext } from '../rds-context.js';

// The emulator's maximum page size
export const OPERATIONS_MAX_RECORDS = 100;

/**
 * The event source types Playground offers, in the subscription form's order. Left out:
 * db-security-group (EC2-Classic), custom-engine-version, blue-green-deployment and
 * db-shard-group, which Playground has no pages for.
 */
export const SUBSCRIPTION_SOURCE_TYPES = [
  'db-instance',
  'db-cluster',
  'db-snapshot',
  'db-cluster-snapshot',
  'db-parameter-group',
  'db-proxy',
  'zero-etl',
] as const;
export type SubscriptionSourceType = (typeof SUBSCRIPTION_SOURCE_TYPES)[number];

export function isSubscriptionSourceType(
  value: string | undefined,
): value is SubscriptionSourceType {
  return SUBSCRIPTION_SOURCE_TYPES.includes(value as SubscriptionSourceType);
}

// The emulator refuses any other source id ("Identifiers must begin with a letter; must contain
// only ASCII letters, digits, and hyphens; and must not end with a hyphen or contain two
// consecutive hyphens."), which rules out default.postgres16 and automated snapshot names
export const SOURCE_IDENTIFIER_PATTERN = /^[A-Za-z](?:-?[A-Za-z0-9])*$/;

async function collectIds<Page>(
  pages: AsyncIterable<Page>,
  idsOf: (page: Page) => readonly (string | undefined)[] | undefined,
): Promise<string[]> {
  const ids: string[] = [];
  for await (const page of pages) {
    for (const id of idsOf(page) ?? []) {
      if (id) ids.push(id);
    }
  }
  return ids;
}

/** The identifiers of every resource of a source type, as events and subscriptions name them. */
export async function listResourceIds(
  context: RdsContext,
  sourceType: SubscriptionSourceType,
): Promise<string[]> {
  const client = { client: context.rds() };
  const input = { MaxRecords: OPERATIONS_MAX_RECORDS };
  switch (sourceType) {
    case 'db-instance':
      return collectIds(paginateDescribeDBInstances(client, input), (page) =>
        page.DBInstances?.map((instance) => instance.DBInstanceIdentifier),
      );
    case 'db-cluster':
      return collectIds(paginateDescribeDBClusters(client, input), (page) =>
        page.DBClusters?.map((cluster) => cluster.DBClusterIdentifier),
      );
    case 'db-snapshot':
      return collectIds(paginateDescribeDBSnapshots(client, input), (page) =>
        page.DBSnapshots?.map((snapshot) => snapshot.DBSnapshotIdentifier),
      );
    case 'db-cluster-snapshot':
      return collectIds(paginateDescribeDBClusterSnapshots(client, input), (page) =>
        page.DBClusterSnapshots?.map((snapshot) => snapshot.DBClusterSnapshotIdentifier),
      );
    case 'db-parameter-group':
      return collectIds(paginateDescribeDBParameterGroups(client, input), (page) =>
        page.DBParameterGroups?.map((group) => group.DBParameterGroupName),
      );
    case 'db-proxy':
      return collectIds(paginateDescribeDBProxies(client, input), (page) =>
        page.DBProxies?.map((proxy) => proxy.DBProxyName),
      );
    case 'zero-etl':
      // A subscription names an integration by its name; the emulator refuses its ARN
      return collectIds(paginateDescribeIntegrations(client, input), (page) =>
        page.Integrations?.map((integration) => integration.IntegrationName),
      );
  }
}

/** The resources of a source type a subscription can name, sorted. */
export async function listSubscriptionSources(
  context: RdsContext,
  sourceType: SubscriptionSourceType,
): Promise<string[]> {
  const ids = await listResourceIds(context, sourceType);
  return ids
    .filter((id) => SOURCE_IDENTIFIER_PATTERN.test(id))
    .sort((left, right) => left.localeCompare(right, undefined, { numeric: true }));
}
