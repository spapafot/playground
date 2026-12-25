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

export interface CapacityProviderVolume {
  name: string;
  sizeGiB: number | null;
  volumeType: VolumeType | null;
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
  rootVolumeFreeSpaceGiB: number | null;
  volumes: CapacityProviderVolume[];
  idleInstanceTimeoutSeconds: number | null;
  maxLifetimeSeconds: number | null;
  /** The names of stored settings that have no field in Playground, such as "monitoring". */
  otherSettings: string[];
}

/** A version of an agent that runs on the capacity provider. */
export interface AttachedAgentVersion {
  agentId: string;
  version: string;
  status: string | null;
}

export interface CreateCapacityProviderInput {
  name: string;
  description?: string;
  operatorRoleArn: string;
  operatingSystem: OperatingSystem;
  instanceTypes: string[];
  subnetIds: string[];
  securityGroupIds: string[];
  /** Left out: the service's defaults. */
  rootVolumeFreeSpaceGiB?: number;
  volumes: { name: string; sizeGiB: number; volumeType: VolumeType }[];
  idleInstanceTimeoutSeconds?: number;
  maxLifetimeSeconds?: number;
  /** The capacity provider that is duplicated, whose other settings are copied too. */
  duplicateOf?: string;
}

export interface UpdateCapacityProviderInput {
  description: string;
  loaded: { description: string | null };
}
