import type { ApiError } from '../../../api/client';
import { changedTogether, changedValues } from '../components/changed-values';
import {
  containsCidr,
  formatIpv4Cidr,
  type Ipv4Cidr,
  isAligned,
  parseIpv4Cidr,
} from '../components/cidr';
import { containsIpv6Cidr, normalizeIpv6Cidr, parseIpv6Cidr } from '../components/ipv6-cidr';
import type {
  InsideIpVersion,
  TunnelChange,
  TunnelLog,
  TunnelSettings,
} from './vpn-connections-api';

export type TunnelListKey =
  | 'phase1EncryptionAlgorithms'
  | 'phase2EncryptionAlgorithms'
  | 'phase1IntegrityAlgorithms'
  | 'phase2IntegrityAlgorithms'
  | 'phase1DhGroupNumbers'
  | 'phase2DhGroupNumbers'
  | 'ikeVersions';
export type TunnelNumberKey =
  | 'phase1LifetimeSeconds'
  | 'phase2LifetimeSeconds'
  | 'rekeyMarginTimeSeconds'
  | 'rekeyFuzzPercentage'
  | 'replayWindowSize'
  | 'dpdTimeoutSeconds';
export type TunnelTextKey = 'insideCidr' | 'preSharedKey' | 'dpdTimeoutAction' | 'startupAction';

export type TunnelLogKey = 'activityLog' | 'bgpLog';

export interface TunnelLogDraft {
  isEnabled: boolean;
  logGroupArn: string | null;
  outputFormat: string;
}

/** A tunnel as its form edits it. An empty block or key lets EC2 choose one. */
export type TunnelDraft = Record<TunnelListKey, readonly string[]> &
  Record<TunnelNumberKey | TunnelTextKey, string> &
  Record<TunnelLogKey, TunnelLogDraft> & { enableLifecycleControl: boolean };
export type TunnelErrors = Partial<Record<keyof TunnelDraft, string>>;

const ENCRYPTION_ALGORITHMS = ['AES128', 'AES256', 'AES128-GCM-16', 'AES256-GCM-16'];
const INTEGRITY_ALGORITHMS = ['SHA1', 'SHA2-256', 'SHA2-384', 'SHA2-512'];
const PHASE1_DH_GROUPS = ['2', '14', '15', '16', '17', '18', '19', '20', '21', '22', '23', '24'];
const PHASE2_DH_GROUPS = ['2', '5', ...PHASE1_DH_GROUPS.slice(1)];

interface TunnelListField {
  key: TunnelListKey;
  label: string;
  values: readonly string[];
}

export const TUNNEL_LIST_FIELDS: readonly TunnelListField[] = [
  {
    key: 'phase1EncryptionAlgorithms',
    label: 'Phase 1 encryption algorithms',
    values: ENCRYPTION_ALGORITHMS,
  },
  {
    key: 'phase2EncryptionAlgorithms',
    label: 'Phase 2 encryption algorithms',
    values: ENCRYPTION_ALGORITHMS,
  },
  {
    key: 'phase1IntegrityAlgorithms',
    label: 'Phase 1 integrity algorithms',
    values: INTEGRITY_ALGORITHMS,
  },
  {
    key: 'phase2IntegrityAlgorithms',
    label: 'Phase 2 integrity algorithms',
    values: INTEGRITY_ALGORITHMS,
  },
  { key: 'phase1DhGroupNumbers', label: 'Phase 1 DH group numbers', values: PHASE1_DH_GROUPS },
  { key: 'phase2DhGroupNumbers', label: 'Phase 2 DH group numbers', values: PHASE2_DH_GROUPS },
  { key: 'ikeVersions', label: 'IKE versions', values: ['ikev1', 'ikev2'] },
];

interface TunnelNumberField {
  key: TunnelNumberKey;
  label: string;
  min: number;
  /** Undefined when only another field or nothing limits the value. */
  max?: number;
  constraint: string;
}

