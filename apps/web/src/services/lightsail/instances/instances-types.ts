// DTOs of apps/api/src/services/lightsail/instances (instances, key pairs, static IPs and
// instance snapshots). InstanceSummary is shared and lives in lightsail-types.ts.
import type {
  InstanceSummary,
  LightsailLocation,
  LightsailTag,
  LightsailTagInput,
} from '../lightsail-types';

/** tcp, udp, all, icmp, icmpv6. */
export type FirewallProtocol = 'tcp' | 'udp' | 'all' | 'icmp' | 'icmpv6';

/**
 * One firewall rule. tcp and udp hold a port range; icmp holds the ICMP type in fromPort and the
 * code in toPort (-1 for all); "all" opens every protocol and port.
 */
export interface FirewallRule {
  protocol: FirewallProtocol;
  fromPort: number;
  toPort: number;
  cidrs: string[];
  ipv6Cidrs: string[];
  /** "lightsail-connect" (the console's browser SSH); kept so a save does not drop it. */
  cidrListAliases: string[];
}

/** Every rule after an edit, and the rules that the edit started from. */
export interface FirewallEdit {
  name: string;
  ports: FirewallRule[];
  loaded: FirewallRule[];
}

export interface FirewallRuleState extends FirewallRule {
  state: string | null;
}

export interface InstanceAddOn {
  name: string;
  status: string | null;
  snapshotTimeOfDay: string | null;
  nextSnapshotTimeOfDay: string | null;
}

export interface InstanceDisk {
  name: string | null;
  path: string | null;
  sizeInGb: number | null;
  iops: number | null;
  isSystemDisk: boolean;
  state: string | null;
}

export interface InstanceDetail extends InstanceSummary {
  supportCode: string | null;
  ipAddressType: string | null;
  ports: FirewallRule[];
  addOns: InstanceAddOn[];
  monthlyTransferInGb: number | null;
  disks: InstanceDisk[];
}

export interface HostKeyFingerprint {
  algorithm: string | null;
  fingerprintSha1: string | null;
  fingerprintSha256: string | null;
}

export interface InstanceAccessInfo {
  instanceName: string;
  protocol: string | null;
  ipAddress: string | null;
  ipv6Addresses: string[];
  username: string | null;
  hostKeys: HostKeyFingerprint[];
}

export interface InstanceOperation {
  id: string;
  operationType: string | null;
  status: string | null;
  createdAt: string | null;
  statusChangedAt: string | null;
  isTerminal: boolean;
  errorCode: string | null;
  errorDetails: string | null;
}

export interface AutoSnapshot {
  date: string;
  createdAt: string | null;
  status: string | null;
  fromAttachedDisks: { path: string | null; sizeInGb: number | null }[];
}

export interface CreateInstancesInput {
  instanceNames: string[];
  availabilityZone: string;
  bundleId: string;
  blueprintId?: string;
  instanceSnapshotName?: string;
  keyPairName?: string;
  userData?: string;
  tags: LightsailTagInput[];
  automaticSnapshots: boolean;
  snapshotTimeOfDay?: string;
}

export type InstanceAction = 'start' | 'stop' | 'reboot';

export interface AutoSnapshotSetting {
  enabled: boolean;
  snapshotTimeOfDay?: string;
}

export interface KeyPairSummary {
  name: string;
  arn: string | null;
  createdAt: string | null;
  fingerprint: string | null;
  isDefault: boolean;
  tags: LightsailTag[];
}

export interface KeyPairWithPrivateKey {
  keyPair: KeyPairSummary;
  /** PEM text, downloaded once as <name>.pem. */
  privateKey: string;
}

export interface StaticIpSummary {
  name: string;
  arn: string | null;
  createdAt: string | null;
  location: LightsailLocation;
  ipAddress: string | null;
  isAttached: boolean;
  attachedTo: string | null;
}

export interface InstanceSnapshotSummary {
  name: string;
  arn: string | null;
  createdAt: string | null;
  location: LightsailLocation;
  /** pending, available, error. */
  state: string;
  progress: string | null;
  sizeInGb: number | null;
  fromInstanceName: string | null;
  fromBlueprintId: string | null;
  fromBundleId: string | null;
  isFromAutoSnapshot: boolean;
  fromAttachedDisks: { name: string | null; path: string | null; sizeInGb: number | null }[];
  tags: LightsailTag[];
}
