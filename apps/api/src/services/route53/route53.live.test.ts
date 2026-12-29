import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive } from '../../test/live-emulator.js';
import type { HostedZoneDetail } from './hosted-zones/hosted-zones-service.js';
import type { RecordDto, RecordInput } from './records/record-types.js';
import {
  ask,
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

describeLive('Route 53 hosted zones', () => {
  it('should create, edit and delete a public zone', async () => {
    // Arrange
    const zone = await createZone({ description: 'First text', tags: { team: 'web' } });
    const loaded = { description: 'First text', tags: { team: 'web' } };

    // Act
    const update = await send('PUT', `/hosted-zones/${zone.id}`, {
      description: null,
      tags: { stage: 'test' },
      loaded,
    });

    // Assert
    expect(update.status).toBe(NO_CONTENT);
    const { hostedZone } = await read<{ hostedZone: HostedZoneDetail }>(`/hosted-zones/${zone.id}`);
    expect(hostedZone).toMatchObject({ description: null, recordCount: 2, tier: 'STANDARD' });
    expect(hostedZone.nameServers).toHaveLength(4);
    expect(await read(`/tags/hostedzone/${zone.id}`)).toEqual({ tags: { stage: 'test' } });
    expect((await send('DELETE', `/hosted-zones/${zone.id}`)).status).toBe(NO_CONTENT);
    expect((await send('GET', `/hosted-zones/${zone.id}`)).status).toBe(404);
  });

  it('should say why a zone with records of its own is not deleted', async () => {
    // Arrange
    const zone = await createZone();
    await createRecords(zone, [record({ name: `www.${zone.name}` })]);

    // Act
    const response = await send('DELETE', `/hosted-zones/${zone.id}`);

    // Assert
    expect(response.status).toBe(409);
    expect(await errorOf(response)).toMatchObject({
      code: 'HostedZoneNotEmpty',
      message: expect.stringContaining('Delete all non-default records') as string,
    });
  });
});

describeLive('Route 53 records', () => {
  let zone: HostedZoneDetail;

  beforeAll(async () => {
    zone = await createZone();
  }, TIMEOUT_MS);

  it('should return a record of each type as it was sent', async () => {
    // Arrange
    const longText = `"${'x'.repeat(255)}" "second string" "with \\"quotes\\" and ; and \\\\"`;
    const values: Array<[RecordInput['type'], string[]]> = [
      ['A', ['203.0.113.1', '203.0.113.2']],
      ['AAAA', ['2001:db8::1']],
      ['MX', ['10 mx.example.com', '20 mx2.example.com']],
      ['TXT', ['"v=spf1 -all"', longText, '""']],
      ['SPF', ['"v=spf1 ip4:192.0.2.0/24 -all"']],
      ['PTR', ['www.example.com']],
      ['SRV', ['1 10 5269 xmpp.example.com.']],
      ['NAPTR', ['100 50 "u" "E2U+sip" "!^.*$!sip:info@example.com!" .']],
      ['CAA', ['0 issue "ca.example.com"']],
      ['NS', ['ns1.example.com.', 'ns2.example.com.']],
      ['DS', ['12345 13 2 123456789ABCDEF67890123456789ABCDEF67890123456789ABCDEF123456789']],
      ['TLSA', ['3 1 1 d2abde240d7cd3ee6b4b28c54df034b97983a1d16e8a410e4561cb106618e971']],
      ['SSHFP', ['4 2 123456789ABCDEF67890123456789ABCDEF67890123456789ABCDEF123456789']],
      ['HTTPS', ['1 . alpn="h2,h3"']],
      ['SVCB', ['1 svc.example.com. port="8443"']],
      ['CNAME', ['www.example.com']],
    ];
    const records = values.map(([type, typeValues]) =>
      record({ name: `t-${type.toLowerCase()}.${zone.name}`, type, values: typeValues, ttl: 0 }),
    );
    records.push(record({ name: `*.${zone.name}` }));

    // Act
    await createRecords(zone, records);

    // Assert
    const stored = new Map((await listRecords(zone)).map((entry) => [entry.name, entry]));
    for (const sent of records) {
      expect(stored.get(sent.name), sent.type).toEqual({ ...sent, trafficPolicyInstanceId: null });
    }
  });

  it('should answer a record, a wildcard and a missing name', async () => {
    // Act
    const [address, wildcard, missing] = await Promise.all([
      ask(zone, `t-a.${zone.name}`),
      ask(zone, `anything.${zone.name}`),
      ask(zone, `t-mx.${zone.name}`),
    ]);

    // Assert
    expect(address.responseCode).toBe('NOERROR');
    expect([...address.values].sort()).toEqual(['203.0.113.1', '203.0.113.2']);
    expect(wildcard.values).toEqual(['203.0.113.1']);
    expect(missing.values).toEqual([]);
  });

  it('should follow an alias to another record of the zone', async () => {
    // Arrange
    const alias = {
      hostedZoneId: zone.id,
      dnsName: `t-a.${zone.name}`,
      evaluateTargetHealth: false,
    };
    await createRecords(zone, [
      record({ name: `pointer.${zone.name}`, alias, ttl: null, values: [] }),
    ]);

    // Act
    const answer = await ask(zone, `pointer.${zone.name}`);

    // Assert
    expect([...answer.values].sort()).toEqual(['203.0.113.1', '203.0.113.2']);
  });

  it('should answer only the weighted record that has a weight, and change only one', async () => {
    // Arrange
    const name = `shares.${zone.name}`;
    const weighted = (setIdentifier: string, weight: number, value: string) =>
      record({
        name,
        setIdentifier,
        values: [value],
        routing: { policy: 'weighted', weight },
      });
    await createRecords(zone, [
      weighted('heavy', 1, '203.0.113.10'),
      weighted('light', 0, '203.0.113.20'),
    ]);
    const light = (await listRecords(zone)).find((entry) => entry.setIdentifier === 'light')!;
    const answers = async () =>
      new Set(
        (await Promise.all([1, 2, 3, 4].map(() => ask(zone, name)))).flatMap((a) => a.values),
      );

    // Act
    const before = await answers();
    const update = await send('PUT', `/hosted-zones/${zone.id}/records`, {
      loaded: light,
      record: { ...weighted('spare', 1, '203.0.113.20') },
    });
    const heavy = (await listRecords(zone)).find((entry) => entry.setIdentifier === 'heavy')!;
    const removal = await send('POST', `/hosted-zones/${zone.id}/records/delete`, {
      records: [heavy],
    });

    // Assert
    expect(before).toEqual(new Set(['203.0.113.10']));
    expect(update.status, await update.text()).toBe(NO_CONTENT);
    expect(heavy).toMatchObject({ values: ['203.0.113.10'], routing: { weight: 1 }, ttl: 60 });
    expect(removal.status).toBe(NO_CONTENT);
    expect(await answers()).toEqual(new Set(['203.0.113.20']));
  });

  it('should change the TTL of all weighted records of a name together', async () => {
    // Arrange
    const weighted = (setIdentifier: string, weight: number) =>
      record({
        name: `group.${zone.name}`,
        setIdentifier,
        routing: { policy: 'weighted', weight },
      });
    const readGroup = async () =>
      (await listRecords(zone)).filter(({ name }) => name === `group.${zone.name}`);
    await createRecords(zone, [weighted('heavy', 3), weighted('light', 1)]);
    const before = await readGroup();
    const loaded = before.find(({ setIdentifier }) => setIdentifier === 'heavy')!;
    const other = before.find(({ setIdentifier }) => setIdentifier === 'light')!;
    const save = (loadedGroup: RecordDto[]) =>
      send('PUT', `/hosted-zones/${zone.id}/records`, {
        loaded,
        record: { ...weighted('heavy', 3), ttl: 120 },
        loadedGroup,
      });

    // Act
    const staleUpdate = await save([{ ...other, values: ['203.0.113.99'] }]);
    const afterStaleUpdate = await readGroup();
    const update = await save([other]);

    // Assert
    expect(staleUpdate.status).toBe(409);
    expect(afterStaleUpdate).toEqual(before);
    expect(update.status, await update.text()).toBe(NO_CONTENT);
    expect(await readGroup()).toEqual(before.map((entry) => ({ ...entry, ttl: 120 })));
  });

  it('should answer a geolocation record by the client subnet', async () => {
    // Arrange
    const name = `geo.${zone.name}`;
    const located = (setIdentifier: string, countryCode: string, value: string) =>
      record({
        name,
        setIdentifier,
        values: [value],
        routing: { policy: 'geolocation', continentCode: null, countryCode, subdivisionCode: null },
      });
    await createRecords(zone, [
      located('default', '*', '203.0.113.30'),
      located('us', 'US', '203.0.113.31'),
    ]);

    // Act
    const answer = await ask(zone, name, { clientSubnetIp: '203.0.113.1', clientSubnetMask: '24' });

    // Assert
    expect(['203.0.113.30', '203.0.113.31']).toContain(answer.values[0]);
  });

  it('should leave the zone as it was when one change of a batch is refused', async () => {
    // Arrange
    const before = await listRecords(zone);

    // Act
    const response = await send('POST', `/hosted-zones/${zone.id}/records`, {
      records: [
        record({ name: `good.${zone.name}` }),
        record({ name: `bad.${zone.name}`, values: ['192.0.2.300'] }),
      ],
    });

    // Assert
    expect(response.status).toBe(400);
    expect(await errorOf(response)).toMatchObject({
      code: 'InvalidChangeBatch',
      message: expect.stringContaining('192.0.2.300') as string,
    });
    expect(await listRecords(zone)).toEqual(before);
  });

  it('should keep the old record when the new name of an edit is taken', async () => {
    // Arrange
    const before = await listRecords(zone);
    const loaded = before.find((entry) => entry.name === `t-aaaa.${zone.name}`)!;
    const { trafficPolicyInstanceId, ...current } = loaded;
    void trafficPolicyInstanceId;

    // Act
    const response = await send('PUT', `/hosted-zones/${zone.id}/records`, {
      loaded,
      record: { ...current, name: `t-a.${zone.name}`, type: 'A', values: ['192.0.2.50'] },
    });

    // Assert
    expect(response.status).toBe(400);
    expect((await errorOf(response)).message).toContain('already exists');
    expect(await listRecords(zone)).toEqual(before);
  });

  it('should list the locations of the routing policies', async () => {
    // Act
    const [{ geoLocations }, { locations }] = await Promise.all([
      read<{ geoLocations: Array<{ name: string }> }>('/geo-locations'),
      read<{ locations: { regions: string[]; availabilityZones: object[] } }>('/locations'),
    ]);

    // Assert
    expect(geoLocations.map((location) => location.name)).toContain('Default');
    expect(locations.regions).toContain('us-east-1');
    expect(locations.availabilityZones).toContainEqual({
      zoneId: 'use1-az1',
      groupName: 'us-east-1-zg-1',
    });
  });
});
