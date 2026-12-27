import { reapplyFields } from '../../../utils/edited-form';
import type {
  DistributionOrigin,
  OriginInput,
  OriginProtocolPolicy,
  OriginResourceType,
} from './networking-types';

export interface OriginDraft {
  resourceType: OriginResourceType;
  name: string | null;
  protocolPolicy: OriginProtocolPolicy;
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

const ORIGIN_TYPES = new Set<string>(ORIGIN_TYPE_OPTIONS.map((option) => option.value));

export function emptyOriginDraft(): OriginDraft {
  return { resourceType: 'Instance', name: null, protocolPolicy: 'http-only' };
}

/** Buckets and container services are always reached over HTTPS. */
export function takesProtocolPolicy(resourceType: OriginResourceType): boolean {
  return resourceType === 'Instance' || resourceType === 'LoadBalancer';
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
  return reapplyFields(opened, current, reopened, [['resourceType', 'name', 'protocolPolicy']]);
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
  };
}

/** True when the draft points at another resource or protocol than the saved origin. */
export function isOriginChanged(draft: OriginDraft, origin: DistributionOrigin | null): boolean {
  const saved = toOriginDraft(origin);
  return (
    draft.name !== saved.name ||
    draft.resourceType !== saved.resourceType ||
    (takesProtocolPolicy(draft.resourceType) && draft.protocolPolicy !== saved.protocolPolicy)
  );
}
