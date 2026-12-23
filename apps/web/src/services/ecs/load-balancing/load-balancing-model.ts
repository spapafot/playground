import { validateElbName } from '../../ec2/load-balancers/LoadBalancerFormSections';
import type {
  ListenerSummary,
  LoadBalancerSummary,
  RuleSummary,
} from '../../ec2/load-balancers/load-balancer-types';
import type { SecurityGroupRule } from '../../ec2/security-groups/security-group-types';
import type { SubnetSummary } from '../../ec2/shared/ec2-shared-types';
import type { TargetGroupSummary } from '../../ec2/target-groups/target-group-types';
import type { TaskDefinitionContainer } from '../clusters/clusters-types';

/** The load balancing settings of Create service and Update service. */

export type ServiceLoadBalancerType = 'application' | 'network';
export type ResourceMode = 'new' | 'existing';

export interface LoadBalancingValues {
  enabled: boolean;
  type: ServiceLoadBalancerType;
  /** The value of a container port option, "<container>:<port>". */
  containerPort: string | null;
  loadBalancerMode: ResourceMode;
  newLoadBalancerName: string;
  loadBalancerName: string | null;
  listenerMode: ResourceMode;
  listenerPort: string;
  listenerId: string | null;
  targetGroupMode: ResourceMode;
  newTargetGroupName: string;
  targetGroupName: string | null;
  healthCheckPath: string;
  pathPattern: string;
  priority: string;
  gracePeriod: string;
}

export interface ContainerPortOption {
  value: string;
  label: string;
  containerName: string;
  containerPort: number;
}

export type LoadBalancingField = Exclude<
  keyof LoadBalancingValues,
  'enabled' | 'type' | 'loadBalancerMode' | 'listenerMode' | 'targetGroupMode'
>;
export type LoadBalancingErrors = Partial<Record<LoadBalancingField, string>>;

/** Mirror of the "loadBalancing" body of the service routes. */
export interface LoadBalancingInput {
  type: ServiceLoadBalancerType;
  containerName: string;
  containerPort: number;
  healthCheckGracePeriodSeconds: number;
  loadBalancer:
    | { kind: 'existing'; name: string }
    | { kind: 'new'; name: string; subnetIds: string[]; securityGroupIds: string[] };
  listener: { kind: 'existing'; listenerId: string } | { kind: 'new'; port: number };
  targetGroup:
    | { kind: 'existing'; name: string }
    | {
        kind: 'new';
        name: string;
        vpcId: string;
        healthCheckPath?: string;
        rule?: { pathPattern: string; priority: number };
      };
}

/** What the form knows about the account; a list that is still loading is empty. */
export interface LoadBalancingLookups {
  containerPorts: readonly ContainerPortOption[];
  loadBalancers: readonly LoadBalancerSummary[];
  targetGroups: readonly TargetGroupSummary[];
  /** Of the chosen existing load balancer. */
  listeners: readonly ListenerSummary[];
  /** Of the chosen existing listener. */
  rules: readonly RuleSummary[];
  vpcId: string | null;
  /** One subnet per Availability Zone, for a new load balancer. */
  loadBalancerSubnetIds: readonly string[];
  securityGroupIds: readonly string[];
}

export const LISTENER_PROTOCOLS: Readonly<Record<ServiceLoadBalancerType, string>> = {
  application: 'HTTP',
  network: 'TCP',
};
export const LOAD_BALANCER_TYPE_LABELS: Readonly<Record<ServiceLoadBalancerType, string>> = {
  application: 'Application Load Balancer',
  network: 'Network Load Balancer',
};
/** Fargate tasks register by IP address. */
const TASK_TARGET_TYPE = 'ip';
const TCP_PROTOCOL = 'tcp';
const ALL_PROTOCOLS = '-1';
const WHOLE_NUMBER = /^\d+$/;
const MAX_PORT = 65_535;
const MAX_PRIORITY = 50_000;
const MAX_GRACE_PERIOD_SECONDS = 2_147_483_647;
const MAX_PATH_LENGTH = 1024;
const MAX_PATH_PATTERN_LENGTH = 128;
const MIN_APPLICATION_ZONES = 2;

export const DEFAULT_LOAD_BALANCING: LoadBalancingValues = {
  enabled: false,
  type: 'application',
  containerPort: null,
  loadBalancerMode: 'new',
  newLoadBalancerName: '',
  loadBalancerName: null,
  listenerMode: 'new',
  listenerPort: '80',
  listenerId: null,
  targetGroupMode: 'new',
  newTargetGroupName: '',
  targetGroupName: null,
  healthCheckPath: '/',
  pathPattern: '',
  priority: '1',
  gracePeriod: '0',
};

