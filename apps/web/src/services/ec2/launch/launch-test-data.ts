import type { MockApiResponse, MockApiRequest } from '../../../test/test-utils';
import { createInstanceType, instanceTypesBody } from '../instances/instances-test-data';
import type {
  LaunchTemplateData,
  LaunchTemplateDetail,
  LaunchTemplateNetworkInterface,
} from '../launch-templates/launch-templates-types';
import type { NetworkInterfaceSummary } from '../network-interfaces/network-interface-types';
import { createNetworkInterface } from '../network-interfaces/network-interfaces-test-data';
import type { SubnetSummary } from '../shared/ec2-shared-types';
import { armImage, image, windowsImage } from '../volumes/ebs-test-data';

export const VPC_ID = 'vpc-00000000000000001';
export const SUBNET_A = 'subnet-00000000000000007';
export const SUBNET_C = 'subnet-0000000000000000b';
export const DEFAULT_GROUP_ID = 'sg-0000000000000000d';
export const TEMPLATE_ID = 'lt-00000000000000118';
export const AL2023_TITLE = 'al2023-ami-2023.8.20251104.0-kernel-6.18';

export const launchApiUrls = {
  launch: '/api/ec2/launch',
  preview: '/api/ec2/launch/preview',
  instanceData: (instanceId: string) => `/api/ec2/launch/instance-data/${instanceId}`,
  templates: '/api/ec2/launch-templates',
  template: (launchTemplateId: string) => `/api/ec2/launch-templates/${launchTemplateId}`,
  versions: (launchTemplateId: string) => `/api/ec2/launch-templates/${launchTemplateId}/versions`,
};

function subnet(subnetId: string, availabilityZone: string): SubnetSummary {
  return {
    subnetId,
    name: null,
    vpcId: VPC_ID,
    availabilityZone,
    availabilityZoneId: null,
    cidrBlock: '172.31.0.0/20',
    availableIpAddressCount: 4091,
    defaultForAz: true,
    mapPublicIpOnLaunch: true,
    state: 'available',
  };
}

export const SUBNETS = [subnet(SUBNET_A, 'us-east-1a'), subnet(SUBNET_C, 'us-east-1c')];

/** A network interface of a template that sets nothing. */
export function emptyTemplateInterface(
  overrides: Partial<LaunchTemplateNetworkInterface> = {},
): LaunchTemplateNetworkInterface {
  return {
    deviceIndex: 0,
    networkInterfaceId: null,
    subnetId: null,
    groupIds: [],
    associatePublicIpAddress: null,
    deleteOnTermination: null,
    description: null,
    interfaceType: null,
    privateIpAddress: null,
    secondaryPrivateIpAddressCount: null,
    enaExpress: null,
    enaExpressUdp: null,
    enaQueueCount: null,
    listedAddresses: [],
    otherSettings: [],
    ...overrides,
  };
}

export function emptyTemplateData(overrides: Partial<LaunchTemplateData> = {}): LaunchTemplateData {
  return {
    imageId: null,
    instanceType: null,
    keyName: null,
    securityGroupIds: [],
    securityGroupNames: [],
    subnetId: null,
    associatePublicIpAddress: null,
    availabilityZone: null,
    placementGroupName: null,
    tenancy: null,
    hostId: null,
    networkInterfaces: [],
    blockDevices: [],
    tagSpecifications: [],
    iamInstanceProfileArn: null,
    iamInstanceProfileName: null,
    shutdownBehavior: null,
    hibernation: null,
    terminationProtection: null,
    stopProtection: null,
    monitoring: null,
    ebsOptimized: null,
    creditSpecification: null,
    hostnameOptions: null,
    autoRecovery: null,
    bandwidthWeighting: null,
    nitroEnclave: null,
    cpuOptions: null,
    instanceMarketType: null,
    spotOptions: null,
    capacityReservationPreference: null,
    capacityReservationId: null,
    metadataOptions: null,
    userData: null,
    otherSettings: [],
    ...overrides,
  };
}

