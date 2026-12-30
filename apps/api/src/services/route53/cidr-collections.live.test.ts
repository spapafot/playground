import { afterAll, expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../test/live-emulator.js';
import type {
  CidrCollectionDto,
  CidrLocation,
} from './cidr-collections/cidr-collections-service.js';
import type { HostedZoneDetail } from './hosted-zones/hosted-zones-service.js';
import type { RecordInput } from './records/record-types.js';
import {
  ask,
  createRecords,
  createZone,
  CREATED,
  deleteCreatedZones,
  errorOf,
  listRecords,
  NO_CONTENT,
  read,
  record,
  send,
  TIMEOUT_MS,
} from './route53-live-zones.js';

const OFFICE: CidrLocation = { name: 'office', cidrBlocks: ['192.0.2.0/24', '2001:db8::/32'] };
const DESK: CidrLocation = { name: 'desk', cidrBlocks: ['192.0.2.128/25'] };
const NS_AND_SOA = 2;
/** What each location answers. "*" is everybody else. */
const ANSWERS: readonly [string, string][] = [
  ['office', '198.51.100.1'],
  ['desk', '198.51.100.2'],
  ['*', '198.51.100.3'],
];
const collectionIds: string[] = [];

async function createCollection(locations: CidrLocation[]): Promise<string> {
  const response = await send('POST', '/cidr-collections', {
    name: uniqueName('pg-r53-live'),
    locations,
  });
  const body = (await response.json()) as { collectionId: string };
  expect(response.status, JSON.stringify(body)).toBe(CREATED);
  collectionIds.push(body.collectionId);
  return body.collectionId;
}

async function readLocations(collectionId: string): Promise<CidrLocation[]> {
  const { cidrCollections } = await read<{ cidrCollections: CidrCollectionDto[] }>(
    '/cidr-collections',
  );
  const locations = cidrCollections.find(({ id }) => id === collectionId)?.locations ?? [];
  return [...locations].sort((first, second) => first.name.localeCompare(second.name));
}

function whereRecords(zone: HostedZoneDetail, collectionId: string): RecordInput[] {
  return ANSWERS.map(([locationName, value]) =>
    record({
      name: `where.${zone.name}`,
      setIdentifier: locationName === '*' ? 'default' : locationName,
      values: [value],
      routing: { policy: 'ip-based', collectionId, locationName },
    }),
  );
}

async function askWhere(zone: HostedZoneDetail, clientSubnetIp: string): Promise<string[]> {
  const answer = await ask(zone, `where.${zone.name}`, { clientSubnetIp, clientSubnetMask: '32' });
  return answer.values;
}

describeLive('CIDR collections of Route 53', () => {
  afterAll(async () => {
    await deleteCreatedZones();
    for (const id of collectionIds) await send('DELETE', `/cidr-collections/${id}`);
  }, TIMEOUT_MS);

  it(
    'should answer a client by the smallest block of its address, and everybody else by default',
    async () => {
      // Arrange
      const collectionId = await createCollection([OFFICE, DESK]);
      const zone = await createZone();

      // Act
      await createRecords(zone, whereRecords(zone, collectionId));

      // Assert
      expect(await askWhere(zone, '192.0.2.5')).toEqual(['198.51.100.1']);
      expect(await askWhere(zone, '192.0.2.200')).toEqual(['198.51.100.2']);
      expect(await askWhere(zone, '203.0.113.9')).toEqual(['198.51.100.3']);
    },
    TIMEOUT_MS,
  );

  it(
    'should give the clients of a deleted location the next answer, and keep its record',
    async () => {
      // Arrange
      const collectionId = await createCollection([OFFICE, DESK]);
      const zone = await createZone();
      await createRecords(zone, whereRecords(zone, collectionId));

      // Act
      const removed = await send('PUT', `/cidr-collections/${collectionId}/locations`, {
        locations: [OFFICE],
        loaded: [OFFICE, DESK],
      });
      const afterLocation = await askWhere(zone, '192.0.2.200');
      const deleted = await send('DELETE', `/cidr-collections/${collectionId}`);
      const afterCollection = await askWhere(zone, '192.0.2.200');

      // Assert
      expect([removed.status, deleted.status]).toEqual([NO_CONTENT, NO_CONTENT]);
      expect(afterLocation).toEqual(['198.51.100.1']);
      expect(afterCollection).toEqual(['198.51.100.3']);
      expect(await listRecords(zone)).toHaveLength(NS_AND_SOA + ANSWERS.length);
    },
    TIMEOUT_MS,
  );

  it('should keep the blocks that somebody else added while a location was edited', async () => {
    // Arrange
    const collectionId = await createCollection([OFFICE]);
    const path = `/cidr-collections/${collectionId}/locations`;
    await send('PUT', path, { locations: [OFFICE, DESK], loaded: [OFFICE] });
    const edited = { name: 'office', cidrBlocks: ['2001:db8::/32', '203.0.113.0/24'] };

    // Act
    const response = await send('PUT', path, { locations: [edited], loaded: [OFFICE] });

    // Assert
    expect(response.status).toBe(NO_CONTENT);
    expect(await readLocations(collectionId)).toEqual([DESK, edited]);
  });

  it('should tell why a block is refused and keep the locations', async () => {
    // Arrange
    const collectionId = await createCollection([OFFICE]);

    // Act
    const response = await send('PUT', `/cidr-collections/${collectionId}/locations`, {
      locations: [OFFICE, { name: 'wrong', cidrBlocks: ['198.51.100.7/24'] }],
      loaded: [OFFICE],
    });

    // Assert
    expect(response.status).toBe(400);
    expect((await errorOf(response)).message).toContain('198.51.100.7/24');
    expect(await readLocations(collectionId)).toEqual([OFFICE]);
  });
});
