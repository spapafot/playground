import { DescribeSubnetsCommand, type EC2Client } from '@aws-sdk/client-ec2';
import {
  ApplySecurityGroupsToLoadBalancerCommand,
  AttachLoadBalancerToSubnetsCommand,
  ConfigureHealthCheckCommand,
  CreateLoadBalancerCommand,
  CreateLoadBalancerListenersCommand,
  DeleteLoadBalancerCommand,
  DeleteLoadBalancerListenersCommand,
  DeregisterInstancesFromLoadBalancerCommand,
  DescribeInstanceHealthCommand,
  DescribeLoadBalancerAttributesCommand,
  DescribeLoadBalancersCommand,
  DescribeTagsCommand,
  DetachLoadBalancerFromSubnetsCommand,
  type ElasticLoadBalancingClient,
  type HealthCheck,
  type InstanceState,
  SetLoadBalancerListenerSSLCertificateCommand,
  type Listener,
  type LoadBalancerAttributes,
  type LoadBalancerDescription,
  ModifyLoadBalancerAttributesCommand,
  RegisterInstancesWithLoadBalancerCommand,
  paginateDescribeLoadBalancers,
} from '@aws-sdk/client-elastic-load-balancing';
import type { Ec2Context } from '../ec2-context.js';
import { type Ec2Tag, toIsoTime, toTags } from '../ec2-mappers.js';
import { type CertificateSource, withCertificate } from './listener-certificates.js';
import type { LoadBalancerSummary, LoadBalancerZone } from './load-balancers-service.js';
import {
  assertNameIsFree,
  assertPortIsFree,
  changedIds,
  LOAD_BALANCER_NAME,
  LoadBalancingRequestError,
} from './load-balancing-helpers.js';

/** Classic's API only has CreateLoadBalancer's Scheme "internal"; leaving it out is internet-facing. */
const INTERNAL_SCHEME = 'internal';
const INTERNET_FACING_SCHEME = 'internet-facing';
const DEFAULT_IDLE_TIMEOUT_SECONDS = 60;
const DEFAULT_DRAINING_TIMEOUT_SECONDS = 300;

export interface ClassicListener {
  protocol: string;
  port: number;
  instanceProtocol: string;
  instancePort: number;
  /** The certificate of an HTTPS or SSL listener. */
  certificateArn: string | null;
}

export interface ClassicListenerInput extends CertificateSource {
  protocol: string;
  port: number;
  instanceProtocol: string;
  instancePort: number;
}

export interface ClassicHealthCheck {
  /** For example "HTTP:80/index.html" or "TCP:80". */
  target: string;
  interval: number;
  timeout: number;
  unhealthyThreshold: number;
  healthyThreshold: number;
}

export interface ClassicLoadBalancerDetail extends LoadBalancerSummary {
  listeners: ClassicListener[];
  healthCheck: ClassicHealthCheck | null;
  instanceIds: string[];
}

export interface ClassicInstanceHealth {
  instanceId: string;
  /** InService, OutOfService, Unknown */
  state: string | null;
  reasonCode: string | null;
  description: string | null;
}

export interface ClassicAttributes {
  crossZoneLoadBalancing: boolean;
  connectionDraining: { enabled: boolean; timeout: number };
  idleTimeout: number;
}

export interface CreateClassicLoadBalancerInput {
  name: string;
  scheme: 'internet-facing' | 'internal';
  subnetIds: string[];
  securityGroupIds: string[];
  listeners: ClassicListenerInput[];
  healthCheck: ClassicHealthCheck;
  instanceIds: string[];
  attributes: Pick<ClassicAttributes, 'crossZoneLoadBalancing' | 'connectionDraining'>;
  tags: Ec2Tag[];
}

export function toClassicListener(
  listener: NonNullable<LoadBalancerDescription['ListenerDescriptions']>[number]['Listener'],
): ClassicListener {
  return {
    protocol: listener?.Protocol ?? '',
    port: listener?.LoadBalancerPort ?? 0,
    instanceProtocol: listener?.InstanceProtocol ?? listener?.Protocol ?? '',
    instancePort: listener?.InstancePort ?? 0,
    certificateArn: listener?.SSLCertificateId ?? null,
  };
}

export function toClassicHealthCheck(
  healthCheck: HealthCheck | undefined,
): ClassicHealthCheck | null {
  if (!healthCheck?.Target) return null;
  return {
    target: healthCheck.Target,
    interval: healthCheck.Interval ?? 0,
    timeout: healthCheck.Timeout ?? 0,
    unhealthyThreshold: healthCheck.UnhealthyThreshold ?? 0,
    healthyThreshold: healthCheck.HealthyThreshold ?? 0,
  };
}