/** The TCP ports a load balancer can send traffic to, one option per container port. */
export function toContainerPortOptions(
  containers: readonly TaskDefinitionContainer[],
): ContainerPortOption[] {
  return containers.flatMap((container) =>
    (container.portMappings ?? [])
      .filter((mapping) => mapping.containerPort && (mapping.protocol ?? 'tcp') === TCP_PROTOCOL)
      .map((mapping) => {
        const containerName = container.name ?? '';
        const containerPort = mapping.containerPort ?? 0;
        return {
          value: `${containerName}:${containerPort}`,
          // Host and container port are the same number in the awsvpc network mode
          label: `${containerName} ${containerPort}:${containerPort}`,
          containerName,
          containerPort,
        };
      }),
  );
}

/** ELB takes one subnet per Availability Zone, while a service can use several in a zone. */
export function oneSubnetPerZone(
  subnets: readonly SubnetSummary[],
  chosenIds: readonly string[],
): string[] {
  const byZone = new Map<string, string>();
  for (const subnet of subnets) {
    const zone = subnet.availabilityZone ?? '';
    if (chosenIds.includes(subnet.subnetId) && !byZone.has(zone)) byZone.set(zone, subnet.subnetId);
  }
  return [...byZone.values()];
}

export function matchingLoadBalancers(
  values: LoadBalancingValues,
  { loadBalancers, vpcId }: Pick<LoadBalancingLookups, 'loadBalancers' | 'vpcId'>,
): LoadBalancerSummary[] {
  return loadBalancers.filter(
    (loadBalancer) => loadBalancer.type === values.type && loadBalancer.vpcId === vpcId,
  );
}

/**
 * Target groups the tasks can register with. An existing listener only reaches the groups its
 * load balancer already uses, and a new one takes a group that no other load balancer uses.
 */
export function matchingTargetGroups(
  values: LoadBalancingValues,
  { targetGroups, vpcId }: Pick<LoadBalancingLookups, 'targetGroups' | 'vpcId'>,
): TargetGroupSummary[] {
  const loadBalancerName = values.loadBalancerMode === 'existing' ? values.loadBalancerName : null;
  return targetGroups.filter((group) => {
    const isUsedHere = group.loadBalancers.some(({ name }) => name === loadBalancerName);
    return (
      group.targetType === TASK_TARGET_TYPE &&
      group.vpcId === vpcId &&
      group.protocol === LISTENER_PROTOCOLS[values.type] &&
      (values.listenerMode === 'existing'
        ? isUsedHere
        : isUsedHere || group.loadBalancers.length === 0)
    );
  });
}

/** Only an Application Load Balancer listener can send some of its traffic to another group. */
export function needsRule(values: LoadBalancingValues): boolean {
  return (
    values.type === 'application' &&
    values.listenerMode === 'existing' &&
    values.targetGroupMode === 'new'
  );
}

export function canCreateTargetGroup(values: LoadBalancingValues): boolean {
  return values.type === 'application' || values.listenerMode === 'new';
}

/** Applies a change and drops the choices it makes impossible. */
export function changeLoadBalancing(
  current: LoadBalancingValues,
  changes: Partial<LoadBalancingValues>,
): LoadBalancingValues {
  const next = { ...current, ...changes };
  if (next.type !== current.type) {
    next.loadBalancerName = null;
    next.targetGroupName = null;
    next.listenerId = null;
  }
  if (next.loadBalancerMode === 'new') next.listenerMode = 'new';
  if (next.loadBalancerName !== current.loadBalancerName) {
    next.listenerId = null;
    next.targetGroupName = null;
  }
  if (next.listenerMode !== current.listenerMode) next.targetGroupName = null;
  if (!canCreateTargetGroup(next)) next.targetGroupMode = 'existing';
  return next;
}

function numberError(value: string, min: number, max: number): string | undefined {
  if (!WHOLE_NUMBER.test(value.trim())) return 'Enter a whole number.';
  const number = Number(value);
  return number < min || number > max ? `Enter a number from ${min} to ${max}.` : undefined;
}

function takenName(
  name: string,
  resource: string,
  existing: readonly { name: string }[],
): string | undefined {
  const isTaken = existing.some((candidate) => candidate.name === name);
  return isTaken ? `A ${resource} named ${name} already exists.` : undefined;
}

function loadBalancerErrors(
  values: LoadBalancingValues,
  lookups: LoadBalancingLookups,
): LoadBalancingErrors {
  if (values.loadBalancerMode === 'existing') {
    return values.loadBalancerName ? {} : { loadBalancerName: 'Choose a load balancer.' };
  }
  const nameError =
    validateElbName(values.newLoadBalancerName) ??
    takenName(values.newLoadBalancerName, 'load balancer', lookups.loadBalancers);
  if (nameError) return { newLoadBalancerName: nameError };
  const hasTooFewZones =
    values.type === 'application' && lookups.loadBalancerSubnetIds.length < MIN_APPLICATION_ZONES;
  return hasTooFewZones
    ? {
        newLoadBalancerName:
          'An Application Load Balancer needs at least two Availability Zones, and the subnets of this service are in one.',
      }
    : {};
}

