import type { FieldTexts } from '../../../utils/edited-form';
import type { Behavior } from '../cloudfront-types';

const MAX_KEY_GROUPS = 4;

/** Everybody, or only viewers whose URL or cookies are signed with a key of one of these. */
export type ViewerAccess = 'everybody' | 'key-groups' | 'signers';

export interface ViewerAccessValues {
  viewerAccess: ViewerAccess;
  trustedKeyGroupIds: string[];
  trustedSigners: string[];
  /** Another client can store both. Then the form shows the key groups and keeps the signers. */
  hasBothKinds: boolean;
}

export const VIEWER_ACCESS_FIELDS = [
  'viewerAccess',
  'trustedKeyGroupIds',
  'trustedSigners',
  'hasBothKinds',
] as const satisfies readonly (keyof ViewerAccessValues)[];

export const AUTHORIZATION_LABELS = {
  'key-groups': 'Trusted key groups (recommended)',
  signers: 'Trusted signer',
};

export const EVERYBODY: ViewerAccessValues = {
  viewerAccess: 'everybody',
  trustedKeyGroupIds: [],
  trustedSigners: [],
  hasBothKinds: false,
};

type TrustSettings = Pick<Behavior, 'trustedKeyGroupIds' | 'trustedSigners'>;

export function toViewerAccess(settings: TrustSettings): ViewerAccessValues {
  const { trustedKeyGroupIds, trustedSigners } = settings;
  const withoutGroups = trustedSigners.length > 0 ? 'signers' : 'everybody';
  return {
    viewerAccess: trustedKeyGroupIds.length > 0 ? 'key-groups' : withoutGroups,
    trustedKeyGroupIds,
    trustedSigners,
    hasBothKinds: trustedKeyGroupIds.length > 0 && trustedSigners.length > 0,
  };
}

/** Sends nothing of a choice that the form doesn't show any more. */
export function fromViewerAccess(values: ViewerAccessValues): TrustSettings {
  const { viewerAccess, trustedKeyGroupIds, trustedSigners, hasBothKinds } = values;
  const keepsSigners =
    viewerAccess === 'signers' || (viewerAccess === 'key-groups' && hasBothKinds);
  return {
    trustedKeyGroupIds: viewerAccess === 'key-groups' ? trustedKeyGroupIds : [],
    trustedSigners: keepsSigners ? trustedSigners : [],
  };
}

export function keyGroupsError(values: ViewerAccessValues): string | undefined {
  const { viewerAccess, trustedKeyGroupIds } = values;
  if (viewerAccess !== 'key-groups') return undefined;
  if (trustedKeyGroupIds.length === 0) return 'Choose at least one key group.';
  return trustedKeyGroupIds.length > MAX_KEY_GROUPS
    ? `Choose up to ${MAX_KEY_GROUPS} key groups.`
    : undefined;
}

export function describeViewerAccess(
  values: ViewerAccessValues,
  keyGroupName: (id: string) => string,
): FieldTexts {
  const { trustedKeyGroupIds, trustedSigners } = fromViewerAccess(values);
  return {
    'Restrict viewer access': values.viewerAccess === 'everybody' ? 'No' : 'Yes',
    'Trusted key groups': trustedKeyGroupIds.map(keyGroupName).join(', '),
    'Trusted signer': trustedSigners.join(', '),
  };
}
