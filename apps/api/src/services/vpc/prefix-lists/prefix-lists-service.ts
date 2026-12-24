import {
  type AddPrefixListEntry,
  CreateManagedPrefixListCommand,
  DeleteManagedPrefixListCommand,
  DescribeManagedPrefixListsCommand,
  type EC2Client,
  type ManagedPrefixList,
  ModifyManagedPrefixListCommand,
  type ModifyManagedPrefixListRequest,
  paginateDescribeManagedPrefixLists,
  paginateGetManagedPrefixListAssociations,
  paginateGetManagedPrefixListEntries,
  RestoreManagedPrefixListVersionCommand,
} from '@aws-sdk/client-ec2';
import { type Ec2Tag, toTags } from '../../ec2/ec2-mappers.js';
import { assertUnchanged } from '../stale-edits.js';
import { invalidInputError, notFoundError, VpcRequestError } from '../vpc-errors.js';
import { collect } from '../vpc-pages.js';
import { nameTagSpecifications } from '../vpc-tags.js';
import { waitUntil } from '../vpcs/wait.js';

const AWS_OWNER = 'AWS';
const IN_PROGRESS_SUFFIX = '-in-progress';
const FAILED_SUFFIX = '-failed';
/** What one ModifyManagedPrefixList call adds or removes. */
const MAX_CHANGES = 100;

export type PrefixListAddressFamily = 'IPv4' | 'IPv6';

export interface PrefixListSummary {
  prefixListId: string;
  name: string | null;
  arn: string | null;
  addressFamily: string | null;
  /** Null for the lists of AWS, like the version. */
  maxEntries: number | null;
  state: string | null;
  stateMessage: string | null;
  version: number | null;
  ownerId: string | null;
  /** The lists of AWS are read-only. */
  isAwsManaged: boolean;
  tags: Ec2Tag[];
}

export interface PrefixListEntry {
  cidr: string;
  description: string | null;
}

/** The entries and the version they belong to, null for a list of AWS. */
export interface PrefixListContents {
  version: number | null;
  entries: PrefixListEntry[];
}

export interface PrefixListAssociation {
  resourceId: string;
  ownerId: string | null;
}

export interface CreatePrefixListInput {
  name: string;
  addressFamily: PrefixListAddressFamily;
  maxEntries: number;
  entries: PrefixListEntry[];
  tags: Ec2Tag[];
}

/** What to change. The name or the entries stay when they are left out. */
export interface UpdatePrefixListInput {
  name?: string;
  contents?: {
    entries: PrefixListEntry[];
    /** The version the entries were edited from; an older one is refused. */
    version: number;
  };
}

export interface RestorePrefixListInput {
  /** The version whose entries come back. */
  version: number;
  /** The current version that the page showed; an older one is refused. */
  currentVersion: number;
}

export function toPrefixListSummary(list: ManagedPrefixList): PrefixListSummary {
  return {
    prefixListId: list.PrefixListId ?? '',
    name: list.PrefixListName ?? null,
    arn: list.PrefixListArn ?? null,
    addressFamily: list.AddressFamily ?? null,
    maxEntries: list.MaxEntries ?? null,
    state: list.State ?? null,
    stateMessage: list.StateMessage ?? null,
    version: list.Version ?? null,
    ownerId: list.OwnerId ?? null,
    isAwsManaged: list.OwnerId === AWS_OWNER,
    tags: toTags(list.Tags),
  };
}

function toAddEntry({ cidr, description }: PrefixListEntry): AddPrefixListEntry {
  return { Cidr: cidr, Description: description ?? undefined };
}

export async function listPrefixLists(client: EC2Client): Promise<PrefixListSummary[]> {
  const lists = await collect(
    paginateDescribeManagedPrefixLists({ client }, {}),
    (page) => page.PrefixLists,
  );
  return lists.map(toPrefixListSummary);
}

export async function getPrefixList(
  client: EC2Client,
  prefixListId: string,
): Promise<PrefixListSummary> {
  const output = await client.send(
    new DescribeManagedPrefixListsCommand({ PrefixListIds: [prefixListId] }),
  );
  const list = output.PrefixLists?.[0];
  if (!list) throw notFoundError('InvalidPrefixListID.NotFound', 'prefix list', prefixListId);
  return toPrefixListSummary(list);
}

/** The entries of a version. Only the lists of AWS have none. */
async function listPrefixListEntries(
  client: EC2Client,
  prefixListId: string,
  version: number | undefined,
): Promise<PrefixListEntry[]> {
  const entries = await collect(
    paginateGetManagedPrefixListEntries(
      { client },
      { PrefixListId: prefixListId, TargetVersion: version },
    ),
    (page) => page.Entries,
  );
  return entries.map((entry) => ({
    cidr: entry.Cidr ?? '',
    description: entry.Description || null,
  }));
}

/**
 * The entries of a version, the current one by default. They are read by the number of their
 * version, so a change between the two calls cannot put new entries next to an old version.
 */
export async function getPrefixListContents(
  client: EC2Client,
  prefixListId: string,
  requestedVersion?: number,
): Promise<PrefixListContents> {
  const version = requestedVersion ?? (await getPrefixList(client, prefixListId)).version;
  const entries = await listPrefixListEntries(client, prefixListId, version ?? undefined);
  return { version, entries };
}