export function launchTemplate(data: LaunchTemplateData): LaunchTemplateDetail {
  return {
    launchTemplateId: TEMPLATE_ID,
    launchTemplateName: 'web-servers',
    defaultVersionNumber: 1,
    latestVersionNumber: 1,
    createTime: '2026-11-15T10:00:00.000Z',
    createdBy: 'arn:aws:iam::000000000000:root',
    tags: [],
    versions: [
      {
        launchTemplateId: TEMPLATE_ID,
        launchTemplateName: 'web-servers',
        versionNumber: 1,
        versionDescription: 'web',
        defaultVersion: true,
        createTime: '2026-11-15T10:00:00.000Z',
        createdBy: 'arn:aws:iam::000000000000:root',
        data,
      },
    ],
  };
}

/** A network interface that is not attached, so a launch can use it. */
export const AVAILABLE_INTERFACE: NetworkInterfaceSummary = createNetworkInterface({
  name: 'spare',
  description: 'Spare interface',
  subnetId: null,
  vpcId: VPC_ID,
  privateIpAddress: '172.31.0.9',
});

type Route = MockApiResponse | ((request: MockApiRequest) => MockApiResponse);

/** The lookups every launch form makes, plus the given routes. */
export function launchFormRoutes(routes: Record<string, Route> = {}): Record<string, Route> {
  const groups = {
    body: {
      securityGroups: [
        {
          groupId: DEFAULT_GROUP_ID,
          groupName: 'default',
          description: 'default VPC security group',
          vpcId: VPC_ID,
        },
        {
          groupId: 'sg-00000000000000020',
          groupName: 'launch-wizard-1',
          description: 'old',
          vpcId: VPC_ID,
        },
      ],
    },
  };
  return {
    '/api/ec2/images?scope=public': { body: { images: [image(), armImage(), windowsImage()] } },
    '/api/ec2/instance-types': {
      body: instanceTypesBody([
        createInstanceType('t3.micro', { freeTierEligible: true }),
        createInstanceType('t3.small'),
        createInstanceType('t4g.micro', { architecture: 'arm64' }),
        createInstanceType('t4g.small', { architecture: 'arm64' }),
        createInstanceType('m5.large', {
          details: {
            ...createInstanceType('m5.large').details,
            burstablePerformanceSupport: false,
          },
        }),
      ]),
    },
    '/api/ec2/key-pairs': {
      body: {
        keyPairs: [
          {
            keyPairId: 'key-0a',
            keyName: 'deploy',
            keyType: 'rsa',
            keyFingerprint: null,
            createTime: null,
            tags: [],
          },
          // The key of the instance that "Launch more like this" copies
          {
            keyPairId: 'key-0b',
            keyName: 'my-key',
            keyType: 'ed25519',
            keyFingerprint: null,
            createTime: null,
            tags: [],
          },
        ],
      },
    },
    '/api/ec2/network/vpcs': {
      body: {
        vpcs: [
          {
            vpcId: VPC_ID,
            name: null,
            cidrBlock: '172.31.0.0/16',
            isDefault: true,
            state: 'available',
          },
        ],
      },
    },
    '/api/ec2/network-interfaces': { body: { networkInterfaces: [AVAILABLE_INTERFACE] } },
    '/api/ec2/network/subnets': { body: { subnets: SUBNETS } },
    [`/api/ec2/network/subnets?vpcId=${VPC_ID}`]: { body: { subnets: SUBNETS } },
    '/api/ec2/network/security-groups': groups,
    [`/api/ec2/network/security-groups?vpcId=${VPC_ID}`]: groups,
    '/api/ec2/network/availability-zones': {
      body: {
        availabilityZones: ['us-east-1a', 'us-east-1b', 'us-east-1c'].map((zoneName) => ({
          zoneName,
          zoneId: null,
          zoneType: 'availability-zone',
          state: 'available',
          regionName: 'us-east-1',
        })),
      },
    },
    '/api/ec2/instances/instance-profiles': { body: { instanceProfiles: [] } },
    '/api/ec2/placement-groups': { body: { placementGroups: [] } },
    [launchApiUrls.templates]: { body: { launchTemplates: [] } },
    ...routes,
  };
}

export const LAUNCH_RESULT = {
  launch: {
    instanceIds: ['i-0000000000000002b'],
    securityGroupId: 'sg-00000000000000120',
    steps: [
      { name: 'Initializing requests', status: 'succeeded' },
      { name: 'Creating security groups', status: 'succeeded' },
      { name: 'Creating security group rules', status: 'succeeded' },
      { name: 'Launch initiation', status: 'succeeded' },
    ],
  },
};