export const TUNNEL_NUMBER_FIELDS: readonly TunnelNumberField[] = [
  {
    key: 'phase1LifetimeSeconds',
    label: 'Phase 1 lifetime (seconds)',
    min: 900,
    max: 28_800,
    constraint: 'From 900 to 28800.',
  },
  {
    key: 'phase2LifetimeSeconds',
    label: 'Phase 2 lifetime (seconds)',
    min: 900,
    max: 3600,
    constraint: 'From 900 to 3600, and less than the phase 1 lifetime.',
  },
  {
    key: 'rekeyMarginTimeSeconds',
    label: 'Rekey margin time (seconds)',
    min: 60,
    constraint: 'From 60 to half of the phase 2 lifetime.',
  },
  {
    key: 'rekeyFuzzPercentage',
    label: 'Rekey fuzz (percentage)',
    min: 0,
    max: 100,
    constraint: 'From 0 to 100.',
  },
  {
    key: 'replayWindowSize',
    label: 'Replay window size (packets)',
    min: 64,
    max: 2048,
    constraint: 'From 64 to 2048.',
  },
  {
    key: 'dpdTimeoutSeconds',
    label: 'DPD timeout (seconds)',
    min: 30,
    constraint: '30 or more.',
  },
];

export const DPD_TIMEOUT_ACTIONS = [
  { value: 'clear', label: 'Clear', description: 'End the IKE session when the timeout occurs' },
  { value: 'none', label: 'None', description: 'Take no action when the timeout occurs' },
  {
    value: 'restart',
    label: 'Restart',
    description: 'Restart the IKE session when the timeout occurs',
  },
];
export const STARTUP_ACTIONS = [
  { value: 'add', label: 'Add', description: 'Your device starts the IKE negotiation' },
  { value: 'start', label: 'Start', description: 'AWS starts the IKE negotiation' },
];

const PRE_SHARED_KEY_PATTERN = /^[A-Za-z1-9._][A-Za-z0-9._]{7,63}$/;
const INSIDE_IPV4_PREFIX = 30;
const INSIDE_IPV4_RANGE: Ipv4Cidr = parseIpv4Cidr('169.254.0.0/16')!;
/** The blocks AWS keeps for itself. */
const RESERVED_INSIDE_CIDRS: ReadonlySet<string> = new Set([
  '169.254.0.0/30',
  '169.254.1.0/30',
  '169.254.2.0/30',
  '169.254.3.0/30',
  '169.254.4.0/30',
  '169.254.5.0/30',
  '169.254.169.252/30',
]);
const INSIDE_IPV6_PREFIX = 126;
const INSIDE_IPV6_RANGE = parseIpv6Cidr('fd00::/8')!;

export const TUNNEL_LOG_FIELDS: ReadonlyArray<{
  key: TunnelLogKey;
  label: string;
  description: string;
}> = [
  {
    key: 'activityLog',
    label: 'Tunnel activity log',
    description: 'Records the IKE and IPsec negotiation and dead peer detection.',
  },
  {
    key: 'bgpLog',
    label: 'Tunnel BGP log',
    description: 'Records the state of the BGP session and its route updates.',
  },
];
export const LOG_OUTPUT_FORMATS = ['json', 'text'];

const LOG_OFF: TunnelLogDraft = { isEnabled: false, logGroupArn: null, outputFormat: 'json' };

export const DEFAULT_TUNNEL: TunnelDraft = {
  insideCidr: '',
  preSharedKey: '',
  phase1EncryptionAlgorithms: ENCRYPTION_ALGORITHMS,
  phase2EncryptionAlgorithms: ENCRYPTION_ALGORITHMS,
  phase1IntegrityAlgorithms: INTEGRITY_ALGORITHMS,
  phase2IntegrityAlgorithms: INTEGRITY_ALGORITHMS,
  phase1DhGroupNumbers: PHASE1_DH_GROUPS,
  phase2DhGroupNumbers: PHASE2_DH_GROUPS,
  ikeVersions: ['ikev1', 'ikev2'],
  phase1LifetimeSeconds: '28800',
  phase2LifetimeSeconds: '3600',
  rekeyMarginTimeSeconds: '270',
  rekeyFuzzPercentage: '100',
  replayWindowSize: '1024',
  dpdTimeoutSeconds: '30',
  dpdTimeoutAction: 'clear',
  startupAction: 'add',
  enableLifecycleControl: false,
  activityLog: LOG_OFF,
  bgpLog: LOG_OFF,
};

function insideIpv4Error(text: string): string | undefined {
  const cidr = parseIpv4Cidr(text);
  const isUsable =
    cidr !== null &&
    cidr.prefix === INSIDE_IPV4_PREFIX &&
    isAligned(cidr) &&
    containsCidr(INSIDE_IPV4_RANGE, cidr);
  if (!isUsable) return 'Enter a /30 block of 169.254.0.0/16, such as 169.254.10.0/30.';
  return RESERVED_INSIDE_CIDRS.has(formatIpv4Cidr(cidr))
    ? 'AWS keeps this block. Enter another one, such as 169.254.10.0/30.'
    : undefined;
}

