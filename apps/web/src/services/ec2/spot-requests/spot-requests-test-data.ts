import type { SpotFleetSettings, SpotRequest } from './spot-request-types';

export const FLEET_ID = 'sfr-00000000-0000-0000-0000-00000000000a';
export const INSTANCE_REQUEST_ID = 'sir-0000000a';
export const FLEET_INSTANCE_ID = 'i-0000000000000000a';
export const FLEET_TEMPLATE_ID = 'lt-0000000000000000a';

export const FLEET_SETTINGS: SpotFleetSettings = {
  targetCapacity: 2,
  fulfilledCapacity: 2,
  allocationStrategy: 'priceCapacityOptimized',
  iamFleetRole: 'arn:aws:iam::000000000000:role/aws-ec2-spot-fleet-tagging-role',
  validFrom: null,
  validUntil: null,
  terminateOnExpiry: false,
  maxTotalPrice: null,
  excessCapacityTermination: 'default',
  launchTemplates: [{ launchTemplateId: FLEET_TEMPLATE_ID, version: '1' }],
  imageIds: [],
  subnetIds: [],
};

/** An active fleet that maintains two instances. */
export function createFleetRequest(
  overrides: Partial<SpotRequest> = {},
  settings: Partial<SpotFleetSettings> = {},
): SpotRequest {
  return {
    requestId: FLEET_ID,
    name: null,
    state: 'active',
    statusCode: 'fulfilled',
    statusMessage: null,
    instanceTypes: ['m5.large'],
    persistence: 'maintain',
    interruptionBehavior: 'terminate',
    createdTime: '2026-12-02T10:00:00.000Z',
    tags: [],
    fleet: { ...FLEET_SETTINGS, ...settings },
    instance: null,
    ...overrides,
  };
}

export function createInstanceRequest(overrides: Partial<SpotRequest> = {}): SpotRequest {
  return {
    requestId: INSTANCE_REQUEST_ID,
    name: null,
    state: 'active',
    statusCode: 'fulfilled',
    statusMessage: 'Your spot request is fulfilled.',
    instanceTypes: ['t3.micro'],
    persistence: 'one-time',
    interruptionBehavior: 'terminate',
    createdTime: '2026-12-01T10:00:00.000Z',
    tags: [],
    fleet: null,
    instance: {
      instanceId: FLEET_INSTANCE_ID,
      maxPrice: '0.0104',
      imageId: 'ami-0000000000000000a',
      availabilityZone: 'us-east-1a',
      platform: 'Linux/UNIX',
      validUntil: null,
    },
    ...overrides,
  };
}
