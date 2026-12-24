import type {
  CloudWatchLogOptionsSpecification,
  ModifyVpnTunnelOptionsSpecification,
  TunnelOption,
  VgwTelemetry,
  VpnTunnelOptionsSpecification,
} from '@aws-sdk/client-ec2';
import { toIsoTime } from '../../ec2/ec2-mappers.js';
import { completeChange } from '../stale-edits.js';

export type InsideIpVersion = 'ipv4' | 'ipv6';

/** A log of the tunnel in CloudWatch Logs. */
export interface TunnelLog {
  logGroupArn: string;
  outputFormat: string;
}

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
  /** What happens to the tunnel; null turns the log off. */
  activityLog?: TunnelLog | null;
  /** The BGP session and its routes; null turns the log off. */
  bgpLog?: TunnelLog | null;
}

type TunnelLogKey = 'activityLog' | 'bgpLog';

/** A log that is on can change one of its settings; the other one stays as it is. */
export type TunnelChange = Omit<TunnelSettings, TunnelLogKey> &
  Partial<Record<TunnelLogKey, Partial<TunnelLog> | null>>;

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

const DEFAULT_LOG_FORMAT = 'json';

type ListValue<Value> = { Value?: Value };

function toValues<Value>(items: ReadonlyArray<ListValue<Value>> | undefined): Value[] | undefined {
  return items?.flatMap(({ Value: value }) => (value === undefined ? [] : [value]));
}

function toListValues<Value>(
  values: readonly Value[] | undefined,
): Array<{ Value: Value }> | undefined {
  return values?.map((value) => ({ Value: value }));
}

/** EC2 keeps the log group of a log that is off. */
function toTunnelLog(
  isEnabled: boolean | undefined,
  logGroupArn: string | undefined,
  outputFormat = DEFAULT_LOG_FORMAT,
): TunnelLog | null {
  return isEnabled && logGroupArn ? { logGroupArn, outputFormat } : null;
}

export function toTunnelSettings(tunnel: TunnelOption): TunnelSettings {
  const logs = tunnel.LogOptions?.CloudWatchLogOptions;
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
    activityLog: toTunnelLog(logs?.LogEnabled, logs?.LogGroupArn, logs?.LogOutputFormat),
    bgpLog: toTunnelLog(logs?.BgpLogEnabled, logs?.BgpLogGroupArn, logs?.BgpLogOutputFormat),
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

const TUNNEL_LOG_KEYS: ReadonlyArray<keyof TunnelLog> = ['logGroupArn', 'outputFormat'];

/** The change with whole logs. EC2 keeps every other option that it leaves out. */
export function completeTunnelChange(
  { activityLog, bgpLog, ...change }: TunnelChange,
  tunnel: TunnelOption,
): TunnelSettings {
  const current = toTunnelSettings(tunnel);
  const complete = (name: string, log: Partial<TunnelLog>, currentLog: TunnelLog | null = null) =>
    completeChange(
      `The ${name} log of tunnel ${tunnel.OutsideIpAddress}`,
      TUNNEL_LOG_KEYS,
      log,
      currentLog,
    );
  return {
    ...change,
    activityLog: activityLog && complete('activity', activityLog, current.activityLog),
    bgpLog: bgpLog && complete('BGP', bgpLog, current.bgpLog),
  };
}

/** A log that is left out stays as it is. */
function toLogSpecification({
  activityLog,
  bgpLog,
}: TunnelSettings): CloudWatchLogOptionsSpecification {
  return {
    ...(activityLog !== undefined && {
      LogEnabled: activityLog !== null,
      LogGroupArn: activityLog?.logGroupArn,
      LogOutputFormat: activityLog?.outputFormat,
    }),
    ...(bgpLog !== undefined && {
      BgpLogEnabled: bgpLog !== null,
      BgpLogGroupArn: bgpLog?.logGroupArn,
      BgpLogOutputFormat: bgpLog?.outputFormat,
    }),
  };
}

export function toTunnelSpecification(
  settings: TunnelSettings,
  insideIpVersion: InsideIpVersion,
): VpnTunnelOptionsSpecification & ModifyVpnTunnelOptionsSpecification {
  const hasLogs = settings.activityLog !== undefined || settings.bgpLog !== undefined;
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
    LogOptions: hasLogs ? { CloudWatchLogOptions: toLogSpecification(settings) } : undefined,
  };
}
