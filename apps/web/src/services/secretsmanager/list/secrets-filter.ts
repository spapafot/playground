import type { SecretSummary } from '../secretsmanager-types';

/**
 * The list filter: name, description, tag keys, tag values, owning service and primary Region,
 * case-insensitive, as the console's placeholder lists them.
 */
export function matchesSecret(secret: SecretSummary, filteringText: string): boolean {
  const searchText = filteringText.trim().toLowerCase();
  if (searchText === '') return true;
  const fields = [
    secret.name,
    secret.description,
    ...Object.keys(secret.tags),
    ...Object.values(secret.tags),
    secret.owningService ?? '',
    secret.primaryRegion ?? '',
  ];
  return fields.some((field) => field.toLowerCase().includes(searchText));
}
