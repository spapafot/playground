import { afterAll, expect, it, vi } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../test/live-emulator.js';
import type { DnssecDto, KeySigningKeyDto } from './dnssec/dnssec-service.js';
import type { ChangeBatchDto, RecordChangeDto } from './features/features-service.js';
import type { HostedZoneDetail } from './hosted-zones/hosted-zones-service.js';
import type { RecordDto } from './records/record-types.js';
import {
  CREATED,
  createRecords,
  createZone,
  deleteCreatedZones,
  errorOf,
  listRecords,
  NO_CONTENT,
  read,
  record,
  send,
  TIMEOUT_MS,
} from './route53-live-zones.js';

afterAll(deleteCreatedZones, TIMEOUT_MS);

const zonePath = (zone: HostedZoneDetail, path = '') => `/hosted-zones/${zone.id}${path}`;
const readZone = async (zone: HostedZoneDetail) =>
  (await read<{ hostedZone: HostedZoneDetail }>(zonePath(zone))).hostedZone;

/** The stored records that have the given fields: a deletion names a record as it is stored. */
async function storedRecords(
  zone: HostedZoneDetail,
  fields: Partial<Pick<RecordDto, 'name' | 'setIdentifier'>>,
): Promise<RecordDto[]> {
  const found = (await listRecords(zone)).filter((stored) =>
    Object.entries(fields).every(([field, value]) => stored[field as keyof RecordDto] === value),
  );
  expect(found).toHaveLength(1);
  return found;
}

async function expectDone(method: string, path: string, body?: unknown): Promise<void> {
  const response = await send(method, path, body);
  expect(response.status, await response.text()).toBe(NO_CONTENT);
}

