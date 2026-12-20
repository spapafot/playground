import {
  CreateVpcLinkCommand as CreateRestVpcLinkCommand,
  DeleteVpcLinkCommand as DeleteRestVpcLinkCommand,
  paginateGetVpcLinks,
  type PatchOperation,
  UpdateVpcLinkCommand as UpdateRestVpcLinkCommand,
  type VpcLink as RestVpcLinkShape,
} from '@aws-sdk/client-api-gateway';
import {
  CreateVpcLinkCommand as CreateHttpVpcLinkCommand,
  DeleteVpcLinkCommand as DeleteHttpVpcLinkCommand,
  GetVpcLinksCommand as GetHttpVpcLinksCommand,
  UpdateVpcLinkCommand as UpdateHttpVpcLinkCommand,
  type VpcLink as HttpVpcLinkShape,
} from '@aws-sdk/client-apigatewayv2';
import { DescribeSecurityGroupsCommand, DescribeSubnetsCommand } from '@aws-sdk/client-ec2';
import { paginateDescribeLoadBalancers } from '@aws-sdk/client-elastic-load-balancing-v2';
import type { ApigatewayContext } from '../apigateway-context.js';

/** A VPC link of REST APIs, which targets network load balancers. */
export interface RestVpcLink {
  id: string;
  name: string;
  description: string | null;
  targetArns: string[];
  status: string | null;
  statusMessage: string | null;
}

/** A VPC link of HTTP APIs, which reaches into subnets with security groups. */
export interface HttpVpcLink {
  id: string;
  name: string;
  subnetIds: string[];
  securityGroupIds: string[];
  status: string | null;
  statusMessage: string | null;
  createdDate: string | null;
}

export interface VpcLinkNetwork {
  loadBalancers: { arn: string; name: string; type: string; scheme: string | null }[];
  subnets: { id: string; vpcId: string; availabilityZone: string | null; name: string | null }[];
  securityGroups: { id: string; vpcId: string | null; name: string }[];
}

export function toRestVpcLink(link: RestVpcLinkShape): RestVpcLink {
  return {
    id: link.id ?? '',
    name: link.name ?? '',
    description: link.description || null,
    targetArns: link.targetArns ?? [],
    status: link.status ?? null,
    statusMessage: link.statusMessage || null,
  };
}

// Create and update answer the same fields as the list, all optional
export function toHttpVpcLink(link: Partial<HttpVpcLinkShape>): HttpVpcLink {
  return {
    id: link.VpcLinkId ?? '',
    name: link.Name ?? '',
    subnetIds: link.SubnetIds ?? [],
    securityGroupIds: link.SecurityGroupIds ?? [],
    status: link.VpcLinkStatus ?? null,
    statusMessage: link.VpcLinkStatusMessage || null,
    createdDate: link.CreatedDate?.toISOString() ?? null,
  };
}

function nameTag(tags: { Key?: string; Value?: string }[] | undefined): string | null {
  return tags?.find((tag) => tag.Key === 'Name')?.Value ?? null;
}

function byName<Link extends { name: string }>(first: Link, second: Link): number {
  return first.name.localeCompare(second.name);
}

