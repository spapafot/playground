import { z } from 'zod';
import { assertLoadedState } from '../shared/loaded-state.js';
import { isAwsError } from './s3-common.js';

const NOT_FOUND = 404;
const CONFLICT = 409;

/** The body of the routes that delete several named configurations at once. */
export const deleteNamesSchema = z.object({ names: z.array(z.string().min(1)).min(1) });

function namedItemError(name: string, message: string, httpStatusCode: number): Error {
  return Object.assign(new Error(message), { name, $metadata: { httpStatusCode } });
}

export function noSuchItemError(itemLabel: string, name: string): Error {
  return namedItemError(
    'NoSuchConfiguration',
    `The bucket has no ${itemLabel} "${name}".`,
    NOT_FOUND,
  );
}

function itemExistsError(itemLabel: string, name: string, ownerLabel = 'bucket'): Error {
  return namedItemError(
    'ConfigurationAlreadyExists',
    `The ${ownerLabel} already has the ${itemLabel} "${name}".`,
    CONFLICT,
  );
}

function assertLoadedItem(itemLabel: string, name: string, loaded: unknown, stored: unknown): void {
  assertLoadedState(`The ${itemLabel} "${name}"`, loaded, stored ?? null);
}

interface SaveNamedOptions<Item, State> {
  items: readonly Item[];
  getName: (item: Item) => string;
  /** The new item. The stored one is passed in, so that settings the form doesn't know stay. */
  toSaved: (stored: Item | undefined) => Item;
  /** The name of the item to replace, or null to add a new one. */
  previousName: string | null;
  /** In lower case, for example "lifecycle rule". */
  itemLabel: string;
  /** The item as the GET route answers it. */
  toState: (item: Item) => State;
  /**
   * The item as the page last read it, null when it was deleted by then. A save from an older
   * state is refused. Without it nothing is compared.
   */
  loaded?: State | null | undefined;
}

/**
 * S3 keeps event notifications, lifecycle rules and replication rules in one document per bucket,
 * so a change reads the list and writes it back with one item added or replaced.
 */
export function saveNamed<Item, State>({
  items,
  getName,
  toSaved,
  previousName,
  itemLabel,
  toState,
  loaded,
}: SaveNamedOptions<Item, State>): Item[] {
  const stored = items.find((item) => previousName !== null && getName(item) === previousName);
  if (previousName !== null) {
    if (!stored && loaded === undefined) throw noSuchItemError(itemLabel, previousName);
    assertLoadedItem(itemLabel, previousName, loaded, stored && toState(stored));
  }
  const saved = toSaved(stored);
  const savedName = getName(saved);
  if (items.some((item) => item !== stored && getName(item) === savedName)) {
    throw itemExistsError(itemLabel, savedName);
  }
  if (!stored) return [...items, saved];
  return items.map((item) => (item === stored ? saved : item));
}

/** Reads a configuration that S3 stores under its name; undefined when there is none. */
export async function readNamedConfiguration<Configuration>(
  read: () => Promise<Configuration | undefined>,
): Promise<Configuration | undefined> {
  try {
    return await read();
  } catch (error) {
    if (isAwsError(error, 'NoSuchConfiguration')) return undefined;
    throw error;
  }
}

interface LoadedConfigurationOptions<State> {
  /** In lower case, for example "inventory configuration". */
  itemLabel: string;
  name: string;
  /** What has the configuration, "bucket" unless it is something else. */
  ownerLabel?: string;
  /**
   * The configuration as the page last read it, null when the page adds one. Without it nothing
   * is compared.
   */
  loaded: State | null | undefined;
  /** The same of a fresh read. */
  stored: State | undefined;
}

/**
 * S3 stores each of these configurations on its own, and a put creates or replaces it. This keeps
 * a new one from replacing another with its name, and an edit from undoing a newer change.
 */
export function assertLoadedConfiguration<State>({
  itemLabel,
  name,
  ownerLabel,
  loaded,
  stored,
}: LoadedConfigurationOptions<State>): void {
  if (loaded === null && stored !== undefined) throw itemExistsError(itemLabel, name, ownerLabel);
  assertLoadedItem(itemLabel, name, loaded, stored);
}
