import type { FieldTexts } from '../../../utils/edited-form';
import { findDescriptionError } from '../waf-fields';
import type { AddressVersion } from '../waf-types';
import type { SetContent, SetKind, StoredSet } from './set-kinds';

/** The fields that the create and the edit page share. */
export interface SetDraft {
  description: string;
  /** As typed: with empty fields and lines. */
  entries: string[];
}

export interface SetErrors {
  description?: string;
  /** About all entries together. */
  entries?: string;
  /** By the position of the entry. */
  entryErrors?: (string | undefined)[];
}

export const EMPTY_SET_DRAFT: Readonly<SetDraft> = { description: '', entries: [] };

export function toSetDraft({ description, entries }: SetContent): SetDraft {
  return { description: description ?? '', entries };
}

/** The entries to save: without empty ones, and each only once. */
export function toEntries(kind: SetKind, typed: readonly string[]): string[] {
  return [...new Set(typed.map(kind.normalizeEntry).filter(Boolean))];
}

export function toSetContent(kind: SetKind, { description, entries }: SetDraft): SetContent {
  return { description: description.trim() || null, entries: toEntries(kind, entries) };
}

export function findSetErrors(
  kind: SetKind,
  { description, entries }: SetDraft,
  version: AddressVersion | null,
): SetErrors {
  const entryErrors = entries.map((typed) => {
    const entry = kind.normalizeEntry(typed);
    return entry ? kind.findEntryError(entry, version) : undefined;
  });
  const isOverLimit = toEntries(kind, entries).length > kind.maxEntries;
  return {
    description: findDescriptionError(description),
    entries: isOverLimit ? `A ${kind.label} can have up to ${kind.maxEntries} entries.` : undefined,
    entryErrors: entryErrors.some(Boolean) ? entryErrors : undefined,
  };
}

export function hasSetErrors({ description, entries, entryErrors }: SetErrors): boolean {
  return Boolean(description ?? entries ?? entryErrors);
}

/**
 * The form over a set that was changed elsewhere: its new entries, with those that the user added
 * and without those that the user removed.
 */
export function reapplySetDraft(
  kind: SetKind,
  opened: SetDraft,
  current: SetDraft,
  reopened: SetDraft,
): SetDraft {
  const typed = toEntries(kind, current.entries);
  const removed = opened.entries.filter((entry) => !typed.includes(entry));
  const added = typed.filter((entry) => !opened.entries.includes(entry));
  return {
    description:
      current.description === opened.description ? reopened.description : current.description,
    entries: toEntries(kind, [
      ...reopened.entries.filter((entry) => !removed.includes(entry)),
      ...added,
    ]),
  };
}

export function describeSet({ description }: SetDraft): FieldTexts {
  return { Description: description };
}

/** What is stored, to tell the API what a change started from. */
export const contentOf = ({ description, entries }: StoredSet): SetContent => ({
  description,
  entries,
});
