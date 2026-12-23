import {
  CreateTrafficMirrorTargetCommand,
  DeleteTrafficMirrorTargetCommand,
  DescribeTrafficMirrorTargetsCommand,
  type EC2Client,
  type Filter,
  paginateDescribeTrafficMirrorTargets,
  type TrafficMirrorTarget,
  TrafficMirrorTargetType,
} from '@aws-sdk/client-ec2';
import type { ElasticLoadBalancingV2Client } from '@aws-sdk/client-elastic-load-balancing-v2';
import { type Ec2Tag, nameFromTags, toTags } from '../../ec2/ec2-mappers.js';
import { listServiceLoadBalancers } from '../endpoint-services/load-balancers-service.js';
import { notFoundError, VpcRequestError } from '../vpc-errors.js';
import { collect } from '../vpc-pages.js';
import { nameTagSpecifications } from '../vpc-tags.js';

export interface TrafficMirrorTargetSummary {
  trafficMirrorTargetId: string;
  name: string | null;
  description: string | null;
  /** "network-interface", "network-load-balancer" or "gateway-load-balancer-endpoint". */
  targetType: string | null;
  /** The ID of the interface or endpoint, or the ARN of the load balancer. */
  resourceId: string | null;
  ownerId: string | null;
  tags: Ec2Tag[];
}

export interface CreateTrafficMirrorTargetInput {
  name?: string;
  description?: string;
  targetType: TrafficMirrorTargetType;
  resourceId: string;
  tags: Ec2Tag[];
}

function toTargetSummary(target: TrafficMirrorTarget): TrafficMirrorTargetSummary {
  return {
    trafficMirrorTargetId: target.TrafficMirrorTargetId ?? '',
    name: nameFromTags(target.Tags),
    description: target.Description || null,
    targetType: target.Type ?? null,
    resourceId:
      target.NetworkInterfaceId ??
      target.NetworkLoadBalancerArn ??
      target.GatewayLoadBalancerEndpointId ??
      null,
    ownerId: target.OwnerId ?? null,
    tags: toTags(target.Tags),
  };
}

export async function listTrafficMirrorTargets(
  client: EC2Client,
  filters?: Filter[],
): Promise<TrafficMirrorTargetSummary[]> {
  const targets = await collect(
    paginateDescribeTrafficMirrorTargets({ client }, { Filters: filters }),
    (page) => page.TrafficMirrorTargets,
  );
  return targets.map(toTargetSummary);
}

export async function getTrafficMirrorTarget(
  client: EC2Client,
  targetId: string,
): Promise<TrafficMirrorTargetSummary> {
  const output = await client.send(
    new DescribeTrafficMirrorTargetsCommand({ TrafficMirrorTargetIds: [targetId] }),
  );
  const target = output.TrafficMirrorTargets?.[0];
  if (!target) {
    throw notFoundError('InvalidTrafficMirrorTargetId.NotFound', 'traffic mirror target', targetId);
  }
  return toTargetSummary(target);
}

/** The emulator stores the ARN of a load balancer that does not exist. */
async function assertNetworkLoadBalancerExists(
  client: ElasticLoadBalancingV2Client,
  loadBalancerArn: string,
): Promise<void> {
  const loadBalancers = await listServiceLoadBalancers(client, []);
  const isKnown = loadBalancers.some(
    (candidate) => candidate.type === 'network' && candidate.loadBalancerArn === loadBalancerArn,
  );
  if (!isKnown) {
    throw notFoundError('LoadBalancerNotFound', 'Network Load Balancer', loadBalancerArn);
  }
}

function toTargetResource({ targetType, resourceId }: CreateTrafficMirrorTargetInput) {
  switch (targetType) {
    case TrafficMirrorTargetType.network_interface:
      return { NetworkInterfaceId: resourceId };
    case TrafficMirrorTargetType.network_load_balancer:
      return { NetworkLoadBalancerArn: resourceId };
    case TrafficMirrorTargetType.gateway_load_balancer_endpoint:
      return { GatewayLoadBalancerEndpointId: resourceId };
  }
}

export async function createTrafficMirrorTarget(
  clients: { ec2: EC2Client; elbv2: ElasticLoadBalancingV2Client },
  input: CreateTrafficMirrorTargetInput,
): Promise<TrafficMirrorTargetSummary> {
  if (input.targetType === TrafficMirrorTargetType.network_load_balancer) {
    await assertNetworkLoadBalancerExists(clients.elbv2, input.resourceId);
  }
  const output = await clients.ec2.send(
    new CreateTrafficMirrorTargetCommand({
      ...toTargetResource(input),
      Description: input.description || undefined,
      TagSpecifications: nameTagSpecifications('traffic-mirror-target', input.name, input.tags),
    }),
  );
  return toTargetSummary(output.TrafficMirrorTarget ?? {});
}

export async function deleteTrafficMirrorTarget(
  client: EC2Client,
  targetId: string,
): Promise<void> {
  await client.send(new DeleteTrafficMirrorTargetCommand({ TrafficMirrorTargetId: targetId }));
}

/** On AWS a mirror target cannot be a mirror source; the emulator accepts it. */
export async function assertNoMirrorTarget(
  client: EC2Client,
  networkInterfaceId: string,
): Promise<void> {
  const [target] = await listTrafficMirrorTargets(client, [
    { Name: 'network-interface-id', Values: [networkInterfaceId] },
  ]);
  if (target) {
    throw new VpcRequestError(
      'NetworkInterfaceIsMirrorTarget',
      `The network interface '${networkInterfaceId}' is the traffic mirror target '${target.trafficMirrorTargetId}', so it cannot be a mirror source.`,
    );
  }
}