function insideIpv6Error(text: string): string | undefined {
  const cidr = parseIpv6Cidr(text);
  return cidr !== null &&
    cidr.prefix === INSIDE_IPV6_PREFIX &&
    containsIpv6Cidr(INSIDE_IPV6_RANGE, cidr)
    ? undefined
    : 'Enter a /126 block of fd00::/8, such as fd00:10::/126.';
}

function insideCidrError(text: string, insideIpVersion: InsideIpVersion): string | undefined {
  if (!text) return undefined;
  return insideIpVersion === 'ipv6' ? insideIpv6Error(text) : insideIpv4Error(text);
}

function numberErrors(draft: TunnelDraft): TunnelErrors {
  const errors: TunnelErrors = {};
  for (const { key, min, max = Number.MAX_SAFE_INTEGER, constraint } of TUNNEL_NUMBER_FIELDS) {
    const text = draft[key].trim();
    const value = Number(text);
    if (!/^\d+$/.test(text) || value < min || value > max) {
      errors[key] = `Enter a whole number. ${constraint}`;
    }
  }
  const phase2Lifetime = Number(draft.phase2LifetimeSeconds);
  if (!errors.phase2LifetimeSeconds && phase2Lifetime >= Number(draft.phase1LifetimeSeconds)) {
    errors.phase2LifetimeSeconds = 'Enter less than the phase 1 lifetime.';
  }
  if (
    !errors.rekeyMarginTimeSeconds &&
    Number(draft.rekeyMarginTimeSeconds) > Math.floor(phase2Lifetime / 2)
  ) {
    errors.rekeyMarginTimeSeconds = 'Enter up to half of the phase 2 lifetime.';
  }
  return errors;
}

export function validateTunnel(
  draft: TunnelDraft,
  insideIpVersion: InsideIpVersion = 'ipv4',
): TunnelErrors {
  const errors = numberErrors(draft);
  for (const { key } of TUNNEL_LIST_FIELDS) {
    if (draft[key].length === 0) errors[key] = 'Select at least one value.';
  }
  for (const { key } of TUNNEL_LOG_FIELDS) {
    if (draft[key].isEnabled && !draft[key].logGroupArn) errors[key] = 'Select a log group.';
  }
  const insideError = insideCidrError(draft.insideCidr.trim(), insideIpVersion);
  if (insideError) errors.insideCidr = insideError;
  const preSharedKey = draft.preSharedKey.trim();
  if (preSharedKey && !PRE_SHARED_KEY_PATTERN.test(preSharedKey)) {
    errors.preSharedKey =
      'Enter 8 to 64 letters, digits, periods or underscores. The key cannot start with 0.';
  }
  return errors;
}

/** The errors of both tunnels of a new connection, whose inside blocks must differ. */
export function validateTunnels(
  drafts: readonly TunnelDraft[],
  insideIpVersion: InsideIpVersion = 'ipv4',
): TunnelErrors[] {
  const blockOf = ({ insideCidr }: TunnelDraft) =>
    insideIpVersion === 'ipv6' ? normalizeIpv6Cidr(insideCidr.trim()) : insideCidr.trim();
  return drafts.map((draft, index) => {
    const errors = validateTunnel(draft, insideIpVersion);
    const isTaken =
      blockOf(draft) !== '' &&
      drafts.slice(0, index).some((earlier) => blockOf(earlier) === blockOf(draft));
    return isTaken && !errors.insideCidr
      ? { ...errors, insideCidr: 'The other tunnel has this block. Enter another one.' }
      : errors;
  });
}

/**
 * The error of a block that the API refused because another tunnel has it. It goes away when the
 * user changes the block.
 */
export function insideCidrInUseErrors(
  { insideCidr }: TunnelDraft,
  error: ApiError | null,
): TunnelErrors {
  if (error?.code !== 'TUNNEL_INSIDE_CIDR_IN_USE') return {};
  const blocks = [insideCidr.trim(), normalizeIpv6Cidr(insideCidr)];
  return blocks.some((block) => block && error.message.includes(` ${block}.`))
    ? {
        insideCidr:
          'Another VPN tunnel has this block. The tunnels of deleted connections keep their blocks. Enter another one.',
      }
    : {};
}

