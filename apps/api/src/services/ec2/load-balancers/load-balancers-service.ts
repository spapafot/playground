import { type EC2Client, type Instance, paginateDescribeInstances } from '@aws-sdk/client-ec2';
import {
  type Action,
  CreateListenerCommand,
  CreateLoadBalancerCommand,
  CreateRuleCommand,
  DeleteListenerCommand,
  DeleteLoadBalancerCommand,
  DeleteRuleCommand,
  DescribeLoadBalancerAttributesCommand,
  DescribeLoadBalancersCommand,
  type ElasticLoadBalancingV2Client,
  type Listener,
  type LoadBalancer,
  ModifyLoadBalancerAttributesCommand,
  type Rule,
  type RuleCondition,
  SetSecurityGroupsCommand,
  paginateDescribeListeners,
  paginateDescribeLoadBalancers,
  paginateDescribeRules,
} from '@aws-sdk/client-elastic-load-balancing-v2';
import type { Ec2Context } from '../ec2-context.js';
import { type Ec2Tag, nameFromTags, toIsoTime } from '../ec2-mappers.js';
import { createClassicLoadBalancersService } from './classic-load-balancers-service.js';
import {
  arnId,
  getElbv2Tags,
  type KeyValueAttribute,
  LoadBalancingRequestError,
  nameFromArn,
  setElbv2Tags,
  toElbv2Tags,
  toKeyValueAttributes,
} from './load-balancing-helpers.js';

export type LoadBalancerType = 'application' | 'network' | 'gateway' | 'classic';
export type Elbv2LoadBalancerType = Exclude<LoadBalancerType, 'classic'>;

/** Instances that can still be registered: not terminated or shutting down. */
const REGISTRABLE_INSTANCE_STATES = ['pending', 'running', 'stopping', 'stopped'];
const FORWARD_ACTION = 'forward';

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

export interface ListenerTargetGroup {
  arn: string;
  name: string;
  weight: number | null;
}

export interface ListenerAction {
  type: string;
  targetGroups: ListenerTargetGroup[];
  redirect: {
    protocol: string | null;
    host: string | null;
    port: string | null;
    path: string | null;
    query: string | null;
    statusCode: string | null;
  } | null;
  fixedResponse: { statusCode: string | null; contentType: string | null } | null;
}

export interface ListenerSummary {
  /** The last segment of the ARN; the routes address listeners by it. */
  listenerId: string;
  arn: string;
  /** null for a Gateway Load Balancer's IP listener. */
  protocol: string | null;
  port: number | null;
  defaultActions: ListenerAction[];
}

export interface RuleConditionSummary {
  /** path-pattern, host-header, http-header, query-string, http-request-method, source-ip */
  field: string;
  values: string[];
  /** The header name of an http-header condition. */
  headerName: string | null;
}

