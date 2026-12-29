import {
  DescribeInstanceCreditSpecificationsCommand,
  type EC2Client,
  GetPasswordDataCommand,
  ModifyInstanceAttributeCommand,
  ModifyInstanceCapacityReservationAttributesCommand,
  ModifyInstanceCpuOptionsCommand,
  ModifyInstanceCreditSpecificationCommand,
  ModifyInstanceMaintenanceOptionsCommand,
  ModifyInstanceNetworkPerformanceOptionsCommand,
  ModifyInstancePlacementCommand,
  ModifyPrivateDnsNameOptionsCommand,
} from '@aws-sdk/client-ec2';
import { toIsoTime } from '../ec2-mappers.js';
import { ec2Error } from '../security-groups/network-security-helpers.js';

const HTTP_BAD_REQUEST = 400;
/** The families that earn CPU credits: t2, t3, t3a and t4g, but not t1. */
const BURSTABLE_TYPE_PATTERN = /^t(?!1\.)\d/;

export const CPU_CREDITS = ['standard', 'unlimited'] as const;
export const MAINTENANCE_SETTINGS = ['default', 'disabled'] as const;
export const PLACEMENT_TENANCIES = ['default', 'dedicated', 'host'] as const;
export const PLACEMENT_AFFINITIES = ['default', 'host'] as const;
export const HOSTNAME_TYPES = ['ip-name', 'resource-name'] as const;
export const BANDWIDTH_WEIGHTINGS = ['default', 'vpc-1', 'ebs-1'] as const;
export const CAPACITY_RESERVATION_PREFERENCES = [
  'open',
  'capacity-reservations-only',
  'none',
] as const;

export type CpuCredits = (typeof CPU_CREDITS)[number];
type MaintenanceSetting = (typeof MAINTENANCE_SETTINGS)[number];

export interface MaintenanceOptionsInput {
  autoRecovery?: MaintenanceSetting;
  rebootMigration?: MaintenanceSetting;
}

/** EC2 keeps the tenancy or the placement group when it is left out. */
export interface PlacementInput {
  tenancy?: (typeof PLACEMENT_TENANCIES)[number];
  /** Null takes the instance out of its placement group. */
  placementGroupName?: string | null;
  /** Goes with its placement group: EC2 forgets it when the group is sent without it. */
  partitionNumber?: number;
  /** Only with the tenancy "host". */
  hostId?: string;
  affinity?: (typeof PLACEMENT_AFFINITIES)[number];
}

export interface HostnameOptionsInput {
  /** Changes only while the instance is stopped, so it is left out when it stays the same. */
  hostnameType?: (typeof HOSTNAME_TYPES)[number];
  resourceNameDnsARecord?: boolean;
  resourceNameDnsAaaaRecord?: boolean;
}

/** EC2 changes both together, on a stopped instance. */
export interface CpuOptionsInput {
  coreCount: number;
  threadsPerCore: number;
}

export type CapacityReservationInput =
  | { preference: (typeof CAPACITY_RESERVATION_PREFERENCES)[number] }
  | { capacityReservationId: string };

export interface PasswordData {
  /** Base64 text, encrypted with the key pair's public key; empty when there is no password. */
  encryptedPassword: string;
  timestamp: string | null;
}

/** "standard" or "unlimited", or null for a type without CPU credits. */
export async function describeCpuCredits(
  client: EC2Client,
  instanceId: string,
  instanceType: string | undefined,
): Promise<string | null> {
  // The emulator answers "standard" for the other types too
  if (!instanceType || !BURSTABLE_TYPE_PATTERN.test(instanceType)) return null;
  const response = await client.send(
    new DescribeInstanceCreditSpecificationsCommand({ InstanceIds: [instanceId] }),
  );
  return response.InstanceCreditSpecifications?.[0]?.CpuCredits ?? null;
}

