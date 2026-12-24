export const EC2_BASE_PATH = '/ec2';

const INSTANCES_PATH = `${EC2_BASE_PATH}/instances`;
const LAUNCH_TEMPLATES_PATH = `${EC2_BASE_PATH}/launch-templates`;
const AMIS_PATH = `${EC2_BASE_PATH}/amis`;
const VOLUMES_PATH = `${EC2_BASE_PATH}/volumes`;
const SNAPSHOTS_PATH = `${EC2_BASE_PATH}/snapshots`;
const SECURITY_GROUPS_PATH = `${EC2_BASE_PATH}/security-groups`;
const ELASTIC_IPS_PATH = `${EC2_BASE_PATH}/elastic-ips`;
const PLACEMENT_GROUPS_PATH = `${EC2_BASE_PATH}/placement-groups`;
const KEY_PAIRS_PATH = `${EC2_BASE_PATH}/key-pairs`;
const NETWORK_INTERFACES_PATH = `${EC2_BASE_PATH}/network-interfaces`;
const LOAD_BALANCERS_PATH = `${EC2_BASE_PATH}/load-balancers`;
const TARGET_GROUPS_PATH = `${EC2_BASE_PATH}/target-groups`;
const TRUST_STORES_PATH = `${EC2_BASE_PATH}/trust-stores`;
const RECYCLE_BIN_PATH = `${EC2_BASE_PATH}/recycle-bin`;
const RETENTION_RULES_PATH = `${RECYCLE_BIN_PATH}/rules`;
const AUTO_SCALING_GROUPS_PATH = `${EC2_BASE_PATH}/auto-scaling-groups`;

/** Classic Load Balancers share the detail path; this query value tells the page which API. */
export const LOAD_BALANCER_SEARCH_PARAMS = { type: 'type', listener: 'listener' } as const;
export const CLASSIC_LOAD_BALANCER_TYPE = 'classic';

/** Query parameters of "Launch an instance"; each one prefills the form. */
export interface LaunchInstanceOptions {
  imageId?: string;
  launchTemplateId?: string;
  /** Launch template version; the default version when left out. */
  version?: string;
  /** "Launch more like this" copies the settings of this instance. */
  fromInstanceId?: string;
  /** "Launch instance(s) onto host" preselects this Dedicated Host. */
  hostId?: string;
  /** "Launch instance" of the Instance types list preselects this type. */
  instanceType?: string;
}

export const LAUNCH_INSTANCE_SEARCH_PARAMS = {
  imageId: 'imageId',
  launchTemplateId: 'launchTemplateId',
  version: 'version',
  fromInstanceId: 'fromInstanceId',
  hostId: 'hostId',
  instanceType: 'instanceType',
} as const satisfies Record<keyof LaunchInstanceOptions, string>;

export const CREATE_LAUNCH_TEMPLATE_SEARCH_PARAMS = {
  imageId: 'imageId',
  fromInstanceId: 'fromInstanceId',
} as const;

/** "Manage CloudWatch alarms": the metric of a new alarm, or the alarm to edit. */
export const MANAGE_INSTANCE_ALARMS_SEARCH_PARAMS = { metric: 'metric', alarm: 'alarm' } as const;

/** Tabs of the network interface page, kept in ?tab=, so a tab can be linked. */
export type NetworkInterfaceDetailTab = 'flow-logs' | 'tags';

/** The tab of the Recycle Bin, and the resource type of its Resources tab. */
export const RECYCLE_BIN_SEARCH_PARAMS = { tab: 'tab', type: 'type' } as const;
export const RETENTION_RULES_TAB = 'rules';
export type RecycleBinResourceType = 'EBS_SNAPSHOT' | 'EC2_IMAGE' | 'EBS_VOLUME';

function withQuery(path: string, query: Record<string, string | undefined>): string {
  const search = new URLSearchParams();
  for (const [name, value] of Object.entries(query)) {
    if (value) search.set(name, value);
  }
  const text = search.toString();
  return text ? `${path}?${text}` : path;
}

/** One encoded path segment, so IDs and names never split a route. */
function child(parent: string, segment: string): string {
  return `${parent}/${encodeURIComponent(segment)}`;
}

