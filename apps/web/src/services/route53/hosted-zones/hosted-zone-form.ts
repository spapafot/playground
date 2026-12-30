import { reapplyEntries, reapplyFields } from '../../../utils/edited-form';
import {
  editableTags,
  fromTagMap,
  type TagDraft,
  toTagMap,
  validateTagKeys,
} from '../../../utils/tags';
import type { EditableZone } from '../route53-queries';
import type {
  AssociatedVpc,
  CreateHostedZoneInput,
  HostedZoneSettings,
  HostedZoneTier,
} from '../route53-types';

export const MAX_DESCRIPTION_LENGTH = 256;
const MAX_NAME_LENGTH = 255;
const MAX_LABEL_LENGTH = 63;
/** The characters that the console names below the field. Upper case is stored in lower case. */
const NAME_PATTERN = /^[a-z0-9!"#$%&'()*+,\-/:;<=>?@[\\\]^_`{|}.~]+$/i;

/** A row of the VPC list. It can be empty while the user fills it in. */
export interface VpcDraft {
  /** Tells the rows apart while they are edited. */
  key: number;
  vpcId: string | null;
  region: string;
}

export interface NewZoneValues {
  name: string;
  description: string;
  isPrivate: boolean;
  tier: HostedZoneTier;
  isPublicDnsFallbackEnabled: boolean;
  vpcs: VpcDraft[];
  tags: TagDraft[];
}

export type NewZoneErrors = Partial<
  Record<'name' | 'description' | 'vpcs', string> & {
    vpcRows: (string | null)[];
    tags: (string | null)[];
  }
>;

export function validateZoneName(name: string): string | undefined {
  const text = name.trim();
  if (!text) return 'Enter a domain name.';
  if (!NAME_PATTERN.test(text)) return 'The domain name contains a character that is not valid.';
  const labels = text.replace(/\.$/, '').split('.');
  if (labels.some((label) => label === '')) {
    return 'The domain name has an empty part between two dots.';
  }
  if (labels.some((label) => label.length > MAX_LABEL_LENGTH)) {
    return `Each part of the domain name can have up to ${MAX_LABEL_LENGTH} characters.`;
  }
  if (text.length > MAX_NAME_LENGTH) {
    return `The domain name can have up to ${MAX_NAME_LENGTH} characters.`;
  }
  return undefined;
}

export function validateDescription(description: string): string | undefined {
  return description.length > MAX_DESCRIPTION_LENGTH
    ? `The description can have up to ${MAX_DESCRIPTION_LENGTH} characters.`
    : undefined;
}

/** One entry for each row, null for a valid one. */
export function validateVpcRows(vpcs: readonly VpcDraft[]): (string | null)[] {
  return vpcs.map((vpc, index) => {
    if (!vpc.vpcId) return 'Choose a VPC.';
    const isRepeated = vpcs.some(
      (other, otherIndex) =>
        otherIndex < index && other.vpcId === vpc.vpcId && other.region === vpc.region,
    );
    return isRepeated ? 'This VPC is in the list already.' : null;
  });
}

function hasMessage(messages: readonly (string | null)[]): boolean {
  return messages.some((message) => message !== null);
}

export function validateSettings({
  description,
  vpcs,
  tags,
  isPrivate,
}: Pick<NewZoneValues, 'description' | 'vpcs' | 'tags' | 'isPrivate'>): NewZoneErrors {
  const vpcRows = isPrivate ? validateVpcRows(vpcs) : [];
  const tagRows = validateTagKeys(tags);
  const descriptionError = validateDescription(description);
  return {
    ...(descriptionError && { description: descriptionError }),
    ...(isPrivate &&
      vpcs.length === 0 && { vpcs: 'A private hosted zone needs at least one VPC.' }),
    ...(hasMessage(vpcRows) && { vpcRows }),
    ...(hasMessage(tagRows) && { tags: tagRows }),
  };
}

export function validateNewZone(values: NewZoneValues): NewZoneErrors {
  const nameError = validateZoneName(values.name);
  return { ...(nameError && { name: nameError }), ...validateSettings(values) };
}

export function toVpcs(vpcs: readonly VpcDraft[]): AssociatedVpc[] {
  return vpcs.flatMap(({ vpcId, region }) => (vpcId ? [{ vpcId, region }] : []));
}

export function toVpcDrafts(vpcs: readonly AssociatedVpc[]): VpcDraft[] {
  return vpcs.map((vpc, index) => ({ ...vpc, key: index }));
}

export function toCreateInput(values: NewZoneValues): CreateHostedZoneInput {
  const { isPrivate } = values;
  return {
    name: values.name.trim(),
    description: values.description || null,
    isPrivate,
    tier: values.tier,
    isPublicDnsFallbackEnabled:
      isPrivate && values.tier === 'ADVANCED' && values.isPublicDnsFallbackEnabled,
    vpcs: isPrivate ? toVpcs(values.vpcs) : [],
    tags: toTagMap(values.tags),
  };
}

export type ZoneSettingsValues = Pick<
  NewZoneValues,
  'description' | 'isPublicDnsFallbackEnabled' | 'vpcs' | 'tags'
>;

export function toSettingsValues({ zone, tags }: EditableZone): ZoneSettingsValues {
  return {
    description: zone.description ?? '',
    isPublicDnsFallbackEnabled: zone.isPublicDnsFallbackEnabled,
    vpcs: toVpcDrafts(zone.vpcs),
    tags: fromTagMap(editableTags(tags)),
  };
}

export function toSettings(values: ZoneSettingsValues, isPrivate: boolean): HostedZoneSettings {
  return {
    description: values.description || null,
    tags: toTagMap(values.tags),
    ...(isPrivate && {
      isPublicDnsFallbackEnabled: values.isPublicDnsFallbackEnabled,
      vpcs: toVpcs(values.vpcs),
    }),
  };
}

/** Puts the user's changes of an edit form into the state that the zone has now. */
export function reapplyZoneSettings(
  opened: ZoneSettingsValues,
  current: ZoneSettingsValues,
  reopened: ZoneSettingsValues,
): ZoneSettingsValues {
  const vpcs = reapplyEntries(
    opened.vpcs,
    current.vpcs,
    reopened.vpcs,
    ({ vpcId, region }) => `${region}/${vpcId}`,
  );
  return {
    ...reapplyFields(opened, current, reopened),
    vpcs: vpcs.map((vpc, index) => ({ ...vpc, key: index })),
    tags: reapplyEntries(opened.tags, current.tags, reopened.tags, ({ key }) => key),
  };
}
