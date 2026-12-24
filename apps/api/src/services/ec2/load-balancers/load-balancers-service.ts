import { type EC2Client, type Instance, paginateDescribeInstances } from '@aws-sdk/client-ec2';
import {
  CreateLoadBalancerCommand,
  DeleteLoadBalancerCommand,
  DescribeLoadBalancerAttributesCommand,
  DescribeLoadBalancersCommand,
  type ElasticLoadBalancingV2Client,
  type IpAddressType,
  type LoadBalancer,
  ModifyLoadBalancerAttributesCommand,
  SetIpAddressTypeCommand,
  SetSecurityGroupsCommand,
  SetSubnetsCommand,
  paginateDescribeLoadBalancers,
} from '@aws-sdk/client-elastic-load-balancing-v2';
import type { MetricSeries, MetricWindow } from '../../shared/metric-data.js';
import type { Ec2Context } from '../ec2-context.js';
import { type Ec2Tag, nameFromTags, toIsoTime } from '../ec2-mappers.js';
import { createClassicLoadBalancersService } from './classic-load-balancers-service.js';
import { createListenersService, type ListenerInput } from './listeners-service.js';
import { getLoadBalancerMetrics } from './load-balancer-metrics.js';
import {
  assertNameIsFree,
  changedIds,
  getElbv2Tags,
  type KeyValueAttribute,
  LOAD_BALANCER_NAME,
  LoadBalancingRequestError,
  setElbv2Tags,
  toElbv2Tags,
  toKeyValueAttributes,
} from './load-balancing-helpers.js';
import {
  describeTargetGroupTargets,
  listAttachedTargetGroups,
  type ResourceMap,
} from './resource-map.js';
import {
  deleteWithoutWebAcl,
  getWebAcl as getAssociatedWebAcl,
  listWebAcls,
  setWebAcl as associateWebAcl,
  type WebAclSummary,
} from './web-acls.js';

export type LoadBalancerType = 'application' | 'network' | 'gateway' | 'classic';
export type Elbv2LoadBalancerType = Exclude<LoadBalancerType, 'classic'>;

const MIN_APPLICATION_SUBNETS = 2;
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
  ipAddressType: IpAddressType;
  subnetIds: string[];
  securityGroupIds: string[];
  listeners: ListenerInput[];
  /** Application Load Balancers only. */
  webAclArn?: string;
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
export function createLoadBalancersService(
  clients: Pick<Ec2Context, 'ec2' | 'elbv2' | 'elb' | 'cloudWatch' | 'acm' | 'wafv2' | 'apiHost'>,
) {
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

  /** Undoes a create, so the form can be sent again under the same name. */
  async function removeNewLoadBalancer(arn: string, hasWebAcl: boolean): Promise<void> {
    // The emulator keeps the association of a deleted load balancer, see deleteWithoutWebAcl
    if (hasWebAcl) await associateWebAcl(clients.wafv2(), arn, null).catch(() => undefined);
    await getClient()
      .send(new DeleteLoadBalancerCommand({ LoadBalancerArn: arn }))
      .catch(() => undefined);
  }

  async function createLoadBalancer(input: CreateLoadBalancerInput): Promise<LoadBalancerSummary> {
    await assertNameIsFree(LOAD_BALANCER_NAME, input.name, findLoadBalancer);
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
      if (input.webAclArn) await associateWebAcl(clients.wafv2(), arn, input.webAclArn);
    } catch (error) {
      await removeNewLoadBalancer(arn, Boolean(input.webAclArn));
      throw error;
    }
    return toLoadBalancerSummary(loadBalancer ?? {});
  }

  async function deleteLoadBalancer(name: string): Promise<void> {
    const { LoadBalancerArn: arn = '', Type: type } = await findLoadBalancer(name);
    const remove = () => getClient().send(new DeleteLoadBalancerCommand({ LoadBalancerArn: arn }));
    if (type === 'application') await deleteWithoutWebAcl(clients.wafv2(), arn, remove);
    else await remove();
  }

  /** Replaces the subnets, one per Availability Zone, and can change the IP address type too. */
  async function changeSubnets(name: string, added: string[], removed: string[]): Promise<void> {
    const loadBalancer = await findLoadBalancer(name);
    const current = (loadBalancer.AvailabilityZones ?? []).flatMap((zone) =>
      zone.SubnetId ? [zone.SubnetId] : [],
    );
    await getClient().send(
      new SetSubnetsCommand({
        LoadBalancerArn: loadBalancer.LoadBalancerArn,
        Subnets: changedIds(
          current,
          added,
          removed,
          'subnet',
          loadBalancer.Type === 'application' ? MIN_APPLICATION_SUBNETS : undefined,
        ),
      }),
    );
  }

  async function setIpAddressType(name: string, ipAddressType: IpAddressType): Promise<void> {
    await getClient().send(
      new SetIpAddressTypeCommand({
        LoadBalancerArn: await loadBalancerArn(name),
        IpAddressType: ipAddressType,
      }),
    );
  }

  /** null when it has none; WAF protects no other type of load balancer. */
  async function getWebAcl(name: string): Promise<WebAclSummary | null> {
    const { LoadBalancerArn: arn = '', Type: type } = await findLoadBalancer(name);
    return type === 'application' ? getAssociatedWebAcl(clients.wafv2(), arn) : null;
  }

  async function setWebAcl(name: string, webAclArn: string | null): Promise<void> {
    await associateWebAcl(clients.wafv2(), await loadBalancerArn(name), webAclArn);
  }

  async function getMetrics(name: string, window: MetricWindow): Promise<MetricSeries[]> {
    const arn = await loadBalancerArn(name);
    const groups = await listAttachedTargetGroups(getClient(), arn);
    return getLoadBalancerMetrics(
      clients.cloudWatch(),
      arn,
      groups.map((group) => group.TargetGroupArn ?? ''),
      window,
    );
  }

  /** Everything the resource map draws. Only Application listeners have rules worth a column. */
  async function getResourceMap(name: string): Promise<ResourceMap> {
    const { LoadBalancerArn: arn = '', Type: type } = await findLoadBalancer(name);
    const [ownListeners, groups] = await Promise.all([
      listeners.listListeners(name),
      listAttachedTargetGroups(getClient(), arn),
    ]);
    return {
      listeners: await Promise.all(
        ownListeners.map(async (listener) => ({
          ...listener,
          rules: type === 'application' ? await listeners.listRules(name, listener.listenerId) : [],
        })),
      ),
      targetGroups: await Promise.all(
        groups.map((group) => describeTargetGroupTargets(getClient(), group)),
      ),
    };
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

  async function changeSecurityGroups(
    name: string,
    added: string[],
    removed: string[],
  ): Promise<void> {
    const loadBalancer = await findLoadBalancer(name);
    const current = loadBalancer.SecurityGroups ?? [];
    await getClient().send(
      new SetSecurityGroupsCommand({
        LoadBalancerArn: loadBalancer.LoadBalancerArn,
        SecurityGroups: changedIds(current, added, removed, 'security group'),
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
    changeSecurityGroups,
    changeSubnets,
    setIpAddressType,
    listWebAcls: () => listWebAcls(clients.wafv2()),
    getWebAcl,
    setWebAcl,
    getMetrics,
    getResourceMap,
    getTags,
    setTags,
    listInstanceOptions,
    classic,
    listeners,
  };
}

export type LoadBalancersService = ReturnType<typeof createLoadBalancersService>;
