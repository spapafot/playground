const GONE_STATES: ReadonlySet<string | null> = new Set([
  'deleting',
  'deleted',
  // Instance Connect endpoints
  'delete-in-progress',
  'delete-complete',
]);

/** Whether a resource is deleted. The emulator lists some kinds until it restarts. */
export function isGone({ state }: { state: string | null }): boolean {
  return GONE_STATES.has(state);
}

/**
 * The same for a resource of any kind: a network ACL has no state, and a peering connection
 * has a status.
 */
export function isGoneResource(resource: unknown): boolean {
  const { state, status } = (resource ?? {}) as { state?: unknown; status?: unknown };
  const current = state ?? status;
  return typeof current === 'string' && isGone({ state: current.toLowerCase() });
}

/** Why a resource that is being created, changed or deleted cannot be changed now. */
export function getNotAvailableReason(resource: { state: string | null }): string | undefined {
  if (resource.state === 'available') return undefined;
  return getGoneReason(resource) ?? 'It is not available yet.';
}

/** Why the actions of a deleted resource are disabled. */
export function getGoneReason(resource: { state: string | null }): string | undefined {
  if (!isGone(resource)) return undefined;
  return resource.state === 'deleted'
    ? 'It is deleted. The emulator lists it until it restarts.'
    : 'It is being deleted.';
}
