import type { Ec2Tag } from '../shared/ec2-shared-types';

/** Mirrors of the DTOs of /api/ec2/dedicated-hosts (apps/api/src/services/ec2/dedicated-hosts). */

export interface HostInstanceCapacity {
  instanceType: string;
  available: number;
  total: number;
}

export interface HostInstance {
  instanceId: string;
  instanceType: string | null;
}

export interface DedicatedHost {
  hostId: string;
  name: string | null;
  state: string | null;
  availabilityZone: string | null;
  availabilityZoneId: string | null;
  instanceFamily: string | null;
  /** null when the host takes every type of its family. */
  instanceType: string | null;
  autoPlacement: boolean;
  hostRecovery: boolean;
  hostMaintenance: boolean;
  amdSevSnp: boolean;
  hostReservationId: string | null;
  ownerId: string | null;
  allocationTime: string | null;
  releaseTime: string | null;
  physicalCores: number | null;
  sockets: number | null;
  totalVcpus: number | null;
  availableVcpus: number | null;
  capacity: HostInstanceCapacity[];
  instances: HostInstance[];
  tags: Ec2Tag[];
}

/** One instance type, or every type of a family. */
export type HostTypeInput = { instanceType: string } | { instanceFamily: string };

export type AllocateHostsInput = HostTypeInput & {
  availabilityZone: string;
  quantity: number;
  autoPlacement: boolean;
  hostRecovery: boolean;
  hostMaintenance: boolean;
  amdSevSnp: boolean;
  tags: Ec2Tag[];
};

export interface ModifyHostInput {
  autoPlacement?: boolean;
  hostRecovery?: boolean;
  hostMaintenance?: boolean;
  instanceType?: string;
  instanceFamily?: string;
}