/** Subnets give each zone its subnet; without them only the zone names are known. */
export function toClassicZones(
  description: LoadBalancerDescription,
  subnetZones: ReadonlyMap<string, string>,
): LoadBalancerZone[] {
  const subnets = description.Subnets ?? [];
  if (subnets.length === 0) {
    return (description.AvailabilityZones ?? []).map((zoneName) => ({ zoneName, subnetId: null }));
  }
  return subnets
    .map((subnetId) => ({ zoneName: subnetZones.get(subnetId) ?? '', subnetId }))
    .sort((left, right) => left.zoneName.localeCompare(right.zoneName));
}

export function toClassicSummary(
  description: LoadBalancerDescription,
  subnetZones: ReadonlyMap<string, string>,
): LoadBalancerSummary {
  return {
    name: description.LoadBalancerName ?? '',
    arn: null,
    type: 'classic',
    state: null,
    stateReason: null,
    scheme: description.Scheme ?? INTERNET_FACING_SCHEME,
    ipAddressType: null,
    vpcId: description.VPCId ?? null,
    availabilityZones: toClassicZones(description, subnetZones),
    securityGroups: description.SecurityGroups ?? [],
    dnsName: description.DNSName ?? null,
    hostedZoneId: description.CanonicalHostedZoneNameID ?? null,
    createdTime: toIsoTime(description.CreatedTime),
  };
}

export function toClassicDetail(
  description: LoadBalancerDescription,
  subnetZones: ReadonlyMap<string, string>,
): ClassicLoadBalancerDetail {
  return {
    ...toClassicSummary(description, subnetZones),
    listeners: (description.ListenerDescriptions ?? []).map((entry) =>
      toClassicListener(entry.Listener),
    ),
    healthCheck: toClassicHealthCheck(description.HealthCheck),
    instanceIds: (description.Instances ?? []).flatMap((instance) =>
      instance.InstanceId ? [instance.InstanceId] : [],
    ),
  };
}

export function toClassicInstanceHealth(state: InstanceState): ClassicInstanceHealth {
  return {
    instanceId: state.InstanceId ?? '',
    state: state.State ?? null,
    reasonCode: state.ReasonCode ?? null,
    description: state.Description ?? null,
  };
}

export function toClassicAttributes(
  attributes: LoadBalancerAttributes | undefined,
): ClassicAttributes {
  return {
    crossZoneLoadBalancing: attributes?.CrossZoneLoadBalancing?.Enabled ?? false,
    connectionDraining: {
      enabled: attributes?.ConnectionDraining?.Enabled ?? false,
      timeout: attributes?.ConnectionDraining?.Timeout ?? DEFAULT_DRAINING_TIMEOUT_SECONDS,
    },
    idleTimeout: attributes?.ConnectionSettings?.IdleTimeout ?? DEFAULT_IDLE_TIMEOUT_SECONDS,
  };
}

function toSdkListener(
  listener: ClassicListenerInput,
  certificateArn: string | undefined,
): Listener {
  return {
    Protocol: listener.protocol,
    LoadBalancerPort: listener.port,
    InstanceProtocol: listener.instanceProtocol,
    InstancePort: listener.instancePort,
    SSLCertificateId: certificateArn,
  };
}

function toSdkHealthCheck(healthCheck: ClassicHealthCheck): HealthCheck {
  return {
    Target: healthCheck.target,
    Interval: healthCheck.interval,
    Timeout: healthCheck.timeout,
    UnhealthyThreshold: healthCheck.unhealthyThreshold,
    HealthyThreshold: healthCheck.healthyThreshold,
  };
}

