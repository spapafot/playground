import {
  ChangeCidrCollectionCommand,
  type CidrCollectionChange,
  CreateCidrCollectionCommand,
  DeleteCidrCollectionCommand,
  paginateListCidrBlocks,
  paginateListCidrCollections,
  type Route53Client,
} from '@aws-sdk/client-route-53';
import { randomUUID } from 'node:crypto';
import { changedSinceOpenedError } from '../../shared/loaded-state.js';
import { readEach } from '../../shared/read-each.js';
import { withRollback } from '../../shared/with-rollback.js';
import { withReason } from '../route53-errors.js';

/** The most CIDR blocks that Route 53 takes in one call. */
const BLOCKS_PER_CALL = 1000;

export interface CidrLocation {
  name: string;
  cidrBlocks: string[];
}

export interface CidrCollectionDto {
  id: string;
  arn: string;
  name: string;
  version: number;
  locations: CidrLocation[];
}

export interface CidrLocationsEdit {
  locations: CidrLocation[];
  /** The locations that the form was opened with. */
  loaded: CidrLocation[];
}

function toBlockKeys(locations: readonly CidrLocation[]): Map<string, [string, string]> {
  return new Map(
    locations.flatMap(({ name, cidrBlocks }) =>
      cidrBlocks.map((block) => [JSON.stringify([name, block]), [name, block] as [string, string]]),
    ),
  );
}

/** The changes for these blocks, one entry for each location. */
function toChanges(
  action: 'PUT' | 'DELETE_IF_EXISTS',
  blocks: Iterable<[string, string]>,
): CidrCollectionChange[] {
  const byLocation = new Map<string, string[]>();
  for (const [name, block] of blocks) {
    byLocation.set(name, [...(byLocation.get(name) ?? []), block]);
  }
  return [...byLocation].map(([LocationName, CidrList]) => ({
    LocationName,
    Action: action,
    CidrList,
  }));
}

export function createCidrCollectionsService(getClient: () => Route53Client) {
  async function readLocations(collectionId: string): Promise<CidrLocation[]> {
    const blocksByLocation = new Map<string, string[]>();
    for await (const page of paginateListCidrBlocks(
      { client: getClient() },
      { CollectionId: collectionId },
    )) {
      for (const { LocationName = '', CidrBlock = '' } of page.CidrBlocks ?? []) {
        blocksByLocation.set(LocationName, [
          ...(blocksByLocation.get(LocationName) ?? []),
          CidrBlock,
        ]);
      }
    }
    return [...blocksByLocation].map(([name, cidrBlocks]) => ({ name, cidrBlocks }));
  }

  async function listCollections(): Promise<CidrCollectionDto[]> {
    const collections: Array<Omit<CidrCollectionDto, 'locations'>> = [];
    for await (const page of paginateListCidrCollections({ client: getClient() }, {})) {
      collections.push(
        ...(page.CidrCollections ?? []).map((collection) => ({
          id: collection.Id ?? '',
          arn: collection.Arn ?? '',
          name: collection.Name ?? '',
          version: collection.Version ?? 0,
        })),
      );
    }
    return readEach(collections, async (collection) => ({
      ...collection,
      locations: await readLocations(collection.id),
    }));
  }

  async function changeBlocks(
    collectionId: string,
    changes: CidrCollectionChange[],
    version?: number,
  ): Promise<void> {
    await withReason(
      getClient().send(
        new ChangeCidrCollectionCommand({
          Id: collectionId,
          CollectionVersion: version,
          Changes: changes,
        }),
      ),
    );
  }

  async function deleteCollection(collectionId: string): Promise<void> {
    const locations = await readLocations(collectionId);
    // Route 53 deletes only an empty collection
    const changes = toChanges('DELETE_IF_EXISTS', toBlockKeys(locations).values());
    await withRollback(async (onFailure) => {
      if (changes.length > 0) {
        await changeBlocks(collectionId, changes);
        onFailure(() =>
          changeBlocks(collectionId, toChanges('PUT', toBlockKeys(locations).values())),
        );
      }
      await withReason(getClient().send(new DeleteCidrCollectionCommand({ Id: collectionId })));
    });
  }

  async function createCollection(name: string, locations: CidrLocation[]): Promise<string> {
    return withRollback(async (onFailure) => {
      const response = await withReason(
        getClient().send(
          new CreateCidrCollectionCommand({ Name: name, CallerReference: randomUUID() }),
        ),
      );
      const collectionId = response.Collection?.Id ?? '';
      onFailure(() => deleteCollection(collectionId));
      const changes = toChanges('PUT', toBlockKeys(locations).values());
      if (changes.length > 0) await changeBlocks(collectionId, changes);
      return collectionId;
    });
  }

  /** Adds and removes the blocks that the user changed. All of them go in one call. */
  async function saveLocations(
    collectionId: string,
    { locations, loaded }: CidrLocationsEdit,
  ): Promise<void> {
    const collection = (await listCollections()).find(({ id }) => id === collectionId);
    if (!collection) throw changedSinceOpenedError('The CIDR collection', 'was removed');
    const [current, before, after] = [collection.locations, loaded, locations].map(toBlockKeys) as [
      Map<string, [string, string]>,
      Map<string, [string, string]>,
      Map<string, [string, string]>,
    ];
    const removed = [...before].filter(([key]) => !after.has(key) && current.has(key));
    const added = [...after].filter(([key]) => !before.has(key) && !current.has(key));
    const changes = [
      ...toChanges(
        'DELETE_IF_EXISTS',
        removed.map(([, block]) => block),
      ),
      ...toChanges(
        'PUT',
        added.map(([, block]) => block),
      ),
    ];
    if (changes.length === 0) return;
    if (removed.length + added.length > BLOCKS_PER_CALL) {
      throw Object.assign(new Error(`Change at most ${BLOCKS_PER_CALL} CIDR blocks in one save.`), {
        name: 'LimitsExceeded',
        $metadata: { httpStatusCode: 400 },
      });
    }
    await changeBlocks(collectionId, changes, collection.version);
  }

  return { listCollections, createCollection, saveLocations, deleteCollection };
}

export type CidrCollectionsService = ReturnType<typeof createCidrCollectionsService>;
