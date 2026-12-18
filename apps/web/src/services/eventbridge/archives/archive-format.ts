export function formatRetention(retentionDays: number | null): string {
  if (retentionDays === null) return 'Indefinite';
  return retentionDays === 1 ? '1 day' : `${retentionDays} days`;
}
