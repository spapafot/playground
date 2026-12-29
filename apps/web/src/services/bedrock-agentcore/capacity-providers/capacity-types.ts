export type OperatingSystem = 'LINUX_ARM64' | 'LINUX_X86_64';
export type VolumeType = 'gp3' | 'gp2' | 'io1' | 'io2' | 'st1' | 'sc1' | 'standard';

/** One row of the list, which tells no more. */
export interface CapacityProviderSummary {
  id: string;
  arn: string;
  name: string;
  status: string | null;
  updatedAt: string | null;
}

export type Monitoring = 'BASIC' | 'DETAILED';
export type ReservationPreference = 'open' | 'none' | 'capacity-reservations-only';

/** What the root volume and the persistent volumes have in common. */
export interface VolumeSettings {
  volumeType: VolumeType | null;
  iops: number | null;
  /** In MiB/s. */
  throughput: number | null;
  /** Null when it was left to the service. */
  encrypted: boolean | null;
  kmsKeyArn: string | null;
}

export interface RootVolume extends VolumeSettings {
  freeSpaceGiB: number | null;
}

export interface CapacityProviderVolume extends VolumeSettings {
  name: string;
  sizeGiB: number | null;
  snapshotId: string | null;
}

/** The launch settings without a field, by their name in the API. A duplicate gets them as they are. */
export interface OtherLaunchSettings extends Record<string, unknown> {
  cpuOptions?: { nestedVirtualization?: 'ENABLED' | 'DISABLED' };
}

export interface CapacityProvider extends CapacityProviderSummary {
  description: string | null;
  statusReason: string | null;
  createdAt: string | null;
  operatorRoleArn: string | null;
  operatingSystem: OperatingSystem | null;
  instanceTypes: string[];
  subnetIds: string[];
  securityGroupIds: string[];
  monitoring: Monitoring | null;
  keyPairName: string | null;
  instanceProfileArn: string | null;
  capacityReservation: {
    preference: ReservationPreference | null;
    id: string | null;
    resourceGroupArn: string | null;
  } | null;
  rootVolume: RootVolume | null;
  volumes: CapacityProviderVolume[];
  idleInstanceTimeoutSeconds: number | null;
  maxLifetimeSeconds: number | null;
  otherLaunchSettings: OtherLaunchSettings;
}

/** A version of an agent that runs on the capacity provider. */
export interface AttachedAgentVersion {
  agentId: string;
  version: string;
  status: string | null;
}

/** Everything that is left out gets the default of the service. */
export interface VolumeSettingsInput {
  volumeType: VolumeType;
  iops?: number;
  throughput?: number;
  encrypted?: boolean;
  kmsKeyArn?: string;
}

export interface CreateCapacityProviderInput {
  name: string;
  description?: string;
  operatorRoleArn: string;
  operatingSystem: OperatingSystem;
  instanceTypes: string[];
  subnetIds: string[];
  securityGroupIds: string[];
  monitoring?: Monitoring;
  keyPairName?: string;
  instanceProfileArn?: string;
  capacityReservation?: {
    preference?: ReservationPreference;
    id?: string;
    resourceGroupArn?: string;
  };
  rootVolume?: VolumeSettingsInput & { freeSpaceGiB?: number };
  volumes: (VolumeSettingsInput & { name: string; sizeGiB: number; snapshotId?: string })[];
  idleInstanceTimeoutSeconds?: number;
  maxLifetimeSeconds?: number;
  /** From the capacity provider that is duplicated. */
  otherLaunchSettings?: OtherLaunchSettings;
}

export interface UpdateCapacityProviderInput {
  description: string;
  loaded: { description: string | null };
}
