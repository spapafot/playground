import type { HostedZone } from '../route53-types';
import {
  type RecordFormErrors,
  type RecordFormValues,
  toNewRecord,
  validateRecord,
} from './record-form';
import { recordKey } from './record-names';

/** A record that the user entered and that Route 53 doesn't have yet. */
export interface RecordDraft {
  key: number;
  values: RecordFormValues;
}

export function nextDraftKey(drafts: readonly RecordDraft[]): number {
  return Math.max(-1, ...drafts.map(({ key }) => key)) + 1;
}

/** The errors of a new record, which can't be the same as one of the others. */
export function validateDraft(
  values: RecordFormValues,
  others: readonly RecordFormValues[],
  zone: HostedZone,
): RecordFormErrors {
  const errors = validateRecord(values);
  const keyOf = (draft: RecordFormValues) => recordKey(toNewRecord(draft, zone));
  if (!others.some((other) => keyOf(other) === keyOf(values))) return errors;
  return values.policy === 'simple'
    ? { subdomain: 'Another new record has the same name and type.', ...errors }
    : { recordId: 'Another new record has the same name, type and record ID.', ...errors };
}
