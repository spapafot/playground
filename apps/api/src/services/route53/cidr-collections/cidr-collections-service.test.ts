import {
  ChangeCidrCollectionCommand,
  CreateCidrCollectionCommand,
  DeleteCidrCollectionCommand,
  ListCidrBlocksCommand,
  ListCidrCollectionsCommand,
  Route53Client,
} from '@aws-sdk/client-route-53';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createCidrCollectionsService } from './cidr-collections-service.js';

const COLLECTION_ID = 'c0000000-0000-0000-0000-000000000001';
const route53Mock = mockClient(Route53Client);
const service = createCidrCollectionsService(() => new Route53Client({}));

function storeBlocks(...blocks: Array<[LocationName: string, CidrBlock: string]>): void {
  route53Mock.on(ListCidrCollectionsCommand).resolves({
    CidrCollections: [{ Id: COLLECTION_ID, Arn: 'arn', Name: 'offices', Version: 3 }],
  });
  route53Mock.on(ListCidrBlocksCommand).resolves({
    CidrBlocks: blocks.map(([LocationName, CidrBlock]) => ({ LocationName, CidrBlock })),
  });
}

function sentChanges() {
  return route53Mock
    .commandCalls(ChangeCidrCollectionCommand)
    .map(({ args: [command] }) => command.input);
}

beforeEach(() => {
  route53Mock.reset();
  route53Mock.on(ChangeCidrCollectionCommand).resolves({ Id: 'change' });
});

describe('listCollections', () => {
  it('should group the blocks by location', async () => {
    // Arrange
    storeBlocks(
      ['athens', '192.0.2.0/25'],
      ['berlin', '198.51.100.0/24'],
      ['athens', '2001:db8::/48'],
    );

    // Act
    const collections = await service.listCollections();

    // Assert
    expect(collections).toEqual([
      {
        id: COLLECTION_ID,
        arn: 'arn',
        name: 'offices',
        version: 3,
        locations: [
          { name: 'athens', cidrBlocks: ['192.0.2.0/25', '2001:db8::/48'] },
          { name: 'berlin', cidrBlocks: ['198.51.100.0/24'] },
        ],
      },
    ]);
  });
});

describe('saveLocations', () => {
  it('should send only the changed blocks, with the version they are based on', async () => {
    // Arrange
    storeBlocks(['athens', '192.0.2.0/25'], ['berlin', '198.51.100.0/24']);

    // Act
    await service.saveLocations(COLLECTION_ID, {
      loaded: [
        { name: 'athens', cidrBlocks: ['192.0.2.0/25'] },
        { name: 'berlin', cidrBlocks: ['198.51.100.0/24'] },
      ],
      locations: [{ name: 'athens', cidrBlocks: ['192.0.2.0/25', '203.0.113.0/24'] }],
    });

    // Assert
    expect(sentChanges()).toEqual([
      {
        Id: COLLECTION_ID,
        CollectionVersion: 3,
        Changes: [
          { LocationName: 'berlin', Action: 'DELETE_IF_EXISTS', CidrList: ['198.51.100.0/24'] },
          { LocationName: 'athens', Action: 'PUT', CidrList: ['203.0.113.0/24'] },
        ],
      },
    ]);
  });

  it('should keep a location that was added elsewhere since the form was opened', async () => {
    // Arrange
    storeBlocks(['athens', '192.0.2.0/25'], ['paris', '203.0.113.0/24']);
    const athens = { name: 'athens', cidrBlocks: ['192.0.2.0/25'] };

    // Act
    await service.saveLocations(COLLECTION_ID, { loaded: [athens], locations: [athens] });

    // Assert
    expect(sentChanges()).toEqual([]);
  });

  it('should refuse to save a collection that was removed', async () => {
    // Arrange
    route53Mock.on(ListCidrCollectionsCommand).resolves({ CidrCollections: [] });

    // Act and assert
    await expect(
      service.saveLocations(COLLECTION_ID, { loaded: [], locations: [] }),
    ).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
  });
});

describe('createCollection', () => {
  it('should remove the new collection when Route 53 refuses one of its blocks', async () => {
    // Arrange
    route53Mock.on(CreateCidrCollectionCommand).resolves({ Collection: { Id: COLLECTION_ID } });
    route53Mock.on(ListCidrBlocksCommand).resolves({ CidrBlocks: [] });
    route53Mock.on(ChangeCidrCollectionCommand).rejects(new Error('Invalid CIDR Prefix'));

    // Act
    const creation = service.createCollection('offices', [
      { name: 'athens', cidrBlocks: ['203.0.113.1/24'] },
    ]);

    // Assert
    await expect(creation).rejects.toThrow('Invalid CIDR Prefix');
    expect(route53Mock.commandCalls(DeleteCidrCollectionCommand)).toHaveLength(1);
  });
});

describe('deleteCollection', () => {
  it('should empty the collection first', async () => {
    // Arrange
    storeBlocks(['athens', '192.0.2.0/25']);

    // Act
    await service.deleteCollection(COLLECTION_ID);

    // Assert
    expect(sentChanges().map(({ Changes }) => Changes)).toEqual([
      [{ LocationName: 'athens', Action: 'DELETE_IF_EXISTS', CidrList: ['192.0.2.0/25'] }],
    ]);
    expect(route53Mock.commandCalls(DeleteCidrCollectionCommand)).toHaveLength(1);
  });

  it('should put the blocks back when the collection is not deleted', async () => {
    // Arrange
    storeBlocks(['athens', '192.0.2.0/25']);
    route53Mock.on(DeleteCidrCollectionCommand).rejects(new Error('The collection is in use'));

    // Act
    const deletion = service.deleteCollection(COLLECTION_ID);

    // Assert
    await expect(deletion).rejects.toThrow('The collection is in use');
    expect(sentChanges().at(-1)?.Changes).toEqual([
      { LocationName: 'athens', Action: 'PUT', CidrList: ['192.0.2.0/25'] },
    ]);
  });
});
