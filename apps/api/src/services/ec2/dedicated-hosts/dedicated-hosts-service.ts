import {
  AllocateHostsCommand,
  type AutoPlacement,
  type EC2Client,
  type Host,
  ModifyHostsCommand,
  paginateDescribeHosts,
  ReleaseHostsCommand,
  type UnsuccessfulItem,
} from '@aws-sdk/client-ec2';
import { type Ec2Tag, nameFromTags, toIsoTime, toTags } from '../ec2-mappers.js';
import { ec2Error, toTagSpecifications } from '../security-groups/network-security-helpers.js';

const HTTP_BAD_REQUEST = 400;
const ON = 'on';
const AMD_SEV_SNP_ENABLED = 'enabled';
/** ModifyHosts and ReleaseHosts prefix the codes in their list of failures. */
const CLIENT_FAULT_PREFIX = 'Client.';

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

export function toDedicatedHost(host: Host): DedicatedHost {
  const properties = host.HostProperties;
  return {
    hostId: host.HostId ?? '',
    name: nameFromTags(host.Tags),
    state: host.State ?? null,
    availabilityZone: host.AvailabilityZone ?? null,
    availabilityZoneId: host.AvailabilityZoneId ?? null,
    instanceFamily: properties?.InstanceFamily ?? null,
    instanceType: properties?.InstanceType ?? null,
    autoPlacement: host.AutoPlacement === ON,
    hostRecovery: host.HostRecovery === ON,
    hostMaintenance: host.HostMaintenance === ON,
    amdSevSnp: host.CpuOptions?.AmdSevSnp === AMD_SEV_SNP_ENABLED,
    hostReservationId: host.HostReservationId ?? null,
    ownerId: host.OwnerId ?? null,
    allocationTime: toIsoTime(host.AllocationTime),
    releaseTime: toIsoTime(host.ReleaseTime),
    physicalCores: properties?.Cores ?? null,
    sockets: properties?.Sockets ?? null,
    totalVcpus: properties?.TotalVCpus ?? null,
    availableVcpus: host.AvailableCapacity?.AvailableVCpus ?? null,
    capacity: (host.AvailableCapacity?.AvailableInstanceCapacity ?? []).map((capacity) => ({
      instanceType: capacity.InstanceType ?? '',
      available: capacity.AvailableCapacity ?? 0,
      total: capacity.TotalCapacity ?? 0,
    })),
    instances: (host.Instances ?? []).map((instance) => ({
      instanceId: instance.InstanceId ?? '',
      instanceType: instance.InstanceType ?? null,
    })),
    tags: toTags(host.Tags),
  };
}

function onOff(value: boolean): AutoPlacement {
  return value ? 'on' : 'off';
}

function optionalOnOff(value: boolean | undefined): AutoPlacement | undefined {
  return value === undefined ? undefined : onOff(value);
}

/** Both calls answer 200 and list the hosts they could not change, so a failure is raised here. */
function throwIfUnsuccessful(items: readonly UnsuccessfulItem[] | undefined): void {
  const failure = items?.[0]?.Error;
  if (!failure) return;
  throw ec2Error(
    (failure.Code ?? 'InvalidRequest').replace(CLIENT_FAULT_PREFIX, ''),
    failure.Message ?? 'The Dedicated Host could not be changed.',
    HTTP_BAD_REQUEST,
  );
}

export function createDedicatedHostsService(getClient: () => EC2Client) {
  async function listHosts(): Promise<DedicatedHost[]> {
    const hosts: DedicatedHost[] = [];
    for await (const page of paginateDescribeHosts({ client: getClient() }, {})) {
      hosts.push(...(page.Hosts ?? []).map(toDedicatedHost));
    }
    return hosts;
  }

  return {
    listHosts,

    async getHost(hostId: string): Promise<DedicatedHost> {
      // Asked for by ID, EC2 calls a missing host malformed, which reads like a wrong request
      const host = (await listHosts()).find((item) => item.hostId === hostId);
      if (!host) {
        throw ec2Error(
          'InvalidHostID.NotFound',
          `The Dedicated Host ${hostId} does not exist.`,
          HTTP_BAD_REQUEST,
        );
      }
      return host;
    },

    async allocateHosts(input: AllocateHostsInput): Promise<string[]> {
      const response = await getClient().send(
        new AllocateHostsCommand({
          ...('instanceType' in input
            ? { InstanceType: input.instanceType }
            : { InstanceFamily: input.instanceFamily }),
          AvailabilityZone: input.availabilityZone,
          Quantity: input.quantity,
          AutoPlacement: onOff(input.autoPlacement),
          HostRecovery: onOff(input.hostRecovery),
          HostMaintenance: onOff(input.hostMaintenance),
          CpuOptions: input.amdSevSnp ? { AmdSevSnp: AMD_SEV_SNP_ENABLED } : undefined,
          TagSpecifications: toTagSpecifications('dedicated-host', input.tags),
        }),
      );
      return response.HostIds ?? [];
    },

    async modifyHost(hostId: string, input: ModifyHostInput): Promise<void> {
      const response = await getClient().send(
        new ModifyHostsCommand({
          HostIds: [hostId],
          AutoPlacement: optionalOnOff(input.autoPlacement),
          HostRecovery: optionalOnOff(input.hostRecovery),
          HostMaintenance: optionalOnOff(input.hostMaintenance),
          InstanceType: input.instanceType,
          InstanceFamily: input.instanceFamily,
        }),
      );
      throwIfUnsuccessful(response.Unsuccessful);
    },

    async releaseHost(hostId: string): Promise<void> {
      const response = await getClient().send(new ReleaseHostsCommand({ HostIds: [hostId] }));
      throwIfUnsuccessful(response.Unsuccessful);
    },
  };
}
