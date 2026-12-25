import { keepStored } from '../../../utils/edited-form';

/**
 * keepStored for the settings of a target or an enrichment. They belong to its resource, so with
 * another resource every one is saved as the form shows it.
 */
export function keepStoredTarget<Target extends { arn: string }>(
  stored: Target | undefined,
  opened: Target | undefined,
  edited: Target,
): Target {
  return stored && opened && opened.arn === edited.arn
    ? keepStored(stored, opened, edited)
    : edited;
}
