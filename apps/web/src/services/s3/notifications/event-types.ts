export interface EventTypeOption {
  event: string;
  label: string;
}

export interface EventTypeGroup {
  name: string;
  /** The wildcard event for the whole group; null when S3 has none. */
  all: EventTypeOption | null;
  events: EventTypeOption[];
}

/**
 * The console's event types, without the ones the emulator never sends: replication, lifecycle,
 * Intelligent-Tiering, reduced redundancy loss and the expiry of a restored object.
 */
export const EVENT_TYPE_GROUPS: EventTypeGroup[] = [
  {
    name: 'Object creation',
    all: { event: 's3:ObjectCreated:*', label: 'All object create events' },
    events: [
      { event: 's3:ObjectCreated:Put', label: 'Put' },
      { event: 's3:ObjectCreated:Post', label: 'Post' },
      { event: 's3:ObjectCreated:Copy', label: 'Copy' },
      { event: 's3:ObjectCreated:CompleteMultipartUpload', label: 'Multipart upload completed' },
    ],
  },
  {
    name: 'Object removal',
    all: { event: 's3:ObjectRemoved:*', label: 'All object removal events' },
    events: [
      { event: 's3:ObjectRemoved:Delete', label: 'Permanently deleted' },
      { event: 's3:ObjectRemoved:DeleteMarkerCreated', label: 'Delete marker created' },
    ],
  },
  {
    name: 'Object restore',
    all: { event: 's3:ObjectRestore:*', label: 'All restore object events' },
    events: [
      { event: 's3:ObjectRestore:Post', label: 'Restore initiated' },
      { event: 's3:ObjectRestore:Completed', label: 'Restore completed' },
    ],
  },
  {
    name: 'Object ACL',
    all: null,
    events: [{ event: 's3:ObjectAcl:Put', label: 'Object ACL events' }],
  },
  {
    name: 'Object tagging',
    all: { event: 's3:ObjectTagging:*', label: 'All object tagging events' },
    events: [
      { event: 's3:ObjectTagging:Put', label: 'Object tags added' },
      { event: 's3:ObjectTagging:Delete', label: 'Object tags deleted' },
    ],
  },
];

const LABELS = new Map(
  EVENT_TYPE_GROUPS.flatMap((group) => [...(group.all ? [group.all] : []), ...group.events]).map(
    ({ event, label }) => [event, label],
  ),
);

/** The console's name of an event, or the event itself for one the form doesn't offer. */
export function formatEventType(event: string): string {
  return LABELS.get(event) ?? event;
}

/** Ticks or clears one event. A group's wildcard replaces its single events: S3 refuses both. */
export function toggleEvent(
  selected: string[],
  group: EventTypeGroup,
  event: string,
  isChecked: boolean,
): string[] {
  const others = selected.filter((candidate) => candidate !== event);
  if (!isChecked) return others;
  const isWildcard = group.all?.event === event;
  const replaced = isWildcard ? group.events.map((option) => option.event) : [group.all?.event];
  return [...others.filter((candidate) => !replaced.includes(candidate)), event];
}