export function createVpcLinksService(context: ApigatewayContext) {
  async function listRestVpcLinks(): Promise<RestVpcLink[]> {
    const links: RestVpcLink[] = [];
    for await (const page of paginateGetVpcLinks({ client: context.rest() }, {})) {
      links.push(...(page.items ?? []).map(toRestVpcLink));
    }
    return links.sort(byName);
  }

  async function createRestVpcLink(input: {
    name: string;
    description: string;
    targetArns: string[];
    tags: Record<string, string>;
  }): Promise<RestVpcLink> {
    const created = await context.rest().send(
      new CreateRestVpcLinkCommand({
        name: input.name,
        description: input.description || undefined,
        targetArns: input.targetArns,
        tags: Object.keys(input.tags).length > 0 ? input.tags : undefined,
      }),
    );
    return toRestVpcLink(created);
  }

  async function updateRestVpcLink(
    vpcLinkId: string,
    input: { name: string; description: string },
  ): Promise<RestVpcLink> {
    const patchOperations: PatchOperation[] = [
      { op: 'replace', path: '/name', value: input.name },
      { op: 'replace', path: '/description', value: input.description },
    ];
    return toRestVpcLink(
      await context.rest().send(new UpdateRestVpcLinkCommand({ vpcLinkId, patchOperations })),
    );
  }

  async function deleteRestVpcLink(vpcLinkId: string): Promise<void> {
    await context.rest().send(new DeleteRestVpcLinkCommand({ vpcLinkId }));
  }

  /** GetVpcLinks has no paginator in the SDK, so the pages are followed by hand. */
  async function listHttpVpcLinks(): Promise<HttpVpcLink[]> {
    const links: HttpVpcLink[] = [];
    let nextToken: string | undefined;
    do {
      const page = await context.http().send(new GetHttpVpcLinksCommand({ NextToken: nextToken }));
      links.push(...(page.Items ?? []).map(toHttpVpcLink));
      nextToken = page.NextToken;
    } while (nextToken);
    return links.sort(byName);
  }

  async function createHttpVpcLink(input: {
    name: string;
    subnetIds: string[];
    securityGroupIds: string[];
    tags: Record<string, string>;
  }): Promise<HttpVpcLink> {
    const created = await context.http().send(
      new CreateHttpVpcLinkCommand({
        Name: input.name,
        SubnetIds: input.subnetIds,
        SecurityGroupIds: input.securityGroupIds,
        Tags: Object.keys(input.tags).length > 0 ? input.tags : undefined,
      }),
    );
    return toHttpVpcLink(created);
  }

  async function updateHttpVpcLink(vpcLinkId: string, name: string): Promise<HttpVpcLink> {
    return toHttpVpcLink(
      await context.http().send(new UpdateHttpVpcLinkCommand({ VpcLinkId: vpcLinkId, Name: name })),
    );
  }

  async function deleteHttpVpcLink(vpcLinkId: string): Promise<void> {
    await context.http().send(new DeleteHttpVpcLinkCommand({ VpcLinkId: vpcLinkId }));
  }

  /** What the create forms choose from: network load balancers, subnets and security groups. */
  async function getNetwork(): Promise<VpcLinkNetwork> {
    const loadBalancers: VpcLinkNetwork['loadBalancers'] = [];
    for await (const page of paginateDescribeLoadBalancers({ client: context.elb() }, {})) {
      for (const balancer of page.LoadBalancers ?? []) {
        loadBalancers.push({
          arn: balancer.LoadBalancerArn ?? '',
          name: balancer.LoadBalancerName ?? '',
          type: balancer.Type ?? '',
          scheme: balancer.Scheme ?? null,
        });
      }
    }
    const [subnets, securityGroups] = await Promise.all([
      context.ec2().send(new DescribeSubnetsCommand({})),
      context.ec2().send(new DescribeSecurityGroupsCommand({})),
    ]);
    return {
      loadBalancers,
      subnets: (subnets.Subnets ?? []).map((subnet) => ({
        id: subnet.SubnetId ?? '',
        vpcId: subnet.VpcId ?? '',
        availabilityZone: subnet.AvailabilityZone ?? null,
        name: nameTag(subnet.Tags),
      })),
      securityGroups: (securityGroups.SecurityGroups ?? []).map((group) => ({
        id: group.GroupId ?? '',
        vpcId: group.VpcId ?? null,
        name: group.GroupName ?? '',
      })),
    };
  }

  return {
    listRestVpcLinks,
    createRestVpcLink,
    updateRestVpcLink,
    deleteRestVpcLink,
    listHttpVpcLinks,
    createHttpVpcLink,
    updateHttpVpcLink,
    deleteHttpVpcLink,
    getNetwork,
  };
}

export type VpcLinksService = ReturnType<typeof createVpcLinksService>;