/** The settings of one instance that the Actions menu changes, beyond the basic attributes. */
export function createInstanceSettingsService(getClient: () => EC2Client) {
  async function setStopProtection(instanceId: string, enabled: boolean): Promise<void> {
    await getClient().send(
      new ModifyInstanceAttributeCommand({
        InstanceId: instanceId,
        DisableApiStop: { Value: enabled },
      }),
    );
  }

  /** EC2 answers 200 and names the instances it refused, so a refusal becomes an error here. */
  async function setCpuCredits(instanceId: string, cpuCredits: CpuCredits): Promise<void> {
    const response = await getClient().send(
      new ModifyInstanceCreditSpecificationCommand({
        InstanceCreditSpecifications: [{ InstanceId: instanceId, CpuCredits: cpuCredits }],
      }),
    );
    const refusal = response.UnsuccessfulInstanceCreditSpecifications?.[0]?.Error;
    if (refusal) {
      throw ec2Error(
        refusal.Code ?? 'InstanceCreditSpecification.NotSupported',
        refusal.Message ?? 'The credit specification of this instance cannot be changed.',
        HTTP_BAD_REQUEST,
      );
    }
  }

  async function getPasswordData(instanceId: string): Promise<PasswordData> {
    const response = await getClient().send(new GetPasswordDataCommand({ InstanceId: instanceId }));
    return {
      encryptedPassword: (response.PasswordData ?? '').replace(/\s/g, ''),
      timestamp: toIsoTime(response.Timestamp),
    };
  }

  async function setMaintenanceOptions(
    instanceId: string,
    options: MaintenanceOptionsInput,
  ): Promise<void> {
    await getClient().send(
      new ModifyInstanceMaintenanceOptionsCommand({
        InstanceId: instanceId,
        AutoRecovery: options.autoRecovery,
        RebootMigration: options.rebootMigration,
      }),
    );
  }

  async function setPlacement(instanceId: string, placement: PlacementInput): Promise<void> {
    // EC2 refuses a request without a change
    if (Object.keys(placement).length === 0) return;
    await getClient().send(
      new ModifyInstancePlacementCommand({
        InstanceId: instanceId,
        Tenancy: placement.tenancy,
        // An empty name takes the instance out of its group
        GroupName: placement.placementGroupName === null ? '' : placement.placementGroupName,
        PartitionNumber: placement.partitionNumber,
        HostId: placement.hostId,
        Affinity: placement.affinity,
      }),
    );
  }

  async function setCapacityReservation(
    instanceId: string,
    setting: CapacityReservationInput,
  ): Promise<void> {
    await getClient().send(
      new ModifyInstanceCapacityReservationAttributesCommand({
        InstanceId: instanceId,
        CapacityReservationSpecification:
          'preference' in setting
            ? { CapacityReservationPreference: setting.preference }
            : {
                CapacityReservationTarget: {
                  CapacityReservationId: setting.capacityReservationId,
                },
              },
      }),
    );
  }

  /** Leaves nested virtualization out, which keeps its stored setting. */
  async function setCpuOptions(instanceId: string, options: CpuOptionsInput): Promise<void> {
    await getClient().send(
      new ModifyInstanceCpuOptionsCommand({
        InstanceId: instanceId,
        CoreCount: options.coreCount,
        ThreadsPerCore: options.threadsPerCore,
      }),
    );
  }

  async function setHostnameOptions(
    instanceId: string,
    options: HostnameOptionsInput,
  ): Promise<void> {
    await getClient().send(
      new ModifyPrivateDnsNameOptionsCommand({
        InstanceId: instanceId,
        PrivateDnsHostnameType: options.hostnameType,
        EnableResourceNameDnsARecord: options.resourceNameDnsARecord,
        EnableResourceNameDnsAAAARecord: options.resourceNameDnsAaaaRecord,
      }),
    );
  }

  async function setBandwidthWeighting(
    instanceId: string,
    bandwidthWeighting: (typeof BANDWIDTH_WEIGHTINGS)[number],
  ): Promise<void> {
    await getClient().send(
      new ModifyInstanceNetworkPerformanceOptionsCommand({
        InstanceId: instanceId,
        BandwidthWeighting: bandwidthWeighting,
      }),
    );
  }

  return {
    setStopProtection,
    setCpuCredits,
    getPasswordData,
    setMaintenanceOptions,
    setPlacement,
    setCapacityReservation,
    setCpuOptions,
    setHostnameOptions,
    setBandwidthWeighting,
  };
}
