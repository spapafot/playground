import { request } from '../../../api/client';
import { resourceApiPath } from '../lightsail-api';
import type { InstanceSummary, LightsailTagInput } from '../lightsail-types';
import type {
  AutoSnapshot,
  AutoSnapshotSetting,
  CreateInstancesInput,
  FirewallRule,
  FirewallRuleState,
  InstanceAccessInfo,
  InstanceAction,
  InstanceDetail,
  InstanceOperation,
  InstanceSnapshotSummary,
  KeyPairSummary,
  KeyPairWithPrivateKey,
  StaticIpSummary,
} from './instances-types';

const BASE = '/lightsail';

function instancePath(name: string, suffix = ''): string {
  return `${resourceApiPath('instances', name)}${suffix}`;
}

/** Instances, key pairs, static IPs and instance snapshots (the list itself is lightsailApi's). */
export const instancesApi = {
  getInstance: async (name: string): Promise<InstanceDetail> =>
    (await request<{ instance: InstanceDetail }>(instancePath(name))).instance,
  createInstances: async (input: CreateInstancesInput): Promise<InstanceSummary[]> =>
    (
      await request<{ instances: InstanceSummary[] }>(`${BASE}/instances`, {
        method: 'POST',
        body: input,
      })
    ).instances,
  deleteInstance: async (name: string): Promise<void> => {
    // Without the flag, Lightsail refuses to delete an instance that has automatic snapshots on
    await request<void>(instancePath(name, '?forceDeleteAddOns=true'), { method: 'DELETE' });
  },
  runAction: async ({ name, action }: { name: string; action: InstanceAction }): Promise<void> => {
    await request<void>(instancePath(name, `/${action}`), { method: 'POST' });
  },
  getAccessDetails: async (name: string): Promise<InstanceAccessInfo> =>
    (await request<{ accessDetails: InstanceAccessInfo }>(instancePath(name, '/access-details')))
      .accessDetails,
  getPorts: async (name: string): Promise<FirewallRuleState[]> =>
    (await request<{ ports: FirewallRuleState[] }>(instancePath(name, '/ports'))).ports,
  putPorts: async ({ name, ports }: { name: string; ports: FirewallRule[] }): Promise<void> => {
    await request<void>(instancePath(name, '/ports'), { method: 'PUT', body: { ports } });
  },
  listOperations: async (name: string): Promise<InstanceOperation[]> =>
    (await request<{ operations: InstanceOperation[] }>(instancePath(name, '/operations')))
      .operations,
  listAutoSnapshots: async (name: string): Promise<AutoSnapshot[]> =>
    (await request<{ autoSnapshots: AutoSnapshot[] }>(instancePath(name, '/auto-snapshots')))
      .autoSnapshots,
  setAutoSnapshot: async ({
    name,
    setting,
  }: {
    name: string;
    setting: AutoSnapshotSetting;
  }): Promise<void> => {
    await request<void>(instancePath(name, '/auto-snapshot'), { method: 'PUT', body: setting });
  },

  listKeyPairs: async (): Promise<KeyPairSummary[]> =>
    (await request<{ keyPairs: KeyPairSummary[] }>(`${BASE}/key-pairs`)).keyPairs,
  createKeyPair: async (keyPairName: string): Promise<KeyPairWithPrivateKey> =>
    request<KeyPairWithPrivateKey>(`${BASE}/key-pairs`, {
      method: 'POST',
      body: { keyPairName },
    }),
  importKeyPair: async ({
    keyPairName,
    publicKey,
  }: {
    keyPairName: string;
    publicKey: string;
  }): Promise<KeyPairSummary> =>
    (
      await request<{ keyPair: KeyPairSummary }>(`${BASE}/key-pairs/import`, {
        method: 'POST',
        body: { keyPairName, publicKey },
      })
    ).keyPair,
  downloadDefaultKeyPair: async (): Promise<KeyPairWithPrivateKey> =>
    request<KeyPairWithPrivateKey>(`${BASE}/key-pairs/default`, { method: 'POST' }),
  deleteKeyPair: async (name: string): Promise<void> => {
    await request<void>(resourceApiPath('key-pairs', name), { method: 'DELETE' });
  },

  listStaticIps: async (): Promise<StaticIpSummary[]> =>
    (await request<{ staticIps: StaticIpSummary[] }>(`${BASE}/static-ips`)).staticIps,
  allocateStaticIp: async (staticIpName: string): Promise<StaticIpSummary> =>
    (
      await request<{ staticIp: StaticIpSummary }>(`${BASE}/static-ips`, {
        method: 'POST',
        body: { staticIpName },
      })
    ).staticIp,
  attachStaticIp: async ({
    staticIpName,
    instanceName,
  }: {
    staticIpName: string;
    instanceName: string;
  }): Promise<void> => {
    await request<void>(`${resourceApiPath('static-ips', staticIpName)}/attach`, {
      method: 'POST',
      body: { instanceName },
    });
  },
  detachStaticIp: async (staticIpName: string): Promise<void> => {
    await request<void>(`${resourceApiPath('static-ips', staticIpName)}/detach`, {
      method: 'POST',
    });
  },

  listInstanceSnapshots: async (): Promise<InstanceSnapshotSummary[]> =>
    (await request<{ instanceSnapshots: InstanceSnapshotSummary[] }>(`${BASE}/instance-snapshots`))
      .instanceSnapshots,
  getInstanceSnapshot: async (name: string): Promise<InstanceSnapshotSummary> =>
    (
      await request<{ instanceSnapshot: InstanceSnapshotSummary }>(
        resourceApiPath('instance-snapshots', name),
      )
    ).instanceSnapshot,
  createInstanceSnapshot: async ({
    instanceName,
    snapshotName,
    tags = [],
  }: {
    instanceName: string;
    snapshotName: string;
    tags?: LightsailTagInput[];
  }): Promise<InstanceSnapshotSummary> =>
    (
      await request<{ instanceSnapshot: InstanceSnapshotSummary }>(
        instancePath(instanceName, '/snapshots'),
        { method: 'POST', body: { snapshotName, tags } },
      )
    ).instanceSnapshot,
  deleteInstanceSnapshot: async (name: string): Promise<void> => {
    await request<void>(resourceApiPath('instance-snapshots', name), { method: 'DELETE' });
  },
};
