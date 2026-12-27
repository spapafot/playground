import { reapplyFields } from '../../../utils/edited-form';
import type {
  DistributionOrigin,
  OriginInput,
  OriginIpAddressType,
  OriginProtocolPolicy,
  OriginResourceType,
} from './networking-types';

export interface OriginDraft {
  resourceType: OriginResourceType;
  name: string | null;
  protocolPolicy: OriginProtocolPolicy;
  /** For an instance; null when it was never chosen, which is IPv4. */
  ipAddressType: OriginIpAddressType | null;
}

/** The origin form of a distribution, with the stored origin that it was filled from. */
export interface OriginValues extends OriginDraft {
  stored: DistributionOrigin | null;
}

export const ORIGIN_TYPE_OPTIONS: readonly { value: OriginResourceType; label: string }[] = [
  { value: 'Instance', label: 'Instance' },
  { value: 'Bucket', label: 'Bucket' },
  { value: 'LoadBalancer', label: 'Load balancer' },
  { value: 'ContainerService', label: 'Container service' },
];

export const PROTOCOL_POLICY_OPTIONS: readonly { value: OriginProtocolPolicy; label: string }[] = [
  { value: 'http-only', label: 'HTTP only' },
  { value: 'https-only', label: 'HTTPS only' },
];

export const ORIGIN_IP_ADDRESS_TYPE_OPTIONS: readonly {
  value: OriginIpAddressType;
  label: string;
}[] = [
  { value: 'ipv4', label: 'IPv4-only' },
  { value: 'dualstack', label: 'Dual-stack' },
  { value: 'ipv6', label: 'IPv6-only' },
];

const DEFAULT_IP_ADDRESS_TYPE: OriginIpAddressType = 'ipv4';

const ORIGIN_TYPES = new Set<string>(ORIGIN_TYPE_OPTIONS.map((option) => option.value));

export function emptyOriginDraft(): OriginDraft {
  return {
    resourceType: 'Instance',
    name: null,
    protocolPolicy: 'http-only',
    ipAddressType: null,
  };
}

/** Buckets and container services are always reached over HTTPS. */
export function takesProtocolPolicy(resourceType: OriginResourceType): boolean {
  return resourceType === 'Instance' || resourceType === 'LoadBalancer';
}

/** A bucket, load balancer or container service decides itself how it is reached. */
export function takesIpAddressType(resourceType: OriginResourceType): boolean {
  return resourceType === 'Instance';
}

/**
 * False when an origin that is reached on one kind of address is an instance that has the other
 * kind only. The emulator accepts that, but the distribution gets no answer from the instance.
 */
export function canReachInstance(
  originIpAddressType: string | null,
  instanceIpAddressType: string | null,
): boolean {
  const originType = originIpAddressType ?? DEFAULT_IP_ADDRESS_TYPE;
  const types = new Set([originType, instanceIpAddressType]);
  return !(types.has('ipv4') && types.has('ipv6'));
}

/**
 * How a distribution reaches another instance. An instance with one kind of address is reached on
 * that one only. A type that only the previous instance asked for goes away with it: `isChosen`
 * says that the user picked the type.
 */
export function ipAddressTypeForInstance(
  ipAddressType: OriginIpAddressType | null,
  {
    from,
    to,
    isChosen,
  }: { from: OriginIpAddressType | null; to: OriginIpAddressType | null; isChosen: boolean },
): OriginIpAddressType | null {
  const isFromInstance = !isChosen && ipAddressType === 'ipv6' && from === 'ipv6';
  // Not null, with which the API keeps the type that is stored
  const wanted = isFromInstance ? DEFAULT_IP_ADDRESS_TYPE : ipAddressType;
  return canReachInstance(wanted, to) ? wanted : to;
}

export function originIpAddressTypeOption(ipAddressType: string | null) {
  const value = ipAddressType ?? DEFAULT_IP_ADDRESS_TYPE;
  return ORIGIN_IP_ADDRESS_TYPE_OPTIONS.find((option) => option.value === value) ?? null;
}

export function toOriginDraft(origin: DistributionOrigin | null): OriginDraft {
  if (!origin) return emptyOriginDraft();
  const resourceType = ORIGIN_TYPES.has(origin.resourceType ?? '')
    ? (origin.resourceType as OriginResourceType)
    : 'Instance';
  return {
    resourceType,
    name: origin.name,
    protocolPolicy: origin.protocolPolicy === 'https-only' ? 'https-only' : 'http-only',
    ipAddressType: origin.ipAddressType as OriginIpAddressType | null,
  };
}

export function toOriginValues(origin: DistributionOrigin | null): OriginValues {
  return { ...toOriginDraft(origin), stored: origin };
}

/** The new stored origin, or the one of the form when the user chose any part of it. */
export function reapplyOrigin(
  opened: OriginValues,
  current: OriginValues,
  reopened: OriginValues,
): OriginValues {
  return reapplyFields(opened, current, reopened, [
    ['resourceType', 'name', 'protocolPolicy', 'ipAddressType'],
  ]);
}

export function originDraftError(draft: OriginDraft): string | null {
  if (draft.name) return null;
  if (draft.resourceType === 'Bucket') return 'Choose a bucket.';
  if (draft.resourceType === 'LoadBalancer') return 'Choose a load balancer.';
  if (draft.resourceType === 'ContainerService') return 'Choose a container service.';
  return 'Choose an instance.';
}

export function toOriginInput(draft: OriginDraft, regionName: string): OriginInput {
  return {
    name: draft.name ?? '',
    regionName,
    protocolPolicy: takesProtocolPolicy(draft.resourceType) ? draft.protocolPolicy : undefined,
    ipAddressType:
      takesIpAddressType(draft.resourceType) && draft.ipAddressType
        ? draft.ipAddressType
        : undefined,
  };
}

/** True when the draft reaches another resource, or the same one in another way. */
export function isOriginChanged(draft: OriginDraft, origin: DistributionOrigin | null): boolean {
  const saved = toOriginDraft(origin);
  return (
    draft.name !== saved.name ||
    draft.resourceType !== saved.resourceType ||
    (takesProtocolPolicy(draft.resourceType) && draft.protocolPolicy !== saved.protocolPolicy) ||
    (takesIpAddressType(draft.resourceType) &&
      originIpAddressTypeOption(draft.ipAddressType) !==
        originIpAddressTypeOption(saved.ipAddressType))
  );
}
