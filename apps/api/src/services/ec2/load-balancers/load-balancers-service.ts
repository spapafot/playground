import { type EC2Client, type Instance, paginateDescribeInstances } from '@aws-sdk/client-ec2';
import {
  CreateLoadBalancerCommand,
  DeleteLoadBalancerCommand,
  DescribeLoadBalancerAttributesCommand,
  DescribeLoadBalancersCommand,
  type ElasticLoadBalancingV2Client,
  type LoadBalancer,
  ModifyLoadBalancerAttributesCommand,
  SetSecurityGroupsCommand,
  paginateDescribeLoadBalancers,
} from '@aws-sdk/client-elastic-load-balancing-v2';
import type { Ec2Context } from '../ec2-context.js';
import { type Ec2Tag, nameFromTags, toIsoTime } from '../ec2-mappers.js';
import { createClassicLoadBalancersService } from './classic-load-balancers-service.js';
import { createListenersService, type ListenerInput } from './listeners-service.js';
import {
  getElbv2Tags,
  type KeyValueAttribute,
  LoadBalancingRequestError,
  setElbv2Tags,
  toElbv2Tags,
  toKeyValueAttributes,
} from './load-balancing-helpers.js';

export type LoadBalancerType = 'application' | 'network' | 'gateway' | 'classic';
export type Elbv2LoadBalancerType = Exclude<LoadBalancerType, 'classic'>;

/** Instances that can still be registered: not terminated or shutting down. */
const REGISTRABLE_INSTANCE_STATES = ['pending', 'running', 'stopping', 'stopped'];

export interface LoadBalancerZone {
  zoneName: string;
  subnetId: string | null;
}

/** One row of the Load balancers list, for Application, Network, Gateway and Classic alike. */
export interface LoadBalancerSummary {
  name: string;
  /** Classic Load Balancers have no ARN. */
  arn: string | null;
  type: LoadBalancerType;
  /** provisioning, active, active_impaired, failed; null for Classic. */
  state: string | null;
  stateReason: string | null;
  scheme: string | null;
  ipAddressType: string | null;
  vpcId: string | null;
  availabilityZones: LoadBalancerZone[];
  securityGroups: string[];
  dnsName: string | null;
  hostedZoneId: string | null;
  createdTime: string | null;
}

/** What the target and instance pickers show about an instance. */
export interface InstanceOption {
  instanceId: string;
  name: string | null;
  state: string | null;
  instanceType: string | null;
  availabilityZone: string | null;
  subnetId: string | null;
  vpcId: string | null;
  privateIpAddress: string | null;
  publicIpAddress: string | null;
  securityGroups: Array<{ groupId: string; groupName: string }>;
  launchTime: string | null;
}

export interface CreateLoadBalancerInput {
  name: string;
  type: Elbv2LoadBalancerType;
  scheme?: 'internet-facing' | 'internal';
  ipAddressType: 'ipv4';
  subnetIds: string[];
  securityGroupIds: string[];
  listeners: ListenerInput[];
  tags: Ec2Tag[];
}

export function toLoadBalancerSummary(loadBalancer: LoadBalancer): LoadBalancerSummary {
  return {
    name: loadBalancer.LoadBalancerName ?? '',
    arn: loadBalancer.LoadBalancerArn ?? null,
    type: (loadBalancer.Type ?? 'application') as Elbv2LoadBalancerType,
    state: loadBalancer.State?.Code ?? null,
    stateReason: loadBalancer.State?.Reason ?? null,
    scheme: loadBalancer.Scheme ?? null,
    ipAddressType: loadBalancer.IpAddressType ?? null,
    vpcId: loadBalancer.VpcId ?? null,
    availabilityZones: (loadBalancer.AvailabilityZones ?? []).map((zone) => ({
      zoneName: zone.ZoneName ?? '',
      subnetId: zone.SubnetId ?? null,
    })),
    securityGroups: loadBalancer.SecurityGroups ?? [],
    dnsName: loadBalancer.DNSName ?? null,
    hostedZoneId: loadBalancer.CanonicalHostedZoneId ?? null,
    createdTime: toIsoTime(loadBalancer.CreatedTime),
  };
}

export function toInstanceOption(instance: Instance): InstanceOption {
  return {
    instanceId: instance.InstanceId ?? '',
    name: nameFromTags(instance.Tags),
    state: instance.State?.Name ?? null,
    instanceType: instance.InstanceType ?? null,
    availabilityZone: instance.Placement?.AvailabilityZone ?? null,
    subnetId: instance.SubnetId ?? null,
    vpcId: instance.VpcId ?? null,
    privateIpAddress: instance.PrivateIpAddress ?? null,
    publicIpAddress: instance.PublicIpAddress ?? null,
    securityGroups: (instance.SecurityGroups ?? []).map((group) => ({
      groupId: group.GroupId ?? '',
      groupName: group.GroupName ?? '',
    })),
    launchTime: toIsoTime(instance.LaunchTime),
  };
}

function byName(left: { name: string }, right: { name: string }): number {
  return left.name.localeCompare(right.name);
}