export function hasTunnelErrors(errors: TunnelErrors): boolean {
  return Object.keys(errors).length > 0;
}

/** CloudWatch Logs lists its ARNs with ":*" at the end, which stands for the log streams. */
export function trimLogGroupArn(arn: string): string {
  return arn.replace(/:\*$/, '');
}

function toTunnelLog({ isEnabled, logGroupArn, outputFormat }: TunnelLogDraft): TunnelLog | null {
  return isEnabled && logGroupArn ? { logGroupArn, outputFormat } : null;
}

function toTunnelLogDraft(log: TunnelLog | null | undefined): TunnelLogDraft {
  if (!log) return LOG_OFF;
  return {
    isEnabled: true,
    logGroupArn: trimLogGroupArn(log.logGroupArn),
    outputFormat: log.outputFormat,
  };
}

/** Call it with a valid draft only. */
export function toTunnelSettings(draft: TunnelDraft): TunnelSettings {
  return {
    insideCidr: draft.insideCidr.trim() || undefined,
    preSharedKey: draft.preSharedKey.trim() || undefined,
    phase1EncryptionAlgorithms: [...draft.phase1EncryptionAlgorithms],
    phase2EncryptionAlgorithms: [...draft.phase2EncryptionAlgorithms],
    phase1IntegrityAlgorithms: [...draft.phase1IntegrityAlgorithms],
    phase2IntegrityAlgorithms: [...draft.phase2IntegrityAlgorithms],
    phase1DhGroupNumbers: draft.phase1DhGroupNumbers.map(Number),
    phase2DhGroupNumbers: draft.phase2DhGroupNumbers.map(Number),
    ikeVersions: [...draft.ikeVersions],
    phase1LifetimeSeconds: Number(draft.phase1LifetimeSeconds),
    phase2LifetimeSeconds: Number(draft.phase2LifetimeSeconds),
    rekeyMarginTimeSeconds: Number(draft.rekeyMarginTimeSeconds),
    rekeyFuzzPercentage: Number(draft.rekeyFuzzPercentage),
    replayWindowSize: Number(draft.replayWindowSize),
    dpdTimeoutSeconds: Number(draft.dpdTimeoutSeconds),
    dpdTimeoutAction: draft.dpdTimeoutAction,
    startupAction: draft.startupAction,
    enableLifecycleControl: draft.enableLifecycleControl,
    activityLog: toTunnelLog(draft.activityLog),
    bgpLog: toTunnelLog(draft.bgpLog),
  };
}

/**
 * The options that the user changed. EC2 keeps the others, so an option that changed elsewhere
 * in the meantime, or that the form shows as something else, stays as it is.
 */
export function changedTunnelSettings(saved: TunnelDraft, draft: TunnelDraft): TunnelChange {
  const opened = toTunnelSettings(saved);
  const { activityLog, bgpLog, ...changes } = changedValues(opened, toTunnelSettings(draft));
  return {
    ...changes,
    ...(activityLog !== undefined && {
      activityLog: changedTogether(opened.activityLog, activityLog),
    }),
    ...(bgpLog !== undefined && { bgpLog: changedTogether(opened.bgpLog, bgpLog) }),
  };
}

/** The saved options of a tunnel; EC2's default stands in for an option it does not report. */
export function toTunnelDraft(settings: TunnelSettings): TunnelDraft {
  const draft: TunnelDraft = {
    ...DEFAULT_TUNNEL,
    insideCidr: settings.insideCidr ?? '',
    preSharedKey: settings.preSharedKey ?? '',
    dpdTimeoutAction: settings.dpdTimeoutAction ?? DEFAULT_TUNNEL.dpdTimeoutAction,
    startupAction: settings.startupAction ?? DEFAULT_TUNNEL.startupAction,
    enableLifecycleControl: settings.enableLifecycleControl ?? false,
    activityLog: toTunnelLogDraft(settings.activityLog),
    bgpLog: toTunnelLogDraft(settings.bgpLog),
  };
  for (const { key } of TUNNEL_LIST_FIELDS) {
    const values = settings[key];
    if (values && values.length > 0) draft[key] = values.map(String);
  }
  for (const { key } of TUNNEL_NUMBER_FIELDS) {
    const value = settings[key];
    if (value !== undefined) draft[key] = String(value);
  }
  return draft;
}