export interface RuleSummary {
  ruleId: string;
  arn: string;
  /** A number as text, or "default". */
  priority: string;
  isDefault: boolean;
  conditions: RuleConditionSummary[];
  actions: ListenerAction[];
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

export interface ListenerInput {
  /** Left out for a Gateway Load Balancer, whose listener takes every IP packet. */
  protocol?: string;
  port?: number;
  targetGroupArn: string;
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

export interface CreateRuleInput {
  priority: number;
  pathPatterns: string[];
  targetGroupArn: string;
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

export function toListenerAction(action: Action): ListenerAction {
  const weighted = action.ForwardConfig?.TargetGroups ?? [];
  const targetGroups: ListenerTargetGroup[] =
    weighted.length > 0
      ? weighted.map((group) => ({
          arn: group.TargetGroupArn ?? '',
          name: nameFromArn(group.TargetGroupArn ?? ''),
          weight: group.Weight ?? null,
        }))
      : action.TargetGroupArn
        ? [{ arn: action.TargetGroupArn, name: nameFromArn(action.TargetGroupArn), weight: null }]
        : [];
  const redirect = action.RedirectConfig;
  const fixedResponse = action.FixedResponseConfig;
  return {
    type: action.Type ?? '',
    targetGroups,
    redirect: redirect
      ? {
          protocol: redirect.Protocol ?? null,
          host: redirect.Host ?? null,
          port: redirect.Port ?? null,
          path: redirect.Path ?? null,
          query: redirect.Query ?? null,
          statusCode: redirect.StatusCode ?? null,
        }
      : null,
    fixedResponse: fixedResponse
      ? {
          statusCode: fixedResponse.StatusCode ?? null,
          contentType: fixedResponse.ContentType ?? null,
        }
      : null,
  };
}

export function toListenerSummary(listener: Listener): ListenerSummary {
  const arn = listener.ListenerArn ?? '';
  return {
    listenerId: arnId(arn),
    arn,
    protocol: listener.Protocol ?? null,
    port: listener.Port ?? null,
    defaultActions: (listener.DefaultActions ?? []).map(toListenerAction),
  };
}

export function toRuleCondition(condition: RuleCondition): RuleConditionSummary {
  const field = condition.Field ?? '';
  const values =
    condition.PathPatternConfig?.Values ??
    condition.HostHeaderConfig?.Values ??
    condition.HttpHeaderConfig?.Values ??
    condition.HttpRequestMethodConfig?.Values ??
    condition.SourceIpConfig?.Values ??
    condition.QueryStringConfig?.Values?.map((pair) =>
      pair.Key ? `${pair.Key}=${pair.Value ?? ''}` : (pair.Value ?? ''),
    ) ??
    condition.Values ??
    [];
  return { field, values, headerName: condition.HttpHeaderConfig?.HttpHeaderName ?? null };
}

export function toRuleSummary(rule: Rule): RuleSummary {
  const arn = rule.RuleArn ?? '';
  return {
    ruleId: arnId(arn),
    arn,
    priority: rule.Priority ?? '',
    isDefault: rule.IsDefault ?? false,
    conditions: (rule.Conditions ?? []).map(toRuleCondition),
    actions: (rule.Actions ?? []).map(toListenerAction),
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

function forwardAction(targetGroupArn: string): Action[] {
  return [{ Type: FORWARD_ACTION, TargetGroupArn: targetGroupArn }];
}

function byName(left: { name: string }, right: { name: string }): number {
  return left.name.localeCompare(right.name);
}

/** Application, Network and Gateway Load Balancers, plus the merged list and instance lookup. */
export function createLoadBalancersService(clients: Pick<Ec2Context, 'ec2' | 'elbv2' | 'elb'>) {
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

  async function loadBalancerArn(name: string): Promise<string> {
    return (await findLoadBalancer(name)).LoadBalancerArn ?? '';
  }

  async function getLoadBalancer(name: string): Promise<LoadBalancerSummary> {
    return toLoadBalancerSummary(await findLoadBalancer(name));
  }

  async function createListener(
    arn: string,
    type: string,
    listener: ListenerInput,
  ): Promise<ListenerSummary> {
    // A Gateway Load Balancer's listener has no protocol or port: it takes every IP packet
    const isGateway = type === 'gateway';
    const response = await getClient().send(
      new CreateListenerCommand({
        LoadBalancerArn: arn,
        Protocol: isGateway ? undefined : (listener.protocol as Listener['Protocol']),
        Port: isGateway ? undefined : listener.port,
        DefaultActions: forwardAction(listener.targetGroupArn),
      }),
    );
    return toListenerSummary(response.Listeners?.[0] ?? {});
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
    for (const listener of input.listeners) {
      await createListener(arn, input.type, listener);
    }
    return toLoadBalancerSummary(loadBalancer ?? {});
  }

  async function deleteLoadBalancer(name: string): Promise<void> {
    await getClient().send(
      new DeleteLoadBalancerCommand({ LoadBalancerArn: await loadBalancerArn(name) }),
    );
  }

  async function describeListeners(arn: string): Promise<Listener[]> {
    const listeners: Listener[] = [];
    for await (const page of paginateDescribeListeners(
      { client: getClient() },
      { LoadBalancerArn: arn },
    )) {
      listeners.push(...(page.Listeners ?? []));
    }
    return listeners;
  }

  async function listListeners(name: string): Promise<ListenerSummary[]> {
    const listeners = await describeListeners(await loadBalancerArn(name));
    return listeners
      .map(toListenerSummary)
      .sort((left, right) => (left.port ?? 0) - (right.port ?? 0));
  }

  async function addListener(name: string, listener: ListenerInput): Promise<ListenerSummary> {
    const loadBalancer = await findLoadBalancer(name);
    return createListener(loadBalancer.LoadBalancerArn ?? '', loadBalancer.Type ?? '', listener);
  }

  async function findListenerArn(name: string, listenerId: string): Promise<string> {
    const listeners = await describeListeners(await loadBalancerArn(name));
    const listener = listeners.find(
      (candidate) => arnId(candidate.ListenerArn ?? '') === listenerId,
    );
    if (!listener?.ListenerArn) {
      throw new LoadBalancingRequestError('ListenerNotFound', `Listener '${listenerId}' not found`);
    }
    return listener.ListenerArn;
  }

  async function deleteListener(name: string, listenerId: string): Promise<void> {
    await getClient().send(
      new DeleteListenerCommand({ ListenerArn: await findListenerArn(name, listenerId) }),
    );
  }

  async function describeRules(listenerArn: string): Promise<Rule[]> {
    const rules: Rule[] = [];
    for await (const page of paginateDescribeRules(
      { client: getClient() },
      { ListenerArn: listenerArn },
    )) {
      rules.push(...(page.Rules ?? []));
    }
    return rules;
  }

  async function listRules(name: string, listenerId: string): Promise<RuleSummary[]> {
    const rules = await describeRules(await findListenerArn(name, listenerId));
    // Numbered rules in priority order, the default rule last, as the console lists them
    return rules.map(toRuleSummary).sort((left, right) => {
      if (left.isDefault !== right.isDefault) return left.isDefault ? 1 : -1;
      return Number(left.priority) - Number(right.priority);
    });
  }

  async function createRule(
    name: string,
    listenerId: string,
    input: CreateRuleInput,
  ): Promise<RuleSummary> {
    const response = await getClient().send(
      new CreateRuleCommand({
        ListenerArn: await findListenerArn(name, listenerId),
        Priority: input.priority,
        Conditions: [{ Field: 'path-pattern', PathPatternConfig: { Values: input.pathPatterns } }],
        Actions: forwardAction(input.targetGroupArn),
      }),
    );
    return toRuleSummary(response.Rules?.[0] ?? {});
  }

  async function deleteRule(name: string, listenerId: string, ruleId: string): Promise<void> {
    const rules = await describeRules(await findListenerArn(name, listenerId));
    const rule = rules.find((candidate) => arnId(candidate.RuleArn ?? '') === ruleId);
    if (!rule?.RuleArn) {
      throw new LoadBalancingRequestError('RuleNotFound', `Rule '${ruleId}' not found`);
    }
    await getClient().send(new DeleteRuleCommand({ RuleArn: rule.RuleArn }));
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
    listListeners,
    addListener,
    deleteListener,
    listRules,
    createRule,
    deleteRule,
    getAttributes,
    setAttributes,
    setSecurityGroups,
    getTags,
    setTags,
    listInstanceOptions,
    classic,
  };
}

export type LoadBalancersService = ReturnType<typeof createLoadBalancersService>;
