import {
  DescribeServicesCommand,
  paginateListClusters,
  paginateListServices,
} from '@aws-sdk/client-ecs';
import { paginateListFunctions } from '@aws-sdk/client-lambda';
import {
  paginateDescribeDBClusters,
  paginateDescribeDBInstances,
  paginateDescribeDBProxies,
} from '@aws-sdk/client-rds';
import type { Ec2Context } from '../ec2-context.js';

/** The resources of other services that name their security groups themselves. */
export type RelatedServiceResourceType =
  'db-instance' | 'db-cluster' | 'db-proxy' | 'function' | 'ecs-service';

export interface RelatedServiceResource {
  type: RelatedServiceResourceType;
  /** The name its page is addressed by; "<cluster>/<service>" for an ECS service. */
  id: string;
  name: string;
}

const DESCRIBE_SERVICES_LIMIT = 10;

const lastSegment = (arn: string): string => arn.split('/').pop() ?? arn;

export function createRelatedServiceResources(clients: Ec2Context) {
  async function listDatabases(groupId: string): Promise<RelatedServiceResource[]> {
    const resources: RelatedServiceResource[] = [];
    const usesGroup = (groups: { VpcSecurityGroupId?: string }[] | undefined) =>
      groups?.some((group) => group.VpcSecurityGroupId === groupId) ?? false;
    const client = clients.rds();
    for await (const page of paginateDescribeDBInstances({ client }, {})) {
      for (const { DBInstanceIdentifier: id = '', VpcSecurityGroups } of page.DBInstances ?? []) {
        if (usesGroup(VpcSecurityGroups)) resources.push({ type: 'db-instance', id, name: id });
      }
    }
    for await (const page of paginateDescribeDBClusters({ client }, {})) {
      for (const { DBClusterIdentifier: id = '', VpcSecurityGroups } of page.DBClusters ?? []) {
        if (usesGroup(VpcSecurityGroups)) resources.push({ type: 'db-cluster', id, name: id });
      }
    }
    for await (const page of paginateDescribeDBProxies({ client }, {})) {
      for (const { DBProxyName: id = '', VpcSecurityGroupIds } of page.DBProxies ?? []) {
        if (VpcSecurityGroupIds?.includes(groupId)) {
          resources.push({ type: 'db-proxy', id, name: id });
        }
      }
    }
    return resources;
  }

  async function listFunctions(groupId: string): Promise<RelatedServiceResource[]> {
    const resources: RelatedServiceResource[] = [];
    for await (const page of paginateListFunctions({ client: clients.lambda() }, {})) {
      for (const { FunctionName: id = '', VpcConfig } of page.Functions ?? []) {
        if (VpcConfig?.SecurityGroupIds?.includes(groupId)) {
          resources.push({ type: 'function', id, name: id });
        }
      }
    }
    return resources;
  }

  async function listClusterServices(
    groupId: string,
    cluster: string,
  ): Promise<RelatedServiceResource[]> {
    const client = clients.ecs();
    const resources: RelatedServiceResource[] = [];
    const pages = paginateListServices({ client, pageSize: DESCRIBE_SERVICES_LIMIT }, { cluster });
    for await (const { serviceArns: services = [] } of pages) {
      if (services.length === 0) continue;
      const described = await client.send(new DescribeServicesCommand({ cluster, services }));
      for (const { serviceName: name = '', networkConfiguration } of described.services ?? []) {
        if (networkConfiguration?.awsvpcConfiguration?.securityGroups?.includes(groupId)) {
          resources.push({ type: 'ecs-service', id: `${cluster}/${name}`, name });
        }
      }
    }
    return resources;
  }

  async function listEcsServices(groupId: string): Promise<RelatedServiceResource[]> {
    const clusters: string[] = [];
    for await (const page of paginateListClusters({ client: clients.ecs() }, {})) {
      clusters.push(...(page.clusterArns ?? []).map(lastSegment));
    }
    const lists = await Promise.all(
      clusters.map((cluster) => listClusterServices(groupId, cluster)),
    );
    return lists.flat();
  }

  /** The databases, functions and container services of the group. */
  async function listServiceResources(groupId: string): Promise<RelatedServiceResource[]> {
    const lists = await Promise.all([
      listDatabases(groupId),
      listFunctions(groupId),
      listEcsServices(groupId),
    ]);
    return lists.flat();
  }

  return { listServiceResources };
}