function listenerErrors(
  values: LoadBalancingValues,
  lookups: LoadBalancingLookups,
): LoadBalancingErrors {
  if (values.listenerMode === 'existing') {
    return values.listenerId ? {} : { listenerId: 'Choose a listener.' };
  }
  const isPortTaken =
    values.loadBalancerMode === 'existing' &&
    lookups.listeners.some((listener) => listener.port === Number(values.listenerPort));
  const listenerPort =
    numberError(values.listenerPort, 1, MAX_PORT) ??
    (isPortTaken
      ? `The load balancer already has a listener on port ${values.listenerPort}.`
      : undefined);
  return { listenerPort };
}

function pathError(path: string, maxLength: number): string | undefined {
  if (!path.startsWith('/')) return 'Enter a path that starts with /.';
  return path.length > maxLength ? `The path can have up to ${maxLength} characters.` : undefined;
}

function targetGroupErrors(
  values: LoadBalancingValues,
  lookups: LoadBalancingLookups,
): LoadBalancingErrors {
  if (values.targetGroupMode === 'existing') {
    return values.targetGroupName ? {} : { targetGroupName: 'Choose a target group.' };
  }
  const errors: LoadBalancingErrors = {
    newTargetGroupName:
      validateElbName(values.newTargetGroupName, 'target group') ??
      takenName(values.newTargetGroupName, 'target group', lookups.targetGroups) ??
      (lookups.vpcId ? undefined : 'The VPC of the service has not loaded yet. Try again.'),
  };
  if (values.type === 'application') {
    errors.healthCheckPath = pathError(values.healthCheckPath, MAX_PATH_LENGTH);
  }
  if (needsRule(values)) {
    const isPriorityTaken = lookups.rules.some((rule) => rule.priority === values.priority.trim());
    errors.pathPattern = pathError(values.pathPattern, MAX_PATH_PATTERN_LENGTH);
    errors.priority =
      numberError(values.priority, 1, MAX_PRIORITY) ??
      (isPriorityTaken
        ? `The listener already has a rule with the evaluation order ${values.priority}.`
        : undefined);
  }
  return errors;
}

export function validateGracePeriod(gracePeriod: string): string | undefined {
  return numberError(gracePeriod, 0, MAX_GRACE_PERIOD_SECONDS);
}

export function validateLoadBalancing(
  values: LoadBalancingValues,
  lookups: LoadBalancingLookups,
): LoadBalancingErrors {
  if (!values.enabled) return {};
  const hasContainerPort = lookups.containerPorts.some(
    (option) => option.value === values.containerPort,
  );
  return {
    containerPort: hasContainerPort ? undefined : 'Choose a container and port.',
    gracePeriod: validateGracePeriod(values.gracePeriod),
    ...loadBalancerErrors(values, lookups),
    ...listenerErrors(values, lookups),
    ...targetGroupErrors(values, lookups),
  };
}

export function hasLoadBalancingErrors(errors: LoadBalancingErrors): boolean {
  return Object.values(errors).some((error) => error !== undefined);
}

/** undefined when load balancing is off. Call it only with values that have no errors. */
export function toLoadBalancingInput(
  values: LoadBalancingValues,
  lookups: LoadBalancingLookups,
): LoadBalancingInput | undefined {
  const port = lookups.containerPorts.find((option) => option.value === values.containerPort);
  if (!values.enabled || !port) return undefined;
  return {
    type: values.type,
    containerName: port.containerName,
    containerPort: port.containerPort,
    healthCheckGracePeriodSeconds: Number(values.gracePeriod),
    loadBalancer:
      values.loadBalancerMode === 'existing'
        ? { kind: 'existing', name: values.loadBalancerName ?? '' }
        : {
            kind: 'new',
            name: values.newLoadBalancerName,
            subnetIds: [...lookups.loadBalancerSubnetIds],
            securityGroupIds: [...lookups.securityGroupIds],
          },
    listener:
      values.listenerMode === 'existing'
        ? { kind: 'existing', listenerId: values.listenerId ?? '' }
        : { kind: 'new', port: Number(values.listenerPort) },
    targetGroup:
      values.targetGroupMode === 'existing'
        ? { kind: 'existing', name: values.targetGroupName ?? '' }
        : {
            kind: 'new',
            name: values.newTargetGroupName,
            vpcId: lookups.vpcId ?? '',
            healthCheckPath: values.type === 'application' ? values.healthCheckPath : undefined,
            rule: needsRule(values)
              ? { pathPattern: values.pathPattern, priority: Number(values.priority) }
              : undefined,
          },
  };
}

/** True when some inbound rule lets TCP traffic in on the port, from any source. */
export function admitsPort(rules: readonly SecurityGroupRule[], port: number): boolean {
  return rules.some((rule) => {
    if (rule.ipProtocol === ALL_PROTOCOLS) return true;
    if (rule.ipProtocol !== TCP_PROTOCOL) return false;
    return (rule.fromPort ?? 0) <= port && port <= (rule.toPort ?? MAX_PORT);
  });
}
