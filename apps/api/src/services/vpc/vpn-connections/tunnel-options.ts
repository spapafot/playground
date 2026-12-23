import type {
  ModifyVpnTunnelOptionsSpecification,
  TunnelOption,
  VgwTelemetry,
  VpnTunnelOptionsSpecification,
} from '@aws-sdk/client-ec2';
import { toIsoTime } from '../../ec2/ec2-mappers.js';

export type InsideIpVersion = 'ipv4' | 'ipv6';

/** The options of one tunnel. EC2 picks every value that is left out. */
export interface TunnelSettings {
  /** The block of the addresses inside the tunnel, of the connection's inside IP version. */
  insideCidr?: string;
  preSharedKey?: string;
  phase1EncryptionAlgorithms?: string[];
  phase2EncryptionAlgorithms?: string[];
  phase1IntegrityAlgorithms?: string[];
  phase2IntegrityAlgorithms?: string[];
  phase1DhGroupNumbers?: number[];
  phase2DhGroupNumbers?: number[];
  ikeVersions?: string[];
  phase1LifetimeSeconds?: number;
  phase2LifetimeSeconds?: number;
  rekeyMarginTimeSeconds?: number;
  rekeyFuzzPercentage?: number;
  replayWindowSize?: number;
  dpdTimeoutSeconds?: number;
  dpdTimeoutAction?: string;
  startupAction?: string;
  enableLifecycleControl?: boolean;
}

export interface VpnTunnel {
  outsideIpAddress: string;
  settings: TunnelSettings;
  /** "UP" or "DOWN". */
  status: string | null;
  statusMessage: string | null;
  lastStatusChange: string | null;
  /** The certificate of the AWS side, when the customer gateway has one too. */
  certificateArn: string | null;
  acceptedRouteCount: number;
}

type ListValue<Value> = { Value?: Value };

function toValues<Value>(items: ReadonlyArray<ListValue<Value>> | undefined): Value[] | undefined {
  return items?.flatMap(({ Value: value }) => (value === undefined ? [] : [value]));
}

function toListValues<Value>(
  values: readonly Value[] | undefined,
): Array<{ Value: Value }> | undefined {
  return values?.map((value) => ({ Value: value }));
}

export function toTunnelSettings(tunnel: TunnelOption): TunnelSettings {
  return {
    insideCidr: tunnel.TunnelInsideCidr ?? tunnel.TunnelInsideIpv6Cidr,
    preSharedKey: tunnel.PreSharedKey,
    phase1EncryptionAlgorithms: toValues(tunnel.Phase1EncryptionAlgorithms),
    phase2EncryptionAlgorithms: toValues(tunnel.Phase2EncryptionAlgorithms),
    phase1IntegrityAlgorithms: toValues(tunnel.Phase1IntegrityAlgorithms),
    phase2IntegrityAlgorithms: toValues(tunnel.Phase2IntegrityAlgorithms),
    phase1DhGroupNumbers: toValues(tunnel.Phase1DHGroupNumbers),
    phase2DhGroupNumbers: toValues(tunnel.Phase2DHGroupNumbers),
    ikeVersions: toValues(tunnel.IkeVersions),
    phase1LifetimeSeconds: tunnel.Phase1LifetimeSeconds,
    phase2LifetimeSeconds: tunnel.Phase2LifetimeSeconds,
    rekeyMarginTimeSeconds: tunnel.RekeyMarginTimeSeconds,
    rekeyFuzzPercentage: tunnel.RekeyFuzzPercentage,
    replayWindowSize: tunnel.ReplayWindowSize,
    dpdTimeoutSeconds: tunnel.DpdTimeoutSeconds,
    dpdTimeoutAction: tunnel.DpdTimeoutAction,
    startupAction: tunnel.StartupAction,
    enableLifecycleControl: tunnel.EnableTunnelLifecycleControl,
  };
}

export function toVpnTunnel(tunnel: TunnelOption, telemetry: readonly VgwTelemetry[]): VpnTunnel {
  const status = telemetry.find(
    ({ OutsideIpAddress }) => OutsideIpAddress === tunnel.OutsideIpAddress,
  );
  return {
    outsideIpAddress: tunnel.OutsideIpAddress ?? '',
    settings: toTunnelSettings(tunnel),
    status: status?.Status ?? null,
    statusMessage: status?.StatusMessage ?? null,
    lastStatusChange: toIsoTime(status?.LastStatusChange),
    certificateArn: status?.CertificateArn ?? null,
    acceptedRouteCount: status?.AcceptedRouteCount ?? 0,
  };
}

export function toTunnelSpecification(
  settings: TunnelSettings,
  insideIpVersion: InsideIpVersion,
): VpnTunnelOptionsSpecification & ModifyVpnTunnelOptionsSpecification {
  return {
    TunnelInsideCidr: insideIpVersion === 'ipv4' ? settings.insideCidr : undefined,
    TunnelInsideIpv6Cidr: insideIpVersion === 'ipv6' ? settings.insideCidr : undefined,
    PreSharedKey: settings.preSharedKey,
    Phase1EncryptionAlgorithms: toListValues(settings.phase1EncryptionAlgorithms),
    Phase2EncryptionAlgorithms: toListValues(settings.phase2EncryptionAlgorithms),
    Phase1IntegrityAlgorithms: toListValues(settings.phase1IntegrityAlgorithms),
    Phase2IntegrityAlgorithms: toListValues(settings.phase2IntegrityAlgorithms),
    Phase1DHGroupNumbers: toListValues(settings.phase1DhGroupNumbers),
    Phase2DHGroupNumbers: toListValues(settings.phase2DhGroupNumbers),
    IKEVersions: toListValues(settings.ikeVersions),
    Phase1LifetimeSeconds: settings.phase1LifetimeSeconds,
    Phase2LifetimeSeconds: settings.phase2LifetimeSeconds,
    RekeyMarginTimeSeconds: settings.rekeyMarginTimeSeconds,
    RekeyFuzzPercentage: settings.rekeyFuzzPercentage,
    ReplayWindowSize: settings.replayWindowSize,
    DPDTimeoutSeconds: settings.dpdTimeoutSeconds,
    DPDTimeoutAction: settings.dpdTimeoutAction,
    StartupAction: settings.startupAction,
    EnableTunnelLifecycleControl: settings.enableLifecycleControl,
  };
}
