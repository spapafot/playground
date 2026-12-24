import { alignCidr, formatIpv4Cidr, parseIpv4Cidr } from '../components/cidr';
import { normalizeIpv6Cidr, parseIpv6Cidr } from '../components/ipv6-cidr';
import type { PrefixListAddressFamily, PrefixListEntry } from './prefix-lists-api';

/** One row of the entries editor. */
export interface EntryDraft {
  cidr: string;
  description: string;
}

export interface EntryErrors {
  cidr?: string;
  description?: string;
}

const MAX_NAME_LENGTH = 255;
const MAX_DESCRIPTION_LENGTH = 255;
const MAX_ENTRIES = 1000;
/** What AWS adds to or removes from a list in one call. */
export const MAX_ENTRY_CHANGES = 100;
const RESERVED_PREFIX = 'com.amazonaws';

export function validateName(name: string): string | undefined {
  const trimmedName = name.trim();
  if (!trimmedName) return 'Enter a name.';
  if (trimmedName.length > MAX_NAME_LENGTH) {
    return `The name can be up to ${MAX_NAME_LENGTH} characters long.`;
  }
  if (trimmedName.startsWith(RESERVED_PREFIX))
    return `The name cannot start with ${RESERVED_PREFIX}.`;
  return undefined;
}

export function validateMaxEntries(text: string, entryCount: number): string | undefined {
  const maxEntries = Number(text);
  if (!text.trim() || !Number.isInteger(maxEntries) || maxEntries < 1 || maxEntries > MAX_ENTRIES) {
    return `Enter a number from 1 to ${MAX_ENTRIES}.`;
  }
  return maxEntries < entryCount ? `The list has ${entryCount} entries.` : undefined;
}

/** The block as the emulator stores it, with the address of its network; null when it is none. */
export function normalizeCidr(text: string, family: PrefixListAddressFamily): string | null {
  if (family === 'IPv6') return parseIpv6Cidr(text) ? normalizeIpv6Cidr(text) : null;
  const cidr = parseIpv4Cidr(text);
  return cidr && formatIpv4Cidr(alignCidr(cidr));
}

/** The errors of each row, in the rows' order. */
export function validateEntries(
  drafts: readonly EntryDraft[],
  family: PrefixListAddressFamily,
): EntryErrors[] {
  const blocks = drafts.map((draft) => normalizeCidr(draft.cidr.trim(), family));
  return drafts.map((draft, index) => {
    const block = blocks[index];
    const example = family === 'IPv6' ? '2001:db8::/32' : '10.0.0.0/16';
    const isDuplicate = block !== null && blocks.indexOf(block ?? null) !== index;
    return {
      cidr: !block
        ? `Enter an ${family} CIDR block such as ${example}.`
        : isDuplicate
          ? 'The list already has this CIDR block.'
          : undefined,
      description:
        draft.description.trim().length > MAX_DESCRIPTION_LENGTH
          ? `The description can be up to ${MAX_DESCRIPTION_LENGTH} characters long.`
          : undefined,
    };
  });
}

export function hasEntryErrors(errors: readonly EntryErrors[]): boolean {
  return errors.some((error) => Boolean(error.cidr ?? error.description));
}

/** Call it with valid drafts only. */
export function toEntries(
  drafts: readonly EntryDraft[],
  family: PrefixListAddressFamily,
): PrefixListEntry[] {
  return drafts.map((draft) => ({
    cidr: normalizeCidr(draft.cidr.trim(), family) ?? draft.cidr,
    description: draft.description.trim() || null,
  }));
}

export function toEntryDrafts(entries: readonly PrefixListEntry[]): EntryDraft[] {
  return entries.map((entry) => ({ cidr: entry.cidr, description: entry.description ?? '' }));
}
