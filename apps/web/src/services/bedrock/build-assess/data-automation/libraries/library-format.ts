import { EMPTY_VALUE } from '../../../../../config';
import type { Option, StatusDisplay } from '../../build-assess-format';
import type { IngestionJob, Phrase, VocabularyLanguage } from './library-types';

/** The only kind of entity that Bedrock has for a library. */
export const ENTITY_TYPES = 'Custom vocabulary';

/** In the order of the console. */
const LANGUAGE_LABELS: Record<VocabularyLanguage, string> = {
  EN: 'English',
  DE: 'German',
  ES: 'Spanish',
  FR: 'French',
  IT: 'Italian',
  PT: 'Portuguese',
  JA: 'Japanese',
  KO: 'Korean',
  CN: 'Chinese',
  TW: 'Taiwanese',
  HK: 'Cantonese',
};

export const LANGUAGE_OPTIONS = Object.entries(LANGUAGE_LABELS).map(([value, label]) => ({
  value,
  label,
})) as Option<VocabularyLanguage>[];

export function isVocabularyLanguage(language: string | null): language is VocabularyLanguage {
  return language !== null && Object.hasOwn(LANGUAGE_LABELS, language);
}

export function formatLanguage(language: string | null): string {
  if (!language) return EMPTY_VALUE;
  return isVocabularyLanguage(language) ? LANGUAGE_LABELS[language] : language;
}

const LIBRARY_STATUSES: Record<string, StatusDisplay> = {
  ACTIVE: { type: 'success', label: 'Active' },
  DELETING: { type: 'in-progress', label: 'Deleting' },
};

const JOB_STATUSES: Record<string, StatusDisplay> = {
  IN_PROGRESS: { type: 'in-progress', label: 'In progress' },
  COMPLETED: { type: 'success', label: 'Completed' },
  COMPLETED_WITH_ERRORS: { type: 'warning', label: 'Completed with errors' },
  FAILED: { type: 'error', label: 'Failed' },
};

const OPERATION_LABELS: Record<string, string> = { UPSERT: 'Add or update', DELETE: 'Delete' };

function displayOf(
  statuses: Record<string, StatusDisplay>,
  status: string | null,
): StatusDisplay | null {
  if (!status) return null;
  return statuses[status] ?? { type: 'info', label: status };
}

export function libraryStatus(status: string | null): StatusDisplay | null {
  return displayOf(LIBRARY_STATUSES, status);
}

export function jobStatus(status: string | null): StatusDisplay | null {
  return displayOf(JOB_STATUSES, status);
}

export function isJobRunning(job: IngestionJob): boolean {
  return job.status === 'IN_PROGRESS';
}

export function formatOperation(operation: string | null): string {
  if (!operation) return EMPTY_VALUE;
  return OPERATION_LABELS[operation] ?? operation;
}

/** 'sheesha (shown as "Shisha")'. */
export function describePhrase({ text, displayAsText }: Phrase): string {
  return displayAsText ? `${text} (shown as "${displayAsText}")` : text;
}
