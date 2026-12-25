import { errorsOfChanges, type FieldTexts, reapplyFields } from '../../../utils/edited-form';
import { parseJsonObject } from '../rule-wizard/rule-wizard-model';
import type { ArchiveDetail, ArchiveSettingsInput, CreateArchiveInput } from './archive-types';
import { customKeyError } from '../components/custom-key';

const NAME_PATTERN = /^[A-Za-z0-9._-]{1,48}$/;
const MAX_DESCRIPTION_LENGTH = 512;
const MAX_EVENT_PATTERN_LENGTH = 4096;
const JSON_INDENT = 2;
export const ARCHIVE_NAME_CONSTRAINT =
  'Up to 48 letters, numbers, periods (.), hyphens (-) and underscores (_).';
export const DEFAULT_ARCHIVE_PATTERN = JSON.stringify(
  { source: ['my.application'] },
  null,
  JSON_INDENT,
);

export interface ArchiveFormValues {
  name: string;
  description: string;
  eventBusName: string;
  keepsForever: boolean;
  retentionDays: string;
  filtersEvents: boolean;
  eventPattern: string;
  /** Whether "Customize encryption settings" is ticked. */
  usesCustomKey: boolean;
  /** Empty while AWS's own key encrypts the events. */
  kmsKeyIdentifier: string;
}

export interface ArchiveFormErrors {
  name?: string;
  description?: string;
  eventBusName?: string;
  retentionDays?: string;
  eventPattern?: string;
  kmsKey?: string;
}

export function createArchiveFormValues(eventBusName: string): ArchiveFormValues {
  return {
    name: '',
    description: '',
    eventBusName,
    keepsForever: true,
    retentionDays: '',
    filtersEvents: false,
    eventPattern: DEFAULT_ARCHIVE_PATTERN,
    usesCustomKey: false,
    kmsKeyIdentifier: '',
  };
}

export function archiveToFormValues(archive: ArchiveDetail): ArchiveFormValues {
  return {
    name: archive.name,
    description: archive.description ?? '',
    eventBusName: archive.eventBusName,
    keepsForever: archive.retentionDays === null,
    retentionDays: archive.retentionDays?.toString() ?? '',
    filtersEvents: archive.eventPattern !== null,
    eventPattern: archive.eventPattern
      ? JSON.stringify(JSON.parse(archive.eventPattern), null, JSON_INDENT)
      : DEFAULT_ARCHIVE_PATTERN,
    usesCustomKey: Boolean(archive.kmsKeyIdentifier),
    kmsKeyIdentifier: archive.kmsKeyIdentifier ?? '',
  };
}

function retentionError({ keepsForever, retentionDays }: ArchiveFormValues): string | undefined {
  if (keepsForever) return undefined;
  const days = Number(retentionDays);
  return Number.isInteger(days) && days > 0 ? undefined : 'Enter a whole number of days, from 1.';
}

function patternError({ filtersEvents, eventPattern }: ArchiveFormValues): string | undefined {
  if (!filtersEvents) return undefined;
  if (eventPattern.length > MAX_EVENT_PATTERN_LENGTH) {
    return `The event pattern can have up to ${MAX_EVENT_PATTERN_LENGTH} characters.`;
  }
  return parseJsonObject(eventPattern) ? undefined : 'Enter the event pattern as a JSON object.';
}

const RETENTION_FIELDS = ['keepsForever', 'retentionDays'] as const;
const PATTERN_FIELDS = ['filtersEvents', 'eventPattern'] as const;
const KEY_FIELDS = ['usesCustomKey', 'kmsKeyIdentifier'] as const;

/** What an archive holds since it was `opened` always passes. */
export function validateArchiveForm(
  values: ArchiveFormValues,
  mode: 'create' | 'edit',
  opened?: ArchiveFormValues,
): ArchiveFormErrors {
  const errors: ArchiveFormErrors = {
    name:
      mode === 'create' && !NAME_PATTERN.test(values.name.trim())
        ? `Enter a name. ${ARCHIVE_NAME_CONSTRAINT}`
        : undefined,
    description:
      values.description.length > MAX_DESCRIPTION_LENGTH
        ? `The description can have up to ${MAX_DESCRIPTION_LENGTH} characters.`
        : undefined,
    eventBusName: values.eventBusName ? undefined : 'Choose the event bus to archive.',
    retentionDays: retentionError(values),
    eventPattern: patternError(values),
    kmsKey: customKeyError(values.usesCustomKey, values.kmsKeyIdentifier),
  };
  return errorsOfChanges(errors, values, opened, {
    retentionDays: RETENTION_FIELDS,
    eventPattern: PATTERN_FIELDS,
    kmsKey: KEY_FIELDS,
  });
}

/** The user's changes, put into the archive as somebody else saved it meanwhile. */
export function reapplyArchiveEdits(
  opened: ArchiveFormValues,
  current: ArchiveFormValues,
  reopened: ArchiveFormValues,
): ArchiveFormValues {
  return reapplyFields(opened, current, reopened, [RETENTION_FIELDS, PATTERN_FIELDS, KEY_FIELDS]);
}

/** What the fields say, to name the stored values that a save replaces. */
export function describeArchive(values: ArchiveFormValues): FieldTexts {
  return {
    Description: values.description,
    'Retention period': values.keepsForever ? 'Indefinite' : `${values.retentionDays} days`,
    'Event pattern': values.filtersEvents ? values.eventPattern : 'No event filtering',
    'AWS KMS key': values.usesCustomKey ? values.kmsKeyIdentifier : 'AWS owned key',
  };
}

export function hasArchiveFormErrors(errors: ArchiveFormErrors): boolean {
  return Object.values(errors).some((error) => error !== undefined);
}

/** Leaves out the optional settings the user did not choose, which clears them on an update. */
export function buildArchiveSettings(values: ArchiveFormValues): ArchiveSettingsInput {
  const description = values.description.trim();
  const kmsKeyIdentifier = values.kmsKeyIdentifier.trim();
  const pattern = values.filtersEvents ? parseJsonObject(values.eventPattern) : undefined;
  return {
    ...(description ? { description } : {}),
    ...(pattern ? { eventPattern: JSON.stringify(pattern) } : {}),
    ...(values.keepsForever ? {} : { retentionDays: Number(values.retentionDays) }),
    ...(kmsKeyIdentifier ? { kmsKeyIdentifier } : {}),
  };
}

export function buildCreateArchiveInput(values: ArchiveFormValues): CreateArchiveInput {
  return {
    name: values.name.trim(),
    eventBusName: values.eventBusName,
    ...buildArchiveSettings(values),
  };
}
