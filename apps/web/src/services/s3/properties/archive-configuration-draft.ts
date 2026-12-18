import {
  getObjectFilterError,
  MATCH_ALL_OBJECTS,
  type ObjectFilterDraft,
  toObjectFilter,
  toObjectFilterDraft,
} from '../filters/object-filter';
import { getConfigurationNameError } from '../s3-configuration-names';
import type { ArchiveConfiguration } from '../s3-types';

const MAX_DAYS = 730;

export interface ArchiveTierDraft {
  isEnabled: boolean;
  days: string;
}

export interface ArchiveTierOption {
  id: 'archive' | 'deepArchive';
  name: string;
  minDays: number;
}

export const ARCHIVE_TIERS: ArchiveTierOption[] = [
  { id: 'archive', name: 'Archive Access tier', minDays: 90 },
  { id: 'deepArchive', name: 'Deep Archive Access tier', minDays: 180 },
];

export interface ArchiveConfigurationDraft {
  name: string;
  enabled: boolean;
  filter: ObjectFilterDraft;
  tiers: Record<ArchiveTierOption['id'], ArchiveTierDraft>;
}

export interface ArchiveConfigurationErrors {
  name?: string;
  noTier?: string;
  tiers: Partial<Record<ArchiveTierOption['id'], string>>;
  isValid: boolean;
}

function toTierDraft(days: number | null | undefined): ArchiveTierDraft {
  return { isEnabled: typeof days === 'number', days: days ? String(days) : '' };
}

export function toArchiveDraft(
  configuration: ArchiveConfiguration | undefined,
): ArchiveConfigurationDraft {
  return {
    name: configuration?.name ?? '',
    enabled: configuration?.enabled ?? true,
    filter: configuration ? toObjectFilterDraft(configuration.filter) : MATCH_ALL_OBJECTS,
    tiers: {
      archive: toTierDraft(configuration?.archiveAccessDays),
      deepArchive: toTierDraft(configuration?.deepArchiveAccessDays),
    },
  };
}

export function daysConstraint(tier: ArchiveTierOption): string {
  return `A whole number from ${tier.minDays} to ${MAX_DAYS}.`;
}

export function getArchiveErrors(
  draft: ArchiveConfigurationDraft,
  takenNames: string[],
): ArchiveConfigurationErrors {
  const errors: Omit<ArchiveConfigurationErrors, 'isValid'> = { tiers: {} };
  const nameError = getConfigurationNameError(draft.name.trim(), takenNames);
  if (nameError) errors.name = nameError;
  if (!draft.tiers.archive.isEnabled && !draft.tiers.deepArchive.isEnabled) {
    errors.noTier = 'Choose at least one tier.';
  }
  for (const tier of ARCHIVE_TIERS) {
    const { isEnabled, days } = draft.tiers[tier.id];
    const dayCount = Number(days);
    const isValid = Number.isInteger(dayCount) && dayCount >= tier.minDays && dayCount <= MAX_DAYS;
    if (isEnabled && !isValid) errors.tiers[tier.id] = `Enter ${lowerFirst(daysConstraint(tier))}`;
  }
  const { archive, deepArchive } = draft.tiers;
  // S3 moves objects to Deep Archive Access after Archive Access, never at the same time
  if (
    archive.isEnabled &&
    deepArchive.isEnabled &&
    !errors.tiers.archive &&
    !errors.tiers.deepArchive &&
    Number(deepArchive.days) <= Number(archive.days)
  ) {
    errors.tiers.deepArchive = `Enter more days than for the Archive Access tier (${archive.days}).`;
  }
  const isValid =
    !errors.name &&
    !errors.noTier &&
    Object.keys(errors.tiers).length === 0 &&
    getObjectFilterError(draft.filter) === null;
  return { ...errors, isValid };
}

function lowerFirst(text: string): string {
  return `${text.charAt(0).toLowerCase()}${text.slice(1)}`;
}

export function toArchiveConfiguration(draft: ArchiveConfigurationDraft): ArchiveConfiguration {
  const daysOf = ({ isEnabled, days }: ArchiveTierDraft) => (isEnabled ? Number(days) : null);
  return {
    name: draft.name.trim(),
    enabled: draft.enabled,
    filter: toObjectFilter(draft.filter),
    archiveAccessDays: daysOf(draft.tiers.archive),
    deepArchiveAccessDays: daysOf(draft.tiers.deepArchive),
  };
}
