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

/** The same for a resource that may have no state, such as a network ACL. */
export function isGoneResource(resource: unknown): boolean {
  return (
    typeof resource === 'object' &&
    resource !== null &&
    'state' in resource &&
    typeof resource.state === 'string' &&
    isGone({ state: resource.state.toLowerCase() })
  );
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
