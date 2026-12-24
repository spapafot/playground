import {
  type LaunchTemplateVersion,
  paginateDescribeInstances,
  paginateDescribeLaunchTemplateVersions,
  paginateDescribeNetworkInterfaces,
  paginateDescribeSecurityGroups,
} from '@aws-sdk/client-ec2';
import { paginateDescribeLoadBalancers as paginateClassicLoadBalancers } from '@aws-sdk/client-elastic-load-balancing';
import { paginateDescribeLoadBalancers } from '@aws-sdk/client-elastic-load-balancing-v2';
import type { Ec2Context } from '../ec2-context.js';
import { nameFromTags } from '../ec2-mappers.js';
import {
  createRelatedServiceResources,
  type RelatedServiceResourceType,
} from './related-service-resources.js';

export type RelatedResourceType =
  | 'instance'
  | 'network-interface'
  | 'load-balancer'
  | 'classic-load-balancer'
  | 'launch-template'
  | 'security-group'
  | RelatedServiceResourceType;

/** Something that uses a security group, or another group whose rules reference it. */
export interface RelatedResource {
  type: RelatedResourceType;
  /** The ID, or the name for resources whose page is addressed by name. */
  id: string;
  name: string | null;
}

/** A launch uses the default version unless it names another one, often the latest. */
const LAUNCHED_VERSIONS = ['$Default', '$Latest'];

function usesGroup({ LaunchTemplateData: data }: LaunchTemplateVersion, groupId: string): boolean {
  return (
    (data?.SecurityGroupIds ?? []).includes(groupId) ||
    (data?.NetworkInterfaces ?? []).some((item) => (item.Groups ?? []).includes(groupId))
  );
}

export function createRelatedResourcesService(clients: Ec2Context) {
  const { listServiceResources } = createRelatedServiceResources(clients);
  const groupFilter = (name: string, groupId: string) => [{ Name: name, Values: [groupId] }];

  async function listInstances(groupId: string): Promise<RelatedResource[]> {
    const resources: RelatedResource[] = [];
    const pages = paginateDescribeInstances(
      { client: clients.ec2() },
      { Filters: groupFilter('instance.group-id', groupId) },
    );
    for await (const page of pages) {
      for (const instance of page.Reservations?.flatMap((item) => item.Instances ?? []) ?? []) {
        const { InstanceId: id = '', Tags } = instance;
        resources.push({ type: 'instance', id, name: nameFromTags(Tags) });
      }
    }
    return resources;
  }

  async function listNetworkInterfaces(groupId: string): Promise<RelatedResource[]> {
    const resources: RelatedResource[] = [];
    const pages = paginateDescribeNetworkInterfaces(
      { client: clients.ec2() },
      { Filters: groupFilter('group-id', groupId) },
    );
    for await (const page of pages) {
      for (const { NetworkInterfaceId: id = '', TagSet } of page.NetworkInterfaces ?? []) {
        resources.push({ type: 'network-interface', id, name: nameFromTags(TagSet) });
      }
    }
    return resources;
  }

  async function listLoadBalancers(groupId: string): Promise<RelatedResource[]> {
    const resources: RelatedResource[] = [];
    for await (const page of paginateDescribeLoadBalancers({ client: clients.elbv2() }, {})) {
      for (const { LoadBalancerName: name = '', SecurityGroups } of page.LoadBalancers ?? []) {
        if (SecurityGroups?.includes(groupId)) {
          resources.push({ type: 'load-balancer', id: name, name });
        }
      }
    }
    return resources;
  }

  async function listClassicLoadBalancers(groupId: string): Promise<RelatedResource[]> {
    const resources: RelatedResource[] = [];
    for await (const page of paginateClassicLoadBalancers({ client: clients.elb() }, {})) {
      for (const balancer of page.LoadBalancerDescriptions ?? []) {
        const { LoadBalancerName: name = '', SecurityGroups } = balancer;
        if (SecurityGroups?.includes(groupId)) {
          resources.push({ type: 'classic-load-balancer', id: name, name });
        }
      }
    }
    return resources;
  }

  async function listLaunchTemplates(groupId: string): Promise<RelatedResource[]> {
    const names = new Map<string, string | null>();
    const pages = paginateDescribeLaunchTemplateVersions(
      { client: clients.ec2() },
      { Versions: LAUNCHED_VERSIONS },
    );
    for await (const page of pages) {
      for (const version of page.LaunchTemplateVersions ?? []) {
        if (version.LaunchTemplateId && usesGroup(version, groupId)) {
          names.set(version.LaunchTemplateId, version.LaunchTemplateName ?? null);
        }
      }
    }
    return [...names].map(([id, name]) => ({ type: 'launch-template', id, name }));
  }

  async function listReferencingGroups(groupId: string): Promise<RelatedResource[]> {
    const names = new Map<string, string | null>();
    for (const filterName of ['ip-permission.group-id', 'egress.ip-permission.group-id']) {
      const pages = paginateDescribeSecurityGroups(
        { client: clients.ec2() },
        { Filters: groupFilter(filterName, groupId) },
      );
      for await (const page of pages) {
        for (const { GroupId, GroupName } of page.SecurityGroups ?? []) {
          // A rule of the group that references the group itself does not tie it to anything else
          if (GroupId && GroupId !== groupId) names.set(GroupId, GroupName ?? null);
        }
      }
    }
    return [...names].map(([id, name]) => ({ type: 'security-group', id, name }));
  }

  /** What uses or references the group, by resource type. */
  async function listRelatedResources(groupId: string): Promise<RelatedResource[]> {
    const lists = await Promise.all([
      listInstances(groupId),
      listNetworkInterfaces(groupId),
      listLoadBalancers(groupId),
      listClassicLoadBalancers(groupId),
      listLaunchTemplates(groupId),
      listReferencingGroups(groupId),
      listServiceResources(groupId),
    ]);
    return lists.flat();
  }

  return { listRelatedResources };
}
