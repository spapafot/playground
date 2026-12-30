import type {
  BodySizeLimit,
  ProtectableType,
  ProtectedResource,
  SettingsEdit,
  WebAclDocument,
} from '../waf-types';

/** What WAF inspects of a request body without a setting. The other types have a fixed limit. */
const DEFAULT_LIMITS: Partial<Record<ProtectableType, string>> = {
  APPLICATION_LOAD_BALANCER: '8 KB',
  API_GATEWAY: '16 KB',
  COGNITO_USER_POOL: '16 KB',
  CLOUDFRONT: '16 KB',
};

const LIMIT_LABELS: Readonly<Record<BodySizeLimit, string>> = {
  KB_8: '8 KB',
  KB_16: '16 KB',
  KB_32: '32 KB',
  KB_48: '48 KB',
  KB_64: '64 KB',
};

export interface TypeLimit {
  type: ProtectableType;
  /** Null for the default. */
  limit: BodySizeLimit | null;
}

export function limitOf({ AssociationConfig }: WebAclDocument, type: string): BodySizeLimit | null {
  return AssociationConfig?.RequestBody?.[type]?.DefaultSizeInspectionLimit ?? null;
}

/** The types that the web ACL protects, and those that have a limit from before. */
export function listTypeLimits(
  document: WebAclDocument,
  resources: readonly ProtectedResource[],
): TypeLimit[] {
  const types = Object.keys(DEFAULT_LIMITS) as ProtectableType[];
  return types
    .map((type) => ({ type, limit: limitOf(document, type) }))
    .filter(
      ({ type, limit }) => limit !== null || resources.some((resource) => resource.type === type),
    );
}

const defaultLabel = (type: ProtectableType) => `Default (${DEFAULT_LIMITS[type] ?? 'fixed'})`;

export function limitLabel({ type, limit }: TypeLimit): string {
  return limit === null ? defaultLabel(type) : (LIMIT_LABELS[limit] ?? limit);
}

/** The value for the default is empty. */
export function limitOptions(type: ProtectableType): { value: string; label: string }[] {
  return [
    { value: '', label: defaultLabel(type) },
    ...Object.entries(LIMIT_LABELS)
      // For these types 16 KB is the least
      .filter(([limit]) => limit !== 'KB_8' || type === 'APPLICATION_LOAD_BALANCER')
      .map(([value, label]) => ({ value, label })),
  ];
}

export function toLimitEdit(
  type: ProtectableType,
  chosen: string,
  loaded: BodySizeLimit | null,
): SettingsEdit {
  const limit = chosen === '' ? null : (chosen as BodySizeLimit);
  return {
    settings: { bodySizeLimits: { [type]: limit } },
    loaded: { bodySizeLimits: { [type]: loaded } },
  };
}