/** A key of KMS can't be deleted at once, only scheduled. */
async function discardKmsKey(arn: string, alias: string): Promise<void> {
  const keyId = arn.split('/').at(-1) ?? '';
  const post = (path: string, body: unknown) =>
    liveApp().request(`/api/kms${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  await liveApp().request(`/api/kms/aliases/${encodeURIComponent(alias)}`, { method: 'DELETE' });
  await post(`/keys/${keyId}/deletion`, { pendingWindowInDays: 7 });
}

describeLive('Route 53 guardrails and protections', () => {
  it(
    'should refuse to delete the target of an alias, and keep both records',
    async () => {
      // Arrange
      const zone = await createZone({ tier: 'ADVANCED' });
      const target = record({ name: `www.${zone.name}` });
      const alias = record({
        name: `shop.${zone.name}`,
        ttl: null,
        values: [],
        alias: {
          hostedZoneId: zone.id,
          dnsName: target.name,
          evaluateTargetHealth: false,
        },
      });
      await createRecords(zone, [target]);
      await createRecords(zone, [alias]);
      const guardrails = { ALIAS_TARGET_CHECK: 'ENABLED' };
      await expectDone('PUT', zonePath(zone, '/guardrails'), { guardrails });

      // Act
      const deletion = await send('POST', zonePath(zone, '/records/delete'), {
        records: await storedRecords(zone, { name: target.name }),
      });

      // Assert
      expect(deletion.status).toBeGreaterThanOrEqual(400);
      expect((await errorOf(deletion)).message).toContain('ALIAS_TARGET_CHECK');
      expect(await listRecords(zone)).toHaveLength(4);
    },
    TIMEOUT_MS,
  );

  it(
    'should refuse to change a protected record, also one of a routing policy',
    async () => {
      // Arrange
      const zone = await createZone();
      const name = `shares.${zone.name}`;
      const heavy = record({
        name,
        setIdentifier: 'heavy',
        routing: { policy: 'weighted', weight: 75 },
      });
      const light = { ...heavy, setIdentifier: 'light', values: ['203.0.113.2'] };
      await createRecords(zone, [heavy, light]);
      const key = { recordName: name, recordType: 'A' };
      await expectDone('POST', zonePath(zone, '/record-protections'), {
        protections: [{ ...key, comment: 'Keep' }],
      });

      // Act
      const deletion = await send('POST', zonePath(zone, '/records/delete'), {
        records: await storedRecords(zone, { setIdentifier: 'light' }),
      });

      // Assert
      expect(deletion.status).toBeGreaterThanOrEqual(400);
      expect((await errorOf(deletion)).message).toMatch(/protect/i);
      expect(await listRecords(zone)).toHaveLength(4);
      const { protections } = await read<{ protections: unknown[] }>(
        zonePath(zone, '/record-protections'),
      );
      expect(protections).toEqual([{ ...key, comment: 'Keep' }]);
      await expectDone('POST', zonePath(zone, '/record-protections/delete'), {
        protections: [key],
      });
    },
    TIMEOUT_MS,
  );
});

describeLive('Route 53 zone settings', () => {
  it(
    'should record the changes of an advanced zone',
    async () => {
      // Arrange
      const zone = await createZone();
      await expectDone('PUT', zonePath(zone, '/tier'), { tier: 'ADVANCED' });

      // Act
      await createRecords(zone, [record({ name: `www.${zone.name}` })]);

      // Assert
      const { changeBatches } = await read<{ changeBatches: ChangeBatchDto[] }>(
        zonePath(zone, '/change-batches'),
      );
      const { recordChanges } = await read<{ recordChanges: RecordChangeDto[] }>(
        zonePath(zone, '/record-changes'),
      );
      const change = recordChanges.find((entry) => entry.record.name === `www.${zone.name}`);
      expect(change?.action).toBe('CREATE');
      expect(changeBatches.map(({ changeId }) => changeId)).toContain(change?.changeId);
      await expectDone('PUT', zonePath(zone, '/tier'), { tier: 'STANDARD' });
      expect((await readZone(zone)).changeHistory.isEnabled).toBe(false);
    },
    TIMEOUT_MS,
  );

  it(
    'should enable accelerated recovery',
    async () => {
      // Arrange
      const zone = await createZone();

      // Act
      await expectDone('PUT', zonePath(zone, '/accelerated-recovery'), { isEnabled: true });

      // Assert
      await vi.waitFor(
        async () => expect((await readZone(zone)).acceleratedRecovery.status).toBe('ENABLED'),
        { timeout: 10_000, interval: 500 },
      );
    },
    TIMEOUT_MS,
  );

  it(
    'should sign a zone with a new key and take the key away again',
    async () => {
      // Arrange
      const zone = await createZone();
      const alias = uniqueName('pg-r53-live');
      const name = 'live_ksk';
      const readDnssec = async () =>
        (await read<{ dnssec: DnssecDto }>(zonePath(zone, '/dnssec'))).dnssec;

      // Act
      await expectDone('POST', zonePath(zone, '/dnssec/enable'), {
        newKey: { name, kmsKey: { newAlias: alias } },
      });
      const signing = await readDnssec();
      await discardKmsKey(signing.keySigningKeys[0]?.kmsKeyArn ?? '', alias);

      // Assert
      expect(signing).toMatchObject({
        status: 'SIGNING',
        keySigningKeys: [{ name, status: 'ACTIVE' }],
      });
      expect(signing.keySigningKeys[0]?.dsRecord).toMatch(/^\d+ 13 2 [0-9A-F]{64}$/i);
      const keyPath = zonePath(zone, `/key-signing-keys/${name}`);
      expect((await send('DELETE', keyPath)).status).toBeGreaterThanOrEqual(400);
      await expectDone('POST', zonePath(zone, '/dnssec/disable'));
      await expectDone('PUT', `${keyPath}/status`, { isActive: false });
      await expectDone('DELETE', keyPath);
      expect(await readDnssec()).toMatchObject({ status: 'NOT_SIGNING', keySigningKeys: [] });
    },
    TIMEOUT_MS,
  );

  it(
    'should answer the creation of a key with the key',
    async () => {
      // Arrange
      const zone = await createZone();
      const alias = uniqueName('pg-r53-live');

      // Act
      const creation = await send('POST', zonePath(zone, '/key-signing-keys'), {
        name: 'live_ksk',
        isActive: false,
        kmsKey: { newAlias: alias },
      });

      // Assert
      const { keySigningKey } = (await creation.json()) as { keySigningKey: KeySigningKeyDto };
      await discardKmsKey(keySigningKey.kmsKeyArn, alias);
      expect(creation.status).toBe(CREATED);
      expect(keySigningKey).toMatchObject({ name: 'live_ksk', status: 'INACTIVE' });
      await expectDone('DELETE', zonePath(zone, '/key-signing-keys/live_ksk'));
    },
    TIMEOUT_MS,
  );
});
