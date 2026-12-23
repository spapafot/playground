import {
  EMPTY_DATE_TIME,
  isDateTimeComplete,
  isDateTimeEmpty,
  utcToIso,
  type DateTimeValue,
} from '../../../components/date-time-value';
import type { TagDraft } from '../../../utils/tags';
import type { ImageSummary } from '../images/images-types';
import type { LaunchTemplateData } from '../launch-templates/launch-templates-types';
import { toUserData, userDataError, type UserDataDraft } from '../launch/user-data';
import type { InstanceTypeSummary } from '../shared/ec2-shared-types';
import { wholeNumberError } from '../shared/whole-number';
import type {
  CreateSpotFleetInput,
  SpotAllocationStrategy,
  SpotPoolInput,
} from './spot-request-types';

export const MAX_FLEET_CAPACITY = 10_000;
/** What EC2 takes in one fleet. */
const MAX_POOLS = 300;
const PRICE_PATTERN = /^\d+(\.\d{1,6})?$/;

export type LaunchParametersMode = 'template' | 'manual';

export interface SpotFleetDraft extends UserDataDraft {
  mode: LaunchParametersMode;
  image: ImageSummary | null;
  keyName: string | null;
  ebsOptimized: boolean;
  detailedMonitoring: boolean;
  securityGroupIds: string[];
  /** null is the default role. */
  iamFleetRole: string | null;
  /** In UTC; empty for a request without an end. */
  validUntil: DateTimeValue;
  terminateOnExpiry: boolean;
  targetCapacity: string;
  /** Counts the capacity in vCPUs instead of instances. */
  inVcpus: boolean;
  maintain: boolean;
  limitsCost: boolean;
  maxTotalPrice: string;
  vpcId: string | null;
  /** Empty for "No preference". */
  subnetIds: string[];
  instanceTypes: string[];
  allocationStrategy: SpotAllocationStrategy;
  tags: TagDraft[];
}

export const EMPTY_SPOT_FLEET_DRAFT: SpotFleetDraft = {
  mode: 'manual',
  image: null,
  keyName: null,
  ebsOptimized: false,
  detailedMonitoring: false,
  securityGroupIds: [],
  userData: '',
  userDataEncoded: false,
  iamFleetRole: null,
  validUntil: EMPTY_DATE_TIME,
  terminateOnExpiry: false,
  targetCapacity: '1',
  inVcpus: false,
  maintain: false,
  limitsCost: false,
  maxTotalPrice: '',
  vpcId: null,
  subnetIds: [],
  instanceTypes: [],
  allocationStrategy: 'priceCapacityOptimized',
  tags: [],
};

/** What the draft needs from the lists of the page. */
export interface SpotFleetContext {
  template: { launchTemplateId: string; version: string; data: LaunchTemplateData } | null;
  types: readonly InstanceTypeSummary[];
  isDefaultVpc: boolean;
  now: Date;
}

export interface SpotFleetErrors {
  template?: string;
  image?: string;
  securityGroups?: string;
  userData?: string;
  validUntil?: string;
  targetCapacity?: string;
  maxTotalPrice?: string;
  subnets?: string;
  instanceTypes?: string;
}

/**
 * Every combination of a chosen type and subnet. A weight makes one instance count for its vCPUs;
 * EC2's own unit "vcpu" works only with attribute-based types, which the emulator does not have.
 */
export function toSpotPools(draft: SpotFleetDraft, context: SpotFleetContext): SpotPoolInput[] {
  const templateType = draft.mode === 'template' ? context.template?.data.instanceType : null;
  const weightedType = draft.inVcpus && templateType ? templateType : undefined;
  const types = draft.instanceTypes.length > 0 ? draft.instanceTypes : [weightedType];
  const subnetIds = draft.subnetIds.length > 0 ? draft.subnetIds : [undefined];
  return types.flatMap((instanceType) => {
    const vcpus = context.types.find((type) => type.instanceType === instanceType)?.vcpus;
    return subnetIds.map((subnetId) => ({
      instanceType,
      subnetId,
      weight: draft.inVcpus ? (vcpus ?? undefined) : undefined,
    }));
  });
}

