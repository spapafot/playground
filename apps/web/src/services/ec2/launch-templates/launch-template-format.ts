import { formatDetailDate, MISSING_VALUE } from '../ec2-format';

import type {
  LaunchTemplateData,
  LaunchTemplateSummary,
  LaunchTemplateVersionSummary,
} from './launch-templates-types';

// arn:aws:iam::<account id>:root, the 5th field is the account
const ARN_ACCOUNT_FIELD = 4;

const SHUTDOWN_LABELS: Readonly<Record<string, string>> = { stop: 'Stop', terminate: 'Terminate' };
const METADATA_VERSION_LABELS: Readonly<Record<string, string>> = {
  optional: 'V1 and V2 (token optional)',
  required: 'V2 only (token required)',
};
const ENABLED_LABELS: Readonly<Record<string, string>> = {
  enabled: 'Enabled',
  disabled: 'Disabled',
};
const CREDIT_LABELS: Readonly<Record<string, string>> = {
  standard: 'Standard',
  unlimited: 'Unlimited',
};
const MARKET_TYPE_LABELS: Readonly<Record<string, string>> = {
  spot: 'Spot instances',
  'capacity-block': 'Capacity Blocks',
  'interruptible-capacity-reservation': 'Interruptible Capacity Reservations',
};
const TENANCY_LABELS: Readonly<Record<string, string>> = {
  default: 'Shared',
  dedicated: 'Dedicated',
  host: 'Dedicated host',
};

const HOSTNAME_TYPE_LABELS: Readonly<Record<string, string>> = {
  'ip-name': 'IP name',
  'resource-name': 'Resource name',
};
const AUTO_RECOVERY_LABELS: Readonly<Record<string, string>> = {
  default: 'Default',
  disabled: 'Disabled',
};
const BANDWIDTH_LABELS: Readonly<Record<string, string>> = {
  default: 'Default',
  'vpc-1': 'VPC',
  'ebs-1': 'EBS',
};
const SPOT_REQUEST_LABELS: Readonly<Record<string, string>> = {
  'one-time': 'One-time',
  persistent: 'Persistent',
};
const INTERRUPTION_LABELS: Readonly<Record<string, string>> = {
  terminate: 'Terminate',
  stop: 'Stop',
  hibernate: 'Hibernate',
};

/** "lt-0abc (web-template)": the console's title for one template. */
export function templateTitle(
  template: Pick<LaunchTemplateSummary, 'launchTemplateId' | 'launchTemplateName'>,
): string {
  return `${template.launchTemplateId} (${template.launchTemplateName})`;
}

/**
 * The owning account, read from the creator's ARN: DescribeLaunchTemplates has no owner field
 * and templates are always the caller's own.
 */
export function ownerOf(createdBy: string | null): string {
  return createdBy?.split(':')[ARN_ACCOUNT_FIELD] || MISSING_VALUE;
}

/** "2 (Default)" for the default version, as the console's version select reads. */
export function versionLabel(
  version: Pick<LaunchTemplateVersionSummary, 'versionNumber' | 'defaultVersion'>,
): string {
  return version.defaultVersion
    ? `${version.versionNumber} (Default)`
    : String(version.versionNumber);
}

export function enabledLabel(value: boolean | null): string {
  if (value === null) return MISSING_VALUE;
  return value ? 'Enabled' : 'Disabled';
}

function labelOf(labels: Readonly<Record<string, string>>, value: string | null): string {
  if (!value) return MISSING_VALUE;
  return labels[value] ?? value;
}

export const formatShutdownBehavior = (value: string | null) => labelOf(SHUTDOWN_LABELS, value);
export const formatMetadataVersion = (value: string | null) =>
  labelOf(METADATA_VERSION_LABELS, value);
export const formatEnabledState = (value: string | null) => labelOf(ENABLED_LABELS, value);
export const formatCreditSpecification = (value: string | null) => labelOf(CREDIT_LABELS, value);
export const formatMarketType = (value: string | null) => labelOf(MARKET_TYPE_LABELS, value);
export const formatTenancy = (value: string | null) => labelOf(TENANCY_LABELS, value);

export const formatHostnameType = (value: string | null) => labelOf(HOSTNAME_TYPE_LABELS, value);
export const formatAutoRecovery = (value: string | null) => labelOf(AUTO_RECOVERY_LABELS, value);
export const formatBandwidth = (value: string | null) => labelOf(BANDWIDTH_LABELS, value);

/** "1 core, 2 threads per core". */
export function formatCpuCounts(
  options: { coreCount: number | null; threadsPerCore: number | null } | null | undefined,
): string {
  if (!options?.coreCount || !options.threadsPerCore) return MISSING_VALUE;
  const { coreCount, threadsPerCore } = options;
  return [
    `${coreCount} ${coreCount === 1 ? 'core' : 'cores'}`,
    `${threadsPerCore} ${threadsPerCore === 1 ? 'thread' : 'threads'} per core`,
  ].join(', ');
}

/** The Spot options a version sets, for example "Maximum price: 0.05 USD, Persistent". */
export function formatSpotOptions(options: LaunchTemplateData['spotOptions']): string {
  const parts = [
    options?.maxPrice ? `Maximum price: ${options.maxPrice} USD` : null,
    options?.requestType ? labelOf(SPOT_REQUEST_LABELS, options.requestType) : null,
    options?.validUntil ? `Valid to: ${formatDetailDate(options.validUntil)}` : null,
    options?.interruptionBehavior
      ? `On interruption: ${labelOf(INTERRUPTION_LABELS, options.interruptionBehavior)}`
      : null,
  ].filter((part) => part !== null);
  return formatList(parts);
}

/** A list of IDs or names, comma separated, or "-" when there are none. */
export function formatList(values: readonly string[]): string {
  return values.length > 0 ? values.join(', ') : MISSING_VALUE;
}