export const ec2Paths = {
  dashboard: `${EC2_BASE_PATH}/dashboard`,
  settings: `${EC2_BASE_PATH}/settings`,

  instances: INSTANCES_PATH,
  // "launch" is not an instance ID; register its route before the :instanceId one
  launchInstancePattern: `${INSTANCES_PATH}/launch`,
  launchInstance: (options: LaunchInstanceOptions = {}) =>
    withQuery(`${INSTANCES_PATH}/launch`, {
      [LAUNCH_INSTANCE_SEARCH_PARAMS.imageId]: options.imageId,
      [LAUNCH_INSTANCE_SEARCH_PARAMS.launchTemplateId]: options.launchTemplateId,
      [LAUNCH_INSTANCE_SEARCH_PARAMS.version]: options.version,
      [LAUNCH_INSTANCE_SEARCH_PARAMS.fromInstanceId]: options.fromInstanceId,
      [LAUNCH_INSTANCE_SEARCH_PARAMS.hostId]: options.hostId,
      [LAUNCH_INSTANCE_SEARCH_PARAMS.instanceType]: options.instanceType,
    }),
  instancePattern: `${INSTANCES_PATH}/:instanceId`,
  instance: (instanceId: string) => child(INSTANCES_PATH, instanceId),
  manageInstanceAlarmsPattern: `${INSTANCES_PATH}/:instanceId/alarms`,
  manageInstanceAlarms: (instanceId: string, options: { metric?: string; alarm?: string } = {}) =>
    withQuery(`${child(INSTANCES_PATH, instanceId)}/alarms`, {
      [MANAGE_INSTANCE_ALARMS_SEARCH_PARAMS.metric]: options.metric,
      [MANAGE_INSTANCE_ALARMS_SEARCH_PARAMS.alarm]: options.alarm,
    }),
  createImagePattern: `${INSTANCES_PATH}/:instanceId/create-image`,
  createImage: (instanceId: string) => `${child(INSTANCES_PATH, instanceId)}/create-image`,

  instanceTypes: `${EC2_BASE_PATH}/instance-types`,

  launchTemplates: LAUNCH_TEMPLATES_PATH,
  createLaunchTemplatePattern: `${LAUNCH_TEMPLATES_PATH}/create`,
  createLaunchTemplate: (options: { imageId?: string; fromInstanceId?: string } = {}) =>
    withQuery(`${LAUNCH_TEMPLATES_PATH}/create`, {
      [CREATE_LAUNCH_TEMPLATE_SEARCH_PARAMS.imageId]: options.imageId,
      [CREATE_LAUNCH_TEMPLATE_SEARCH_PARAMS.fromInstanceId]: options.fromInstanceId,
    }),
  launchTemplatePattern: `${LAUNCH_TEMPLATES_PATH}/:launchTemplateId`,
  launchTemplate: (launchTemplateId: string) => child(LAUNCH_TEMPLATES_PATH, launchTemplateId),

  amis: AMIS_PATH,
  amiPattern: `${AMIS_PATH}/:imageId`,
  ami: (imageId: string) => child(AMIS_PATH, imageId),
  copyAmiPattern: `${AMIS_PATH}/:imageId/copy`,
  copyAmi: (imageId: string) => `${child(AMIS_PATH, imageId)}/copy`,
  amiPermissionsPattern: `${AMIS_PATH}/:imageId/permissions`,
  amiPermissions: (imageId: string) => `${child(AMIS_PATH, imageId)}/permissions`,
  amiCatalog: `${EC2_BASE_PATH}/ami-catalog`,

  volumes: VOLUMES_PATH,
  createVolume: `${VOLUMES_PATH}/create`,
  volumePattern: `${VOLUMES_PATH}/:volumeId`,
  volume: (volumeId: string) => child(VOLUMES_PATH, volumeId),

  snapshots: SNAPSHOTS_PATH,
  createSnapshot: `${SNAPSHOTS_PATH}/create`,
  snapshotPattern: `${SNAPSHOTS_PATH}/:snapshotId`,
  snapshot: (snapshotId: string) => child(SNAPSHOTS_PATH, snapshotId),

  recycleBin: RECYCLE_BIN_PATH,
  /** The deleted resources of one type; the "Recycle Bin" button of each list opens it. */
  recycleBinResources: (resourceType: RecycleBinResourceType) =>
    withQuery(RECYCLE_BIN_PATH, { [RECYCLE_BIN_SEARCH_PARAMS.type]: resourceType }),
  retentionRules: withQuery(RECYCLE_BIN_PATH, {
    [RECYCLE_BIN_SEARCH_PARAMS.tab]: RETENTION_RULES_TAB,
  }),
  createRetentionRule: `${RETENTION_RULES_PATH}/create`,
  retentionRulePattern: `${RETENTION_RULES_PATH}/:ruleId`,
  retentionRule: (ruleId: string) => child(RETENTION_RULES_PATH, ruleId),
  editRetentionRulePattern: `${RETENTION_RULES_PATH}/:ruleId/edit`,
  editRetentionRule: (ruleId: string) => `${child(RETENTION_RULES_PATH, ruleId)}/edit`,

  securityGroups: SECURITY_GROUPS_PATH,
  createSecurityGroup: `${SECURITY_GROUPS_PATH}/create`,
  securityGroupPattern: `${SECURITY_GROUPS_PATH}/:groupId`,
  securityGroup: (groupId: string) => child(SECURITY_GROUPS_PATH, groupId),
  editInboundRulesPattern: `${SECURITY_GROUPS_PATH}/:groupId/inbound-rules`,
  editInboundRules: (groupId: string) => `${child(SECURITY_GROUPS_PATH, groupId)}/inbound-rules`,
  editOutboundRulesPattern: `${SECURITY_GROUPS_PATH}/:groupId/outbound-rules`,
  editOutboundRules: (groupId: string) => `${child(SECURITY_GROUPS_PATH, groupId)}/outbound-rules`,

  elasticIps: ELASTIC_IPS_PATH,
  allocateElasticIp: `${ELASTIC_IPS_PATH}/allocate`,
  elasticIpPattern: `${ELASTIC_IPS_PATH}/:allocationId`,
  elasticIp: (allocationId: string) => child(ELASTIC_IPS_PATH, allocationId),

  placementGroups: PLACEMENT_GROUPS_PATH,
  createPlacementGroup: `${PLACEMENT_GROUPS_PATH}/create`,

  keyPairs: KEY_PAIRS_PATH,
  createKeyPair: `${KEY_PAIRS_PATH}/create`,
  importKeyPair: `${KEY_PAIRS_PATH}/import`,

  networkInterfaces: NETWORK_INTERFACES_PATH,
  createNetworkInterface: `${NETWORK_INTERFACES_PATH}/create`,
  networkInterfacePattern: `${NETWORK_INTERFACES_PATH}/:networkInterfaceId`,
  networkInterface: (networkInterfaceId: string, tab?: NetworkInterfaceDetailTab) =>
    withQuery(child(NETWORK_INTERFACES_PATH, networkInterfaceId), { tab }),

  loadBalancers: LOAD_BALANCERS_PATH,
  /** "Compare and select load balancer", which leads to the four create forms. */
  createLoadBalancer: `${LOAD_BALANCERS_PATH}/create`,
  createApplicationLoadBalancer: `${LOAD_BALANCERS_PATH}/create/application`,
  createNetworkLoadBalancer: `${LOAD_BALANCERS_PATH}/create/network`,
  createGatewayLoadBalancer: `${LOAD_BALANCERS_PATH}/create/gateway`,
  createClassicLoadBalancer: `${LOAD_BALANCERS_PATH}/create/classic`,
  loadBalancerPattern: `${LOAD_BALANCERS_PATH}/:loadBalancerName`,
  /** Classic Load Balancers have no ARN and their own API, so their links add ?type=classic. */
  loadBalancer: (
    loadBalancerName: string,
    options: { classic?: boolean; listenerId?: string } = {},
  ) =>
    withQuery(child(LOAD_BALANCERS_PATH, loadBalancerName), {
      [LOAD_BALANCER_SEARCH_PARAMS.type]: options.classic ? CLASSIC_LOAD_BALANCER_TYPE : undefined,
      [LOAD_BALANCER_SEARCH_PARAMS.listener]: options.listenerId,
    }),

  targetGroups: TARGET_GROUPS_PATH,
  createTargetGroup: `${TARGET_GROUPS_PATH}/create`,
  targetGroupPattern: `${TARGET_GROUPS_PATH}/:targetGroupName`,
  targetGroup: (targetGroupName: string) => child(TARGET_GROUPS_PATH, targetGroupName),

  trustStores: TRUST_STORES_PATH,
  createTrustStore: `${TRUST_STORES_PATH}/create`,
  trustStorePattern: `${TRUST_STORES_PATH}/:trustStoreName`,
  trustStore: (trustStoreName: string) => child(TRUST_STORES_PATH, trustStoreName),

  autoScalingGroups: AUTO_SCALING_GROUPS_PATH,
  createAutoScalingGroup: `${AUTO_SCALING_GROUPS_PATH}/create`,
  autoScalingGroupPattern: `${AUTO_SCALING_GROUPS_PATH}/:autoScalingGroupName`,
  autoScalingGroup: (autoScalingGroupName: string) =>
    child(AUTO_SCALING_GROUPS_PATH, autoScalingGroupName),
};
