import { z } from 'zod';

const NOT_FOUND = 404;
const CONFLICT = 409;

/** The body of the routes that delete several named configurations at once. */
export const deleteNamesSchema = z.object({ names: z.array(z.string().min(1)).min(1) });

function namedItemError(name: string, message: string, httpStatusCode: number): Error {
  return Object.assign(new Error(message), { name, $metadata: { httpStatusCode } });
}

interface SaveNamedOptions<Item> {
  items: readonly Item[];
  getName: (item: Item) => string;
  saved: Item;
  /** The name of the item to replace, or null to add a new one. */
  previousName: string | null;
  /** In lower case, for example "lifecycle rule". */
  itemLabel: string;
}

/**
 * S3 keeps event notifications, lifecycle rules and replication rules in one document per bucket,
 * so a change reads the list and writes it back with one item added or replaced.
 */
export function saveNamed<Item>({
  items,
  getName,
  saved,
  previousName,
  itemLabel,
}: SaveNamedOptions<Item>): Item[] {
  const names = items.map(getName);
  const savedName = getName(saved);
  if (previousName !== null && !names.includes(previousName)) {
    throw noSuchItemError(itemLabel, previousName);
  }
  if (savedName !== previousName && names.includes(savedName)) {
    throw namedItemError(
      'ConfigurationAlreadyExists',
      `The bucket already has the ${itemLabel} "${savedName}".`,
      CONFLICT,
    );
  }
  if (previousName === null) return [...items, saved];
  return items.map((item) => (getName(item) === previousName ? saved : item));
}

export function noSuchItemError(itemLabel: string, name: string): Error {
  return namedItemError(
    'NoSuchConfiguration',
    `The bucket has no ${itemLabel} "${name}".`,
    NOT_FOUND,
  );
}
