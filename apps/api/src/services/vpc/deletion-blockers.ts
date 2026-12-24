import { VpcRequestError } from './vpc-errors.js';

/** Sentences that name what keeps a VPC or a subnet, for refusals and for the delete dialog. */

const NAMED_LIMIT = 5;

export function withDetail(id: string | undefined, detail: string | null | undefined): string {
  return detail ? `${id} (${detail})` : (id ?? '');
}

/** "<instruction>: <name>, <name>." with the first names only, or nothing without a name. */
export function toBlockers(instruction: string, names: readonly string[]): string[] {
  if (names.length === 0) return [];
  const more = names.length - NAMED_LIMIT;
  const shown = names.slice(0, NAMED_LIMIT).join(', ');
  return [`${instruction}: ${shown}${more > 0 ? ` and ${more} more` : ''}.`];
}

export function assertNoBlockers(blockers: readonly string[]): void {
  if (blockers.length > 0) throw new VpcRequestError('DependencyViolation', blockers.join(' '));
}