/** The route tables and security groups that use the list. */
export async function listPrefixListAssociations(
  client: EC2Client,
  prefixListId: string,
): Promise<PrefixListAssociation[]> {
  const associations = await collect(
    paginateGetManagedPrefixListAssociations({ client }, { PrefixListId: prefixListId }),
    (page) => page.PrefixListAssociations,
  );
  return associations.map((association) => ({
    resourceId: association.ResourceId ?? '',
    ownerId: association.ResourceOwner ?? null,
  }));
}

/** A list takes no change while another one runs, so every change waits for its end. */
async function waitForPrefixList(
  client: EC2Client,
  prefixListId: string,
): Promise<PrefixListSummary> {
  let list = await getPrefixList(client, prefixListId);
  await waitUntil(async () => {
    if (!list.state?.endsWith(IN_PROGRESS_SUFFIX)) return true;
    list = await getPrefixList(client, prefixListId);
    return !list.state?.endsWith(IN_PROGRESS_SUFFIX);
  }, `the prefix list ${prefixListId}`);
  if (list.state?.endsWith(FAILED_SUFFIX)) {
    throw new VpcRequestError(
      'IncorrectState',
      list.stateMessage ?? `The change of the prefix list ${prefixListId} failed.`,
    );
  }
  return list;
}

export async function createPrefixList(
  client: EC2Client,
  input: CreatePrefixListInput,
): Promise<PrefixListSummary> {
  const output = await client.send(
    new CreateManagedPrefixListCommand({
      PrefixListName: input.name,
      AddressFamily: input.addressFamily,
      MaxEntries: input.maxEntries,
      Entries: input.entries.map(toAddEntry),
      TagSpecifications: nameTagSpecifications('prefix-list', undefined, input.tags),
    }),
  );
  const prefixListId = output.PrefixList?.PrefixListId;
  if (!prefixListId) throw new Error('CreateManagedPrefixList returned no prefix list.');
  return waitForPrefixList(client, prefixListId);
}

export interface EntryChanges {
  added: PrefixListEntry[];
  removed: string[];
}

/** A new description means removing the entry and adding it again. */
export function planEntryChanges(
  current: readonly PrefixListEntry[],
  requested: readonly PrefixListEntry[],
): EntryChanges {
  const isKept = (entry: PrefixListEntry, others: readonly PrefixListEntry[]) =>
    others.some((other) => other.cidr === entry.cidr && other.description === entry.description);
  return {
    added: requested.filter((entry) => !isKept(entry, current)),
    removed: current.filter((entry) => !isKept(entry, requested)).map((entry) => entry.cidr),
  };
}

async function modifyPrefixList(
  client: EC2Client,
  change: ModifyManagedPrefixListRequest & { PrefixListId: string },
): Promise<PrefixListSummary> {
  await client.send(new ModifyManagedPrefixListCommand(change));
  return waitForPrefixList(client, change.PrefixListId);
}

/** Refuses a change made from entries that are not the current ones any more. */
function assertCurrentVersion(list: PrefixListSummary, shownVersion: number): void {
  assertUnchanged(`The prefix list ${list.prefixListId}`, [`${list.version}`], [`${shownVersion}`]);
}

/**
 * Saves the name, the entries or both. Changed entries make a new version, and only from the
 * version that the page showed: EC2 checks it too, for a change that comes in between.
 */
export async function updatePrefixList(
  client: EC2Client,
  prefixListId: string,
  { name, contents }: UpdatePrefixListInput,
): Promise<void> {
  const list = await getPrefixList(client, prefixListId);
  if (contents) assertCurrentVersion(list, contents.version);
  const { added, removed } = contents
    ? planEntryChanges(
        await listPrefixListEntries(client, prefixListId, contents.version),
        contents.entries,
      )
    : { added: [], removed: [] };
  if (added.length > MAX_CHANGES || removed.length > MAX_CHANGES) {
    throw invalidInputError(`Add or remove up to ${MAX_CHANGES} entries at a time.`);
  }
  const hasNewName = name !== undefined && name !== list.name;
  const hasNewEntries = added.length > 0 || removed.length > 0;
  if (!hasNewName && !hasNewEntries) return;
  await modifyPrefixList(client, {
    PrefixListId: prefixListId,
    PrefixListName: hasNewName ? name : undefined,
    CurrentVersion: hasNewEntries ? contents?.version : undefined,
    AddEntries: added.length > 0 ? added.map(toAddEntry) : undefined,
    RemoveEntries: removed.length > 0 ? removed.map((cidr) => ({ Cidr: cidr })) : undefined,
  });
}

export async function resizePrefixList(
  client: EC2Client,
  prefixListId: string,
  maxEntries: number,
): Promise<void> {
  await modifyPrefixList(client, { PrefixListId: prefixListId, MaxEntries: maxEntries });
}

/** Makes a new version with the entries of an earlier one. */
export async function restorePrefixListVersion(
  client: EC2Client,
  prefixListId: string,
  { version, currentVersion }: RestorePrefixListInput,
): Promise<void> {
  assertCurrentVersion(await getPrefixList(client, prefixListId), currentVersion);
  await client.send(
    new RestoreManagedPrefixListVersionCommand({
      PrefixListId: prefixListId,
      PreviousVersion: version,
      CurrentVersion: currentVersion,
    }),
  );
  await waitForPrefixList(client, prefixListId);
}

export async function deletePrefixList(client: EC2Client, prefixListId: string): Promise<void> {
  await client.send(new DeleteManagedPrefixListCommand({ PrefixListId: prefixListId }));
}
