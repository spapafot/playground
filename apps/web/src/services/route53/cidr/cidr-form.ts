import { isCidrBlock } from '../records/ip-address';
import type { CidrLocation } from '../route53-types';

const COLLECTION_NAME_PATTERN = /^[0-9A-Za-z_-]{1,64}$/;
const LOCATION_NAME_PATTERN = /^[0-9A-Za-z_-]{1,16}$/;

export interface LocationDraft {
  key: number;
  name: string;
  /** One CIDR block on each line. */
  blocksText: string;
}

export interface LocationErrors {
  name?: string;
  blocksText?: string;
}

export function readBlocks(text: string): string[] {
  return [...new Set(text.split(/[\s,]+/).filter(Boolean))];
}

export function toLocation({ name, blocksText }: LocationDraft): CidrLocation {
  return { name, cidrBlocks: readBlocks(blocksText) };
}

export function validateCollectionName(name: string): string | undefined {
  return COLLECTION_NAME_PATTERN.test(name)
    ? undefined
    : 'Enter up to 64 letters, numbers, hyphens and underscores.';
}

function findNameError(name: string, others: readonly CidrLocation[]): string | undefined {
  if (!LOCATION_NAME_PATTERN.test(name)) {
    return 'Enter up to 16 letters, numbers, hyphens and underscores.';
  }
  return others.some((other) => other.name === name)
    ? 'The collection has a location with this name.'
    : undefined;
}

function findBlocksError(
  blocks: readonly string[],
  others: readonly CidrLocation[],
): string | undefined {
  if (blocks.length === 0) return 'Enter at least one CIDR block.';
  const invalid = blocks.find((block) => !isCidrBlock(block));
  if (invalid) return `${invalid} is not a CIDR block, such as 192.0.2.0/24.`;
  // The emulator refuses this too, but its message doesn't say why
  for (const { name, cidrBlocks } of others) {
    const used = blocks.find((block) => cidrBlocks.includes(block));
    if (used) return `${used} is already in the location ${name}.`;
  }
  return undefined;
}

/** The errors of a location next to the `others` of its collection. */
export function validateLocation(
  draft: LocationDraft,
  others: readonly CidrLocation[],
): LocationErrors {
  const [name, blocksText] = [
    findNameError(draft.name, others),
    findBlocksError(readBlocks(draft.blocksText), others),
  ];
  return { ...(name && { name }), ...(blocksText && { blocksText }) };
}
