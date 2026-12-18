import {
  type DBCluster,
  type DBInstance,
  DescribeDBSubnetGroupsCommand,
  ModifyDBClusterCommand,
  ModifyDBInstanceCommand,
  paginateDescribeDBClusters,
  paginateDescribeDBInstances,
} from '@aws-sdk/client-rds';
import { apiError } from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';

export type DatabaseKind = 'instance' | 'cluster';

/** A database a function can connect to: an instance on its own, or a whole cluster. */
export interface Database {
  kind: DatabaseKind;
  identifier: string;
  engine: string;
  status: string;
  endpoint: string | null;
  port: number | null;
  securityGroupIds: string[];
}

type SecurityGroupMembership = { VpcSecurityGroupId?: string };

function toSecurityGroupIds(groups: SecurityGroupMembership[] | undefined): string[] {
  return (groups ?? []).map(({ VpcSecurityGroupId: id = '' }) => id);
}

function instanceToDatabase(instance: DBInstance): Database {
  return {
    kind: 'instance',
    identifier: instance.DBInstanceIdentifier ?? '',
    engine: instance.Engine ?? '',
    status: instance.DBInstanceStatus ?? '',
    endpoint: instance.Endpoint?.Address ?? null,
    port: instance.Endpoint?.Port ?? null,
    securityGroupIds: toSecurityGroupIds(instance.VpcSecurityGroups),
  };
}

function clusterToDatabase(cluster: DBCluster): Database {
  return {
    kind: 'cluster',
    identifier: cluster.DBClusterIdentifier ?? '',
    engine: cluster.Engine ?? '',
    status: cluster.Status ?? '',
    endpoint: cluster.Endpoint ?? null,
    port: cluster.Port ?? null,
    securityGroupIds: toSecurityGroupIds(cluster.VpcSecurityGroups),
  };
}

interface DatabaseWithSubnetGroup {
  database: Database;
  subnetGroupName: string | undefined;
}

async function listWithSubnetGroups(context: LambdaContext): Promise<DatabaseWithSubnetGroup[]> {
  const paginator = { client: context.rds() };
  const databases: DatabaseWithSubnetGroup[] = [];
  for await (const page of paginateDescribeDBInstances(paginator, {})) {
    for (const instance of page.DBInstances ?? []) {
      // Its cluster is listed instead: the members share the cluster's security groups
      if (instance.DBClusterIdentifier) continue;
      databases.push({
        database: instanceToDatabase(instance),
        subnetGroupName: instance.DBSubnetGroup?.DBSubnetGroupName,
      });
    }
  }
  for await (const page of paginateDescribeDBClusters(paginator, {})) {
    for (const cluster of page.DBClusters ?? []) {
      databases.push({
        database: clusterToDatabase(cluster),
        subnetGroupName: cluster.DBSubnetGroup,
      });
    }
  }
  return databases;
}

export async function listDatabases(context: LambdaContext): Promise<Database[]> {
  return (await listWithSubnetGroups(context)).map(({ database }) => database);
}

export interface DatabaseNetwork {
  database: Database;
  vpcId: string;
  subnetIds: string[];
}

/** The database with the network a function has to join to reach it. */
export async function getDatabaseNetwork(
  context: LambdaContext,
  kind: DatabaseKind,
  identifier: string,
): Promise<DatabaseNetwork> {
  const match = (await listWithSubnetGroups(context)).find(
    ({ database }) => database.kind === kind && database.identifier === identifier,
  );
  if (!match) {
    throw apiError('DBInstanceNotFound', 404, `The database ${identifier} was not found.`);
  }
  const { DBSubnetGroups: groups = [] } = await context
    .rds()
    .send(new DescribeDBSubnetGroupsCommand({ DBSubnetGroupName: match.subnetGroupName }));
  return {
    database: match.database,
    vpcId: groups[0]?.VpcId ?? '',
    subnetIds: (groups[0]?.Subnets ?? []).map(({ SubnetIdentifier: id = '' }) => id),
  };
}

export async function setDatabaseSecurityGroups(
  context: LambdaContext,
  { kind, identifier }: Database,
  securityGroupIds: string[],
): Promise<void> {
  if (kind === 'cluster') {
    await context.rds().send(
      new ModifyDBClusterCommand({
        DBClusterIdentifier: identifier,
        VpcSecurityGroupIds: securityGroupIds,
        ApplyImmediately: true,
      }),
    );
    return;
  }
  await context.rds().send(
    new ModifyDBInstanceCommand({
      DBInstanceIdentifier: identifier,
      VpcSecurityGroupIds: securityGroupIds,
      ApplyImmediately: true,
    }),
  );
}
