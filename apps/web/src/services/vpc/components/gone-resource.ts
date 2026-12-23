const GONE_STATES: ReadonlySet<string | null> = new Set(['deleting', 'deleted']);

/** Whether a resource is deleted, which some lists still show for a while. */
export function isGone({ state }: { state: string | null }): boolean {
  return GONE_STATES.has(state);
}

/** Why a resource that is being created, changed or deleted cannot be changed now. */
export function getNotAvailableReason(resource: { state: string | null }): string | undefined {
  if (resource.state === 'available') return undefined;
  return getGoneReason(resource) ?? 'It is not available yet.';
}

/** Why the actions of a deleted resource are disabled. */
export function getGoneReason(resource: { state: string | null }): string | undefined {
  return isGone(resource) ? 'It is deleted and leaves the list after a while.' : undefined;
}
