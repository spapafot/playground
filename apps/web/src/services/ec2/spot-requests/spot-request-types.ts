/** Mirrors of the DTOs of /api/ec2/spot-requests (apps/api/src/services/ec2/spot-requests). */
import type { Ec2Tag } from '../shared/ec2-shared-types';

export interface SpotFleetSettings {
  targetCapacity: number;
  fulfilledCapacity: number;
  allocationStrategy: string | null;
  iamFleetRole: string | null;
  validFrom: string | null;
  validUntil: string | null;
  terminateOnExpiry: boolean;
  maxTotalPrice: string | null;
  excessCapacityTermination: string | null;
  launchTemplates: Array<{ launchTemplateId: string; version: string | null }>;
  imageIds: string[];
  subnetIds: string[];
}

export interface SpotInstanceSettings {
  instanceId: string | null;
  maxPrice: string | null;
  imageId: string | null;
  availabilityZone: string | null;
  platform: string | null;
  validUntil: string | null;
}

/** A Spot Fleet request (`fleet` is set) or a Spot Instance request (`instance` is set). */
export interface SpotRequest {
  requestId: string;
  name: string | null;
  state: string | null;
  statusCode: string | null;
  statusMessage: string | null;
  instanceTypes: string[];
  /** maintain or request for a fleet, persistent or one-time for an instance. */
  persistence: string | null;
  interruptionBehavior: string | null;
  createdTime: string | null;
  tags: Ec2Tag[];
  fleet: SpotFleetSettings | null;
  instance: SpotInstanceSettings | null;
}

export interface SpotFleetInstance {
  instanceId: string;
  instanceType: string | null;
  spotRequestId: string | null;
  health: string | null;
}

export interface SpotFleetEvent {
  timestamp: string | null;
  eventType: string | null;
  eventSubType: string | null;
  description: string | null;
  instanceId: string | null;
}

export type SpotAllocationStrategy =
  'priceCapacityOptimized' | 'capacityOptimized' | 'lowestPrice' | 'diversified';

/** An instance type in a subnet. Without a value the launch template decides. */
export interface SpotPoolInput {
  instanceType?: string;
  subnetId?: string;
  /** How many units of the target capacity one instance counts for. */
  weight?: number;
}

export interface SpotLaunchParameters {
  imageId: string;
  keyName?: string;
  securityGroupIds: string[];
  ebsOptimized: boolean;
  detailedMonitoring: boolean;
  userData?: string;
}

export interface CreateSpotFleetInput {
  launchTemplate?: { launchTemplateId: string; version: string };
  launchParameters?: SpotLaunchParameters;
  pools: SpotPoolInput[];
  targetCapacity: number;
  maintain: boolean;
  allocationStrategy: SpotAllocationStrategy;
  /** Left out: the default role, made when it does not exist. */
  iamFleetRole?: string;
  validUntil?: string;
  terminateOnExpiry: boolean;
  maxTotalPrice?: string;
  tags: Ec2Tag[];
}

export interface CancelSpotRequestsInput {
  requestIds: string[];
  terminateInstances: boolean;
}

export interface SpotFleetRole {
  name: string;
  arn: string;
}

export type SpotPlatform = 'Linux/UNIX' | 'Windows';

export interface SpotPriceQuery {
  instanceType: string;
  platform: SpotPlatform;
  days: number;
}

export interface SpotPricePoint {
  availabilityZone: string;
  timestamp: string | null;
  price: number;
}

export interface PlacementScoreInput {
  targetCapacity: number;
  inVcpus: boolean;
  instanceTypes: string[];
  regions: string[];
  perZone: boolean;
}

export interface SpotPlacementScore {
  region: string;
  availabilityZoneId: string | null;
  score: number;
}