/** Application, Network and Gateway Load Balancers, plus the merged list and instance lookup. */
export function createLoadBalancersService(clients: Ec2Context) {
  const getClient: () => ElasticLoadBalancingV2Client = clients.elbv2;
  const getEc2Client: () => EC2Client = clients.ec2;
  const classic = createClassicLoadBalancersService(clients);

  async function listLoadBalancers(): Promise<LoadBalancerSummary[]> {
    const loadBalancers: LoadBalancerSummary[] = [];
    for await (const page of paginateDescribeLoadBalancers({ client: getClient() }, {})) {
      loadBalancers.push(...(page.LoadBalancers ?? []).map(toLoadBalancerSummary));
    }
    loadBalancers.push(...(await classic.listLoadBalancers()));
    return loadBalancers.sort(byName);
  }

  async function findLoadBalancer(name: string): Promise<LoadBalancer> {
    const response = await getClient().send(new DescribeLoadBalancersCommand({ Names: [name] }));
    const loadBalancer = response.LoadBalancers?.[0];
    if (!loadBalancer?.LoadBalancerArn) {
      throw new LoadBalancingRequestError(
        'LoadBalancerNotFound',
        `Load balancer '${name}' not found`,
      );
    }
    return loadBalancer;
  }

  const listeners = createListenersService(clients, findLoadBalancer);

  async function loadBalancerArn(name: string): Promise<string> {
    return (await findLoadBalancer(name)).LoadBalancerArn ?? '';
  }

  async function getLoadBalancer(name: string): Promise<LoadBalancerSummary> {
    return toLoadBalancerSummary(await findLoadBalancer(name));
  }

  async function createLoadBalancer(input: CreateLoadBalancerInput): Promise<LoadBalancerSummary> {
    const response = await getClient().send(
      new CreateLoadBalancerCommand({
        Name: input.name,
        Type: input.type,
        Scheme: input.type === 'gateway' ? undefined : input.scheme,
        IpAddressType: input.ipAddressType,
        Subnets: input.subnetIds,
        SecurityGroups:
          input.type === 'gateway' || input.securityGroupIds.length === 0
            ? undefined
            : input.securityGroupIds,
        Tags: input.tags.length > 0 ? toElbv2Tags(input.tags) : undefined,
      }),
    );
    const loadBalancer = response.LoadBalancers?.[0];
    const arn = loadBalancer?.LoadBalancerArn ?? '';
    try {
      for (const listener of input.listeners) {
        await listeners.createListener(arn, input.type, listener);
      }
    } catch (error) {
      // The form can be sent again under the same name; the first error is the one to show
      await getClient()
        .send(new DeleteLoadBalancerCommand({ LoadBalancerArn: arn }))
        .catch(() => undefined);
      throw error;
    }
    return toLoadBalancerSummary(loadBalancer ?? {});
  }

  async function deleteLoadBalancer(name: string): Promise<void> {
    await getClient().send(
      new DeleteLoadBalancerCommand({ LoadBalancerArn: await loadBalancerArn(name) }),
    );
  }

  async function getAttributes(name: string): Promise<KeyValueAttribute[]> {
    const response = await getClient().send(
      new DescribeLoadBalancerAttributesCommand({ LoadBalancerArn: await loadBalancerArn(name) }),
    );
    return toKeyValueAttributes(response.Attributes);
  }

  async function setAttributes(name: string, attributes: KeyValueAttribute[]): Promise<void> {
    await getClient().send(
      new ModifyLoadBalancerAttributesCommand({
        LoadBalancerArn: await loadBalancerArn(name),
        Attributes: attributes.map((attribute) => ({ Key: attribute.key, Value: attribute.value })),
      }),
    );
  }

  async function setSecurityGroups(name: string, securityGroupIds: string[]): Promise<void> {
    await getClient().send(
      new SetSecurityGroupsCommand({
        LoadBalancerArn: await loadBalancerArn(name),
        SecurityGroups: securityGroupIds,
      }),
    );
  }

  async function getTags(name: string): Promise<Ec2Tag[]> {
    return getElbv2Tags(getClient(), await loadBalancerArn(name));
  }

  async function setTags(name: string, tags: Ec2Tag[]): Promise<void> {
    await setElbv2Tags(getClient(), await loadBalancerArn(name), tags);
  }

  async function listInstanceOptions(): Promise<InstanceOption[]> {
    const instances: InstanceOption[] = [];
    for await (const page of paginateDescribeInstances(
      { client: getEc2Client() },
      { Filters: [{ Name: 'instance-state-name', Values: REGISTRABLE_INSTANCE_STATES }] },
    )) {
      for (const reservation of page.Reservations ?? []) {
        instances.push(...(reservation.Instances ?? []).map(toInstanceOption));
      }
    }
    return instances.sort((left, right) => left.instanceId.localeCompare(right.instanceId));
  }

  return {
    listLoadBalancers,
    getLoadBalancer,
    createLoadBalancer,
    deleteLoadBalancer,
    getAttributes,
    setAttributes,
    setSecurityGroups,
    getTags,
    setTags,
    listInstanceOptions,
    classic,
    listeners,
  };
}

export type LoadBalancersService = ReturnType<typeof createLoadBalancersService>;