/** Classic Load Balancers, which have their own API, no ARN and are addressed by name. */
export function createClassicLoadBalancersService(
  clients: Pick<Ec2Context, 'ec2' | 'elb' | 'acm'>,
) {
  const getClient: () => ElasticLoadBalancingClient = clients.elb;
  const getEc2Client: () => EC2Client = clients.ec2;

  async function readSubnetZones(subnetIds: readonly string[]): Promise<Map<string, string>> {
    const values = [...new Set(subnetIds)];
    if (values.length === 0) return new Map();
    const response = await getEc2Client().send(
      new DescribeSubnetsCommand({ Filters: [{ Name: 'subnet-id', Values: values }] }),
    );
    return new Map(
      (response.Subnets ?? []).map((subnet) => [
        subnet.SubnetId ?? '',
        subnet.AvailabilityZone ?? '',
      ]),
    );
  }

  function subnetZonesOf(
    descriptions: readonly LoadBalancerDescription[],
  ): Promise<Map<string, string>> {
    return readSubnetZones(descriptions.flatMap((description) => description.Subnets ?? []));
  }

  async function describe(name: string): Promise<LoadBalancerDescription> {
    const response = await getClient().send(
      new DescribeLoadBalancersCommand({ LoadBalancerNames: [name] }),
    );
    return response.LoadBalancerDescriptions?.[0] ?? {};
  }

  async function listLoadBalancers(): Promise<LoadBalancerSummary[]> {
    const descriptions: LoadBalancerDescription[] = [];
    for await (const page of paginateDescribeLoadBalancers({ client: getClient() }, {})) {
      descriptions.push(...(page.LoadBalancerDescriptions ?? []));
    }
    const subnetZones = await subnetZonesOf(descriptions);
    return descriptions.map((description) => toClassicSummary(description, subnetZones));
  }

  async function getLoadBalancer(name: string): Promise<ClassicLoadBalancerDetail> {
    const description = await describe(name);
    return toClassicDetail(description, await subnetZonesOf([description]));
  }

  async function setAttributes(name: string, attributes: Partial<ClassicAttributes>) {
    await getClient().send(
      new ModifyLoadBalancerAttributesCommand({
        LoadBalancerName: name,
        LoadBalancerAttributes: {
          CrossZoneLoadBalancing:
            attributes.crossZoneLoadBalancing === undefined
              ? undefined
              : { Enabled: attributes.crossZoneLoadBalancing },
          ConnectionDraining: attributes.connectionDraining
            ? {
                Enabled: attributes.connectionDraining.enabled,
                Timeout: attributes.connectionDraining.timeout,
              }
            : undefined,
          ConnectionSettings:
            attributes.idleTimeout === undefined
              ? undefined
              : { IdleTimeout: attributes.idleTimeout },
        },
      }),
    );
  }

  async function registerInstances(name: string, instanceIds: string[]): Promise<void> {
    await getClient().send(
      new RegisterInstancesWithLoadBalancerCommand({
        LoadBalancerName: name,
        Instances: instanceIds.map((InstanceId) => ({ InstanceId })),
      }),
    );
  }

  async function configureHealthCheck(name: string, healthCheck: ClassicHealthCheck) {
    await getClient().send(
      new ConfigureHealthCheckCommand({
        LoadBalancerName: name,
        HealthCheck: toSdkHealthCheck(healthCheck),
      }),
    );
  }

  /** ConfigureHealthCheck replaces the health check, so the current settings go along. */
  async function changeHealthCheck(name: string, changes: Partial<ClassicHealthCheck>) {
    const current = toClassicHealthCheck((await describe(name)).HealthCheck);
    const next = { ...current, ...changes } as ClassicHealthCheck;
    if (next.timeout >= next.interval) {
      throw new LoadBalancingRequestError(
        'ValidationError',
        'The timeout must be less than the interval.',
      );
    }
    await configureHealthCheck(name, next);
  }

  /** Imports the certificates of the listeners one inside the other, so a failure drops all. */
  async function withListeners<Result>(
    inputs: readonly ClassicListenerInput[],
    use: (listeners: Listener[]) => Promise<Result>,
    ready: Listener[] = [],
  ): Promise<Result> {
    const [next, ...rest] = inputs;
    if (!next) return use(ready);
    return withCertificate(clients.acm(), next, (certificateArn) =>
      withListeners(rest, use, [...ready, toSdkListener(next, certificateArn)]),
    );
  }

  /** CreateLoadBalancer, then the health check, attributes and instances the form sets. */
  async function createLoadBalancer(
    input: CreateClassicLoadBalancerInput,
  ): Promise<ClassicLoadBalancerDetail> {
    await assertNameIsFree(LOAD_BALANCER_NAME, input.name, describe);
    return withListeners(input.listeners, async (listeners) => {
      await getClient().send(
        new CreateLoadBalancerCommand({
          LoadBalancerName: input.name,
          Scheme: input.scheme === INTERNAL_SCHEME ? INTERNAL_SCHEME : undefined,
          Subnets: input.subnetIds,
          SecurityGroups: input.securityGroupIds.length > 0 ? input.securityGroupIds : undefined,
          Listeners: listeners,
          Tags:
            input.tags.length > 0
              ? input.tags.map((tag) => ({ Key: tag.key, Value: tag.value }))
              : undefined,
        }),
      );
      try {
        await configureHealthCheck(input.name, input.healthCheck);
        await setAttributes(input.name, input.attributes);
        if (input.instanceIds.length > 0) await registerInstances(input.name, input.instanceIds);
        return await getLoadBalancer(input.name);
      } catch (error) {
        // The form can be sent again under the same name; the first error is the one to show
        await getClient()
          .send(new DeleteLoadBalancerCommand({ LoadBalancerName: input.name }))
          .catch(() => undefined);
        throw error;
      }
    });
  }

  async function deleteLoadBalancer(name: string): Promise<void> {
    // DeleteLoadBalancer succeeds for a missing name, so look it up first to answer 404
    await describe(name);
    await getClient().send(new DeleteLoadBalancerCommand({ LoadBalancerName: name }));
  }

  async function addListener(name: string, input: ClassicListenerInput): Promise<void> {
    const { ListenerDescriptions: existing = [] } = await describe(name);
    assertPortIsFree(
      input.port,
      existing.map(({ Listener: listener }) => listener?.LoadBalancerPort),
    );
    await withListeners([input], (listeners) =>
      getClient().send(
        new CreateLoadBalancerListenersCommand({ LoadBalancerName: name, Listeners: listeners }),
      ),
    );
  }

  async function changeListenerCertificate(
    name: string,
    port: number,
    source: CertificateSource,
  ): Promise<void> {
    await withCertificate(clients.acm(), source, (certificateArn) =>
      getClient().send(
        new SetLoadBalancerListenerSSLCertificateCommand({
          LoadBalancerName: name,
          LoadBalancerPort: port,
          SSLCertificateId: certificateArn,
        }),
      ),
    );
  }

  async function deleteListener(name: string, port: number): Promise<void> {
    await getClient().send(
      new DeleteLoadBalancerListenersCommand({ LoadBalancerName: name, LoadBalancerPorts: [port] }),
    );
  }

  async function deregisterInstances(name: string, instanceIds: string[]): Promise<void> {
    await getClient().send(
      new DeregisterInstancesFromLoadBalancerCommand({
        LoadBalancerName: name,
        Instances: instanceIds.map((InstanceId) => ({ InstanceId })),
      }),
    );
  }

  async function listInstanceHealth(name: string): Promise<ClassicInstanceHealth[]> {
    const response = await getClient().send(
      new DescribeInstanceHealthCommand({ LoadBalancerName: name }),
    );
    return (response.InstanceStates ?? []).map(toClassicInstanceHealth);
  }

  async function getAttributes(name: string): Promise<ClassicAttributes> {
    const response = await getClient().send(
      new DescribeLoadBalancerAttributesCommand({ LoadBalancerName: name }),
    );
    return toClassicAttributes(response.LoadBalancerAttributes);
  }

  async function changeSecurityGroups(
    name: string,
    added: string[],
    removed: string[],
  ): Promise<void> {
    const current = (await describe(name)).SecurityGroups ?? [];
    await getClient().send(
      new ApplySecurityGroupsToLoadBalancerCommand({
        LoadBalancerName: name,
        SecurityGroups: changedIds(current, added, removed, 'security group'),
      }),
    );
  }

  /**
   * Classic attaches and detaches subnets apart. It takes one subnet per zone and never zero
   * subnets, so new zones come first and the subnet of a zone is detached before its replacement.
   */
  async function changeSubnets(
    name: string,
    addedIds: string[],
    removedIds: string[],
  ): Promise<void> {
    const current = (await describe(name)).Subnets ?? [];
    const next = changedIds(current, addedIds, removedIds, 'subnet');
    const removed = current.filter((subnetId) => !next.includes(subnetId));
    const added = next.filter((subnetId) => !current.includes(subnetId));
    const zones = await readSubnetZones([...removed, ...added]);
    const removedZones = new Set(removed.map((subnetId) => zones.get(subnetId)));
    const isReplacement = (subnetId: string) => removedZones.has(zones.get(subnetId));

    const attach = async (subnets: string[]) => {
      if (subnets.length === 0) return;
      await getClient().send(
        new AttachLoadBalancerToSubnetsCommand({ LoadBalancerName: name, Subnets: subnets }),
      );
    };
    await attach(added.filter((subnetId) => !isReplacement(subnetId)));
    if (removed.length > 0) {
      await getClient().send(
        new DetachLoadBalancerFromSubnetsCommand({ LoadBalancerName: name, Subnets: removed }),
      );
    }
    await attach(added.filter(isReplacement));
  }

  async function getTags(name: string): Promise<Ec2Tag[]> {
    const response = await getClient().send(new DescribeTagsCommand({ LoadBalancerNames: [name] }));
    return toTags(response.TagDescriptions?.[0]?.Tags);
  }

  return {
    listLoadBalancers,
    getLoadBalancer,
    createLoadBalancer,
    deleteLoadBalancer,
    addListener,
    changeListenerCertificate,
    deleteListener,
    changeHealthCheck,
    registerInstances,
    deregisterInstances,
    listInstanceHealth,
    getAttributes,
    setAttributes,
    changeSecurityGroups,
    changeSubnets,
    getTags,
  };
}

export type ClassicLoadBalancersService = ReturnType<typeof createClassicLoadBalancersService>;
