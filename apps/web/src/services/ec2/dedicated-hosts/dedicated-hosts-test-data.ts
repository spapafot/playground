import type { DedicatedHost } from './dedicated-host-types';

export const HOST_ID = 'h-0000000000000000a';

export function createHost(overrides: Partial<DedicatedHost> = {}): DedicatedHost {
  return {
    hostId: HOST_ID,
    name: 'licences',
    state: 'available',
    availabilityZone: 'us-east-1a',
    availabilityZoneId: 'use1-az1',
    instanceFamily: 'm5',
    instanceType: 'm5.large',
    autoPlacement: false,
    hostRecovery: false,
    hostMaintenance: true,
    amdSevSnp: false,
    hostReservationId: null,
    ownerId: '000000000000',
    allocationTime: '2026-12-01T10:00:00.000Z',
    releaseTime: null,
    physicalCores: 48,
    sockets: 2,
    totalVcpus: 96,
    availableVcpus: 96,
    capacity: [{ instanceType: 'm5.large', available: 48, total: 48 }],
    instances: [],
    tags: [{ key: 'Name', value: 'licences' }],
    ...overrides,
  };
}