function validUntilError(value: DateTimeValue, now: Date): string | undefined {
  if (isDateTimeEmpty(value)) return undefined;
  if (!isDateTimeComplete(value)) return 'Enter a date and a time, or leave both empty.';
  return new Date(utcToIso(value)) > now ? undefined : 'Enter a time in the future.';
}

function templateError({ template }: SpotFleetContext): string | undefined {
  if (!template) return 'Select a launch template and a version.';
  return template.data.imageId
    ? undefined
    : 'The version of the launch template has no AMI. Select another one.';
}

function instanceTypesError(draft: SpotFleetDraft, context: SpotFleetContext): string | undefined {
  const hasTemplateType = draft.mode === 'template' && context.template?.data.instanceType;
  if (draft.instanceTypes.length === 0 && !hasTemplateType) {
    return 'Select at least one instance type.';
  }
  const poolCount = toSpotPools(draft, context).length;
  return poolCount > MAX_POOLS
    ? `A fleet takes ${MAX_POOLS} combinations of an instance type and a subnet. You have ${poolCount}.`
    : undefined;
}

export function validateSpotFleet(
  draft: SpotFleetDraft,
  context: SpotFleetContext,
): SpotFleetErrors {
  const isManual = draft.mode === 'manual';
  const needsSubnet = isManual && !context.isDefaultVpc && draft.subnetIds.length === 0;
  const isPriceValid = PRICE_PATTERN.test(draft.maxTotalPrice) && Number(draft.maxTotalPrice) > 0;
  return {
    template: isManual ? undefined : templateError(context),
    image: isManual && !draft.image ? 'Select an AMI.' : undefined,
    securityGroups:
      isManual && draft.securityGroupIds.length === 0
        ? 'Select at least one security group.'
        : undefined,
    userData: isManual ? userDataError(draft) : undefined,
    validUntil: validUntilError(draft.validUntil, context.now),
    // Only a fleet that maintains its capacity can start empty and grow later
    targetCapacity:
      wholeNumberError(draft.targetCapacity, draft.maintain ? 0 : 1, MAX_FLEET_CAPACITY) ??
      undefined,
    maxTotalPrice:
      draft.limitsCost && !isPriceValid
        ? 'Enter a price in dollars above 0, such as 0.05.'
        : undefined,
    subnets: needsSubnet
      ? 'Select at least one Availability Zone. Only the default VPC has a default subnet.'
      : undefined,
    instanceTypes: instanceTypesError(draft, context),
  };
}

export function toSpotFleetInput(
  draft: SpotFleetDraft,
  context: SpotFleetContext,
): CreateSpotFleetInput {
  const { template } = context;
  return {
    ...(draft.mode === 'template'
      ? template && {
          launchTemplate: {
            launchTemplateId: template.launchTemplateId,
            version: template.version,
          },
        }
      : draft.image && {
          launchParameters: {
            imageId: draft.image.imageId,
            keyName: draft.keyName ?? undefined,
            securityGroupIds: draft.securityGroupIds,
            ebsOptimized: draft.ebsOptimized,
            detailedMonitoring: draft.detailedMonitoring,
            userData: toUserData(draft),
          },
        }),
    pools: toSpotPools(draft, context),
    targetCapacity: Number(draft.targetCapacity),
    maintain: draft.maintain,
    allocationStrategy: draft.allocationStrategy,
    iamFleetRole: draft.iamFleetRole ?? undefined,
    validUntil: isDateTimeEmpty(draft.validUntil) ? undefined : utcToIso(draft.validUntil),
    terminateOnExpiry: !isDateTimeEmpty(draft.validUntil) && draft.terminateOnExpiry,
    maxTotalPrice: draft.limitsCost ? draft.maxTotalPrice : undefined,
    tags: draft.tags.map((tag) => ({ key: tag.key.trim(), value: tag.value })),
  };
}
