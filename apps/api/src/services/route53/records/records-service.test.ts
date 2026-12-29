import {
  ChangeResourceRecordSetsCommand,
  CreateResourceRecordSetProtectionsCommand,
  ListGeoLocationsCommand,
  ListResourceRecordSetsCommand,
  type ResourceRecordSet,
  Route53Client,
  TestDNSAnswerCommand,
} from '@aws-sdk/client-route-53';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { toRecord } from './record-mappers.js';
import type { RecordDto, RecordInput } from './record-types.js';
import { createRecordsService } from './records-service.js';

const route53Mock = mockClient(Route53Client);
const service = createRecordsService(() => new Route53Client({}));

const HEAVY: ResourceRecordSet = {
  Name: 'shares.shop.test.',
  Type: 'A',
  SetIdentifier: 'heavy',
  Weight: 75,
  TTL: 45,
  ResourceRecords: [{ Value: '203.0.113.10' }],
  HealthCheckId: 'check-1',
};
const LIGHT: ResourceRecordSet = {
  ...HEAVY,
  SetIdentifier: 'light',
  Weight: 25,
  ResourceRecords: [{ Value: '203.0.113.20' }],
  HealthCheckId: undefined,
};
const TEXT: ResourceRecordSet = {
  Name: 'shop.test.',
  Type: 'TXT',
  TTL: 300,
  ResourceRecords: [
    { Value: '"v=spf1 -all"' },
    { Value: `"${'x'.repeat(255)}" "rest with \\"quotes\\" and  two blanks"` },
  ],
};
const ALIAS: ResourceRecordSet = {
  Name: '\\052.shop.test.',
  Type: 'A',
  AliasTarget: {
    HostedZoneId: 'Z35SXDOTRQ7X7K',
    DNSName: '127.0.0.1:9900.',
    EvaluateTargetHealth: true,
  },
};

function storeRecords(...recordSets: ResourceRecordSet[]): void {
  route53Mock
    .on(ListResourceRecordSetsCommand)
    .resolves({ ResourceRecordSets: recordSets, IsTruncated: false, MaxItems: 300 });
}

/** What the edit form sends: the record that it was opened with, and the one after the edit. */
function editOf(opened: ResourceRecordSet, change: Partial<RecordInput>) {
  const loaded = toRecord(opened);
  const { trafficPolicyInstanceId, ...record } = loaded;
  void trafficPolicyInstanceId;
  return { loaded, record: { ...record, ...change } };
}

function sentChanges() {
  return route53Mock
    .commandCalls(ChangeResourceRecordSetsCommand)
    .map((call) => call.args[0].input.ChangeBatch?.Changes);
}

function newRecord(change: Partial<RecordInput> = {}): RecordInput {
  return {
    name: 'www.shop.test',
    type: 'A',
    setIdentifier: null,
    ttl: 300,
    values: ['203.0.113.1'],
    alias: null,
    routing: { policy: 'simple' },
    healthCheckId: null,
    ...change,
  };
}

beforeEach(() => {
  route53Mock.reset();
  route53Mock.on(ChangeResourceRecordSetsCommand).resolves({
    ChangeInfo: { Id: '/change/C1', Status: 'PENDING', SubmittedAt: new Date(0) },
  });
});

describe('listRecords', () => {
  it('should read every page from where the last one stopped', async () => {
    // Arrange
    route53Mock
      .on(ListResourceRecordSetsCommand)
      .resolvesOnce({
        ResourceRecordSets: [HEAVY],
        IsTruncated: true,
        NextRecordName: 'shares.shop.test.',
        NextRecordType: 'A',
        NextRecordIdentifier: 'light',
        MaxItems: 1,
      })
      .resolves({ ResourceRecordSets: [LIGHT], IsTruncated: false, MaxItems: 1 });

    // Act
    const records = await service.listRecords('Z1');

    // Assert
    expect(records.map((record) => record.setIdentifier)).toEqual(['heavy', 'light']);
    expect(route53Mock.commandCalls(ListResourceRecordSetsCommand)[1]?.args[0].input).toEqual({
      HostedZoneId: 'Z1',
      StartRecordName: 'shares.shop.test.',
      StartRecordType: 'A',
      StartRecordIdentifier: 'light',
    });
  });

  it('should show the name of a wildcard alias as people write it', async () => {
    // Arrange
    storeRecords(ALIAS);

    // Act
    const [record] = await service.listRecords('Z1');

    // Assert
    expect(record).toEqual({
      name: '*.shop.test',
      type: 'A',
      setIdentifier: null,
      ttl: null,
      values: [],
      alias: {
        hostedZoneId: 'Z35SXDOTRQ7X7K',
        dnsName: '127.0.0.1:9900',
        evaluateTargetHealth: true,
      },
      routing: { policy: 'simple' },
      healthCheckId: null,
      trafficPolicyInstanceId: null,
    });
  });

  it.each<[string, Partial<ResourceRecordSet>, RecordDto['routing']]>([
    ['weight of 0', { Weight: 0 }, { policy: 'weighted', weight: 0 }],
    ['latency', { Region: 'us-east-1' }, { policy: 'latency', region: 'us-east-1' }],
    ['failover', { Failover: 'SECONDARY' }, { policy: 'failover', role: 'SECONDARY' }],
    ['multivalue', { MultiValueAnswer: true }, { policy: 'multivalue' }],
    [
      'default location',
      { GeoLocation: { CountryCode: '*' } },
      { policy: 'geolocation', continentCode: null, countryCode: '*', subdivisionCode: null },
    ],
    [
      'coordinates',
      {
        GeoProximityLocation: {
          Coordinates: { Latitude: '49.20', Longitude: '-123.18' },
          Bias: -5,
        },
      },
      {
        policy: 'geoproximity',
        awsRegion: null,
        localZoneGroup: null,
        coordinates: { latitude: '49.20', longitude: '-123.18' },
        bias: -5,
      },
    ],
    [
      'CIDR location',
      { CidrRoutingConfig: { CollectionId: 'c-1', LocationName: 'office' } },
      { policy: 'ip-based', collectionId: 'c-1', locationName: 'office' },
    ],
    [
      'Availability Zone',
      { AZAffinity: { LocationType: 'AvailabilityZone', LocationId: 'use1-az1' } },
      { policy: 'az-affinity', locationType: 'AvailabilityZone', locationId: 'use1-az1' },
    ],
  ])(
    'should read a routing policy with %s and save it again as it was',
    async (_, set, routing) => {
      // Arrange
      const stored = { ...LIGHT, Weight: undefined, ...set };
      storeRecords(stored);

      // Act
      const [record] = await service.listRecords('Z1');
      await service.updateRecord('Z1', editOf(stored, { ttl: 90 }));

      // Assert
      expect(record?.routing).toEqual(routing);
      expect(sentChanges()).toEqual([
        [{ Action: 'UPSERT', ResourceRecordSet: { ...stored, TTL: 90 } }],
      ]);
    },
  );
});

describe('createRecords', () => {
  it('should create all records in one batch and protect each name and type once', async () => {
    // Arrange
    route53Mock.on(CreateResourceRecordSetProtectionsCommand).resolves({});
    const weighted = (setIdentifier: string, weight: number) => ({
      ...newRecord({ setIdentifier, routing: { policy: 'weighted', weight } }),
      isProtected: true,
    });

    // Act
    await service.createRecords('Z1', [
      weighted('heavy', 75),
      weighted('light', 0),
      { ...newRecord({ name: 'open.shop.test' }), isProtected: false },
    ]);

    // Assert
    const changes = sentChanges();
    expect(changes).toHaveLength(1);
    expect(changes[0]?.map((change) => change.Action)).toEqual(['CREATE', 'CREATE', 'CREATE']);
    expect(changes[0]?.[1]?.ResourceRecordSet).toEqual({
      Name: 'www.shop.test',
      Type: 'A',
      SetIdentifier: 'light',
      Weight: 0,
      TTL: 300,
      ResourceRecords: [{ Value: '203.0.113.1' }],
    });
    expect(
      route53Mock.commandCalls(CreateResourceRecordSetProtectionsCommand)[0]?.args[0].input,
    ).toEqual({
      HostedZoneId: 'Z1',
      Protections: [{ RecordName: 'www.shop.test', RecordType: 'A' }],
    });
  });

  it('should send an alias without a TTL and values', async () => {
    // Arrange
    const alias = { hostedZoneId: 'Z9', dnsName: 'www.shop.test', evaluateTargetHealth: false };

    // Act
    await service.createRecords('Z1', [
      { ...newRecord({ name: '*.shop.test', alias, ttl: null, values: [] }), isProtected: false },
    ]);

    // Assert
    expect(sentChanges()[0]?.[0]?.ResourceRecordSet).toEqual({
      Name: '*.shop.test',
      Type: 'A',
      AliasTarget: { HostedZoneId: 'Z9', DNSName: 'www.shop.test', EvaluateTargetHealth: false },
    });
  });

  it('should take the records back when their protection is refused, with the reason', async () => {
    // Arrange
    route53Mock.on(CreateResourceRecordSetProtectionsCommand).rejects(
      Object.assign(new Error('1 of the requested RRSet protection changes failed'), {
        name: 'InvalidResourceRecordSetProtectionBatch',
        Errors: [{ Code: 'InvalidInput', Message: 'The protection is not permitted.' }],
      }),
    );

    // Act
    const creation = service.createRecords('Z1', [{ ...newRecord(), isProtected: true }]);

    // Assert
    await expect(creation).rejects.toThrow('The protection is not permitted.');
    expect(sentChanges().map((changes) => changes?.[0]?.Action)).toEqual(['CREATE', 'DELETE']);
  });
});

describe('updateRecord', () => {
  it('should change only the record with the same record ID', async () => {
    // Arrange
    storeRecords(HEAVY, LIGHT);

    // Act
    await service.updateRecord(
      'Z1',
      editOf(LIGHT, { routing: { policy: 'weighted', weight: 20 } }),
    );

    // Assert
    expect(sentChanges()).toEqual([
      [{ Action: 'UPSERT', ResourceRecordSet: { ...LIGHT, Weight: 20 } }],
    ]);
  });

  it('should keep the values of a TXT record byte by byte when the TTL changes', async () => {
    // Arrange
    storeRecords(TEXT);

    // Act
    await service.updateRecord('Z1', editOf(TEXT, { ttl: 60 }));

    // Assert
    expect(sentChanges()).toEqual([
      [{ Action: 'UPSERT', ResourceRecordSet: { ...TEXT, TTL: 60 } }],
    ]);
  });

  it('should keep the health check and the values when the weight changes', async () => {
    // Arrange
    storeRecords(HEAVY);

    // Act
    await service.updateRecord('Z1', editOf(HEAVY, { routing: { policy: 'weighted', weight: 0 } }));

    // Assert
    expect(sentChanges()).toEqual([
      [{ Action: 'UPSERT', ResourceRecordSet: { ...HEAVY, Weight: 0 } }],
    ]);
  });

  it('should keep the name of an alias as Route 53 stores it', async () => {
    // Arrange
    storeRecords(ALIAS);
    const alias = { ...toRecord(ALIAS).alias!, evaluateTargetHealth: false };

    // Act
    await service.updateRecord('Z1', editOf(ALIAS, { alias }));

    // Assert
    expect(sentChanges()[0]).toEqual([
      {
        Action: 'UPSERT',
        ResourceRecordSet: {
          Name: '\\052.shop.test.',
          Type: 'A',
          AliasTarget: {
            HostedZoneId: 'Z35SXDOTRQ7X7K',
            DNSName: '127.0.0.1:9900',
            EvaluateTargetHealth: false,
          },
        },
      },
    ]);
  });

  it.each<[string, Partial<RecordInput>]>([
    ['name', { name: 'other.shop.test' }],
    ['type', { type: 'AAAA', values: ['2001:db8::1'] }],
    ['record ID', { setIdentifier: 'spare' }],
    ['routing policy with its record ID', { setIdentifier: null, routing: { policy: 'simple' } }],
  ])('should replace the record in one batch when its %s changes', async (_, change) => {
    // Arrange
    storeRecords(HEAVY, LIGHT);

    // Act
    await service.updateRecord('Z1', editOf(HEAVY, change));

    // Assert
    const changes = sentChanges();
    expect(changes).toHaveLength(1);
    expect(changes[0]?.map((entry) => entry.Action)).toEqual(['DELETE', 'CREATE']);
    expect(changes[0]?.[0]?.ResourceRecordSet).toEqual(HEAVY);
    expect(changes[0]?.[1]?.ResourceRecordSet).toMatchObject({
      TTL: 45,
      HealthCheckId: 'check-1',
    });
  });

  it('should drop the TTL and the values when the record becomes an alias', async () => {
    // Arrange
    storeRecords(LIGHT);
    const alias = { hostedZoneId: 'Z1', dnsName: 'www.shop.test', evaluateTargetHealth: false };

    // Act
    await service.updateRecord('Z1', editOf(LIGHT, { alias, ttl: null, values: [] }));

    // Assert
    expect(sentChanges()[0]?.[0]?.ResourceRecordSet).toEqual({
      Name: 'shares.shop.test.',
      Type: 'A',
      SetIdentifier: 'light',
      Weight: 25,
      AliasTarget: { HostedZoneId: 'Z1', DNSName: 'www.shop.test', EvaluateTargetHealth: false },
    });
  });

  it('should keep a setting that was changed elsewhere and is not part of the edit', async () => {
    // Arrange
    storeRecords({ ...HEAVY, ResourceRecords: [{ Value: '192.0.2.99' }] });

    // Act
    await service.updateRecord('Z1', editOf(HEAVY, { ttl: 120 }));

    // Assert
    expect(sentChanges()[0]?.[0]?.ResourceRecordSet).toEqual({
      ...HEAVY,
      TTL: 120,
      ResourceRecords: [{ Value: '192.0.2.99' }],
    });
  });

  it.each<[string, Partial<ResourceRecordSet>, Partial<RecordInput>]>([
    ['the TTL', { TTL: 30 }, { ttl: 120 }],
    ['the values', { ResourceRecords: [{ Value: '192.0.2.99' }] }, { values: ['192.0.2.11'] }],
    ['the weight', { Weight: 1 }, { routing: { policy: 'weighted', weight: 2 } }],
    ['the health check', { HealthCheckId: 'check-2' }, { healthCheckId: null }],
    [
      'the values of a record that becomes an alias',
      { ResourceRecords: [{ Value: '192.0.2.99' }] },
      {
        alias: { hostedZoneId: 'Z1', dnsName: 'www.shop.test', evaluateTargetHealth: false },
        ttl: null,
        values: [],
      },
    ],
  ])('should refuse when both sides changed %s', async (_, elsewhere, change) => {
    // Arrange
    storeRecords({ ...HEAVY, ...elsewhere });

    // Act
    const update = service.updateRecord('Z1', editOf(HEAVY, change));

    // Assert
    await expect(update).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
    expect(sentChanges()).toEqual([]);
  });

  it.each<[string, string, string]>([
    ['the user changed only blanks', '"x"', '"a  b"'],
    ['somebody else changed only blanks', '"a  b"', '"c"'],
  ])('should refuse when both sides changed a text and %s', async (_, elsewhere, wanted) => {
    // Arrange
    const opened: ResourceRecordSet = { ...TEXT, ResourceRecords: [{ Value: '"a b"' }] };
    storeRecords({ ...opened, ResourceRecords: [{ Value: elsewhere }] });

    // Act
    const update = service.updateRecord('Z1', editOf(opened, { values: [wanted] }));

    // Assert
    await expect(update).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
    expect(sentChanges()).toEqual([]);
  });

  it('should save a text whose only change is a blank', async () => {
    // Arrange
    const opened: ResourceRecordSet = { ...TEXT, ResourceRecords: [{ Value: '"a b"' }] };
    storeRecords(opened);

    // Act
    await service.updateRecord('Z1', editOf(opened, { values: ['"a  b"'] }));

    // Assert
    expect(sentChanges()[0]?.[0]?.ResourceRecordSet?.ResourceRecords).toEqual([
      { Value: '"a  b"' },
    ]);
  });

  describe('of a weighted record', () => {
    const OTHER_TYPE: ResourceRecordSet = {
      ...HEAVY,
      Type: 'AAAA',
      ResourceRecords: [{ Value: '2001:db8::1' }],
    };
    const WEIGHTED_ALIAS: ResourceRecordSet = {
      Name: HEAVY.Name,
      Type: 'A',
      SetIdentifier: 'alias',
      Weight: 1,
      AliasTarget: ALIAS.AliasTarget,
    };

    it('should give a new TTL to all records of the group in one batch', async () => {
      // Arrange
      storeRecords(HEAVY, LIGHT, WEIGHTED_ALIAS, OTHER_TYPE, TEXT);

      // Act
      await service.updateRecord('Z1', {
        ...editOf(HEAVY, { ttl: 120 }),
        loadedGroup: [toRecord(LIGHT)],
      });

      // Assert
      expect(sentChanges()).toEqual([
        [
          { Action: 'UPSERT', ResourceRecordSet: { ...HEAVY, TTL: 120 } },
          { Action: 'UPSERT', ResourceRecordSet: { ...LIGHT, TTL: 120 } },
        ],
      ]);
    });

    it('should give the new TTL to the others also when the record ID changes', async () => {
      // Arrange
      storeRecords(HEAVY, LIGHT);

      // Act
      await service.updateRecord('Z1', {
        ...editOf(HEAVY, { ttl: 120, setIdentifier: 'spare' }),
        loadedGroup: [toRecord(LIGHT)],
      });

      // Assert
      expect(sentChanges()).toEqual([
        [
          { Action: 'DELETE', ResourceRecordSet: HEAVY },
          { Action: 'CREATE', ResourceRecordSet: { ...HEAVY, TTL: 120, SetIdentifier: 'spare' } },
          { Action: 'UPSERT', ResourceRecordSet: { ...LIGHT, TTL: 120 } },
        ],
      ]);
    });

    const NEW_IN_GROUP: ResourceRecordSet = { ...LIGHT, SetIdentifier: 'spare' };

    it.each<[string, ResourceRecordSet[], ResourceRecordSet[]]>([
      ['was changed', [{ ...LIGHT, Weight: 1 }], [LIGHT]],
      ['was added', [LIGHT, NEW_IN_GROUP], [LIGHT]],
      ['was removed', [], [LIGHT]],
      ['was replaced', [NEW_IN_GROUP], [LIGHT]],
      ['is not known to the form', [LIGHT], []],
    ])('should refuse a new TTL when another record of the group %s', async (_, others, opened) => {
      // Arrange
      storeRecords(HEAVY, ...others);

      // Act
      const update = service.updateRecord('Z1', {
        ...editOf(HEAVY, { ttl: 120 }),
        loadedGroup: opened.map(toRecord),
      });

      // Assert
      await expect(update).rejects.toMatchObject({
        name: 'ChangedSinceOpened',
        message: expect.stringMatching(/^The group of weighted records of shares\.shop\.test /),
      });
      expect(sentChanges()).toEqual([]);
    });

    it('should save another setting when another record of the group was changed', async () => {
      // Arrange
      storeRecords(HEAVY, { ...LIGHT, Weight: 1 });

      // Act
      await service.updateRecord('Z1', {
        ...editOf(HEAVY, { healthCheckId: null }),
        loadedGroup: [toRecord(LIGHT)],
      });

      // Assert
      expect(sentChanges()[0]).toHaveLength(1);
    });

    it.each<[string, Partial<RecordInput>]>([
      ['the TTL stays', { routing: { policy: 'weighted', weight: 1 } }],
      ['the record leaves it', { ttl: 120, name: 'other.shop.test' }],
    ])('should leave the others of the group alone when %s', async (_, change) => {
      // Arrange
      storeRecords(HEAVY, LIGHT);

      // Act
      await service.updateRecord('Z1', editOf(HEAVY, change));

      // Assert
      const ids = sentChanges()[0]?.map((entry) => entry.ResourceRecordSet?.SetIdentifier);
      expect(ids).not.toContain('light');
    });
  });

  it('should change the TTL of one latency record alone', async () => {
    // Arrange
    const near: ResourceRecordSet = { ...HEAVY, Weight: undefined, Region: 'us-east-1' };
    const far: ResourceRecordSet = { ...LIGHT, Weight: undefined, Region: 'eu-west-1' };
    storeRecords(near, far);

    // Act
    await service.updateRecord('Z1', editOf(near, { ttl: 120 }));

    // Assert
    expect(sentChanges()[0]).toHaveLength(1);
  });

  it('should refuse when the record was removed elsewhere', async () => {
    // Arrange
    storeRecords(LIGHT);

    // Act
    const update = service.updateRecord('Z1', editOf(HEAVY, { ttl: 120 }));

    // Assert
    await expect(update).rejects.toThrow(
      'The A record shares.shop.test (heavy) was removed since you opened this page.',
    );
    expect(sentChanges()).toEqual([]);
  });
});

describe('deleteRecords', () => {
  it('should delete the chosen record of a routing policy and leave the other', async () => {
    // Arrange
    storeRecords(HEAVY, LIGHT, TEXT);

    // Act
    await service.deleteRecords('Z1', [toRecord(LIGHT), toRecord(TEXT)]);

    // Assert
    expect(sentChanges()).toEqual([
      [
        { Action: 'DELETE', ResourceRecordSet: LIGHT },
        { Action: 'DELETE', ResourceRecordSet: TEXT },
      ],
    ]);
  });

  it('should refuse when one of the records changed, because the emulator does not', async () => {
    // Arrange
    storeRecords(HEAVY, { ...LIGHT, Weight: 50 });

    // Act
    const deletion = service.deleteRecords('Z1', [toRecord(HEAVY), toRecord(LIGHT)]);

    // Assert
    await expect(deletion).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
    expect(sentChanges()).toEqual([]);
  });
});

describe('testRecord', () => {
  it('should send the simulated client and return the answer', async () => {
    // Arrange
    route53Mock.on(TestDNSAnswerCommand).resolves({
      Nameserver: '127.0.0.9',
      RecordName: '\\052.shop.test.',
      RecordType: 'A',
      RecordData: ['203.0.113.1'],
      ResponseCode: 'NOERROR',
      Protocol: 'UDP',
    });

    // Act
    const answer = await service.testRecord('Z1', {
      recordName: '*.shop.test',
      recordType: 'A',
      clientSubnetIp: '192.0.2.0',
      clientSubnetMask: '24',
    });

    // Assert
    expect(route53Mock.commandCalls(TestDNSAnswerCommand)[0]?.args[0].input).toEqual({
      HostedZoneId: 'Z1',
      RecordName: '*.shop.test',
      RecordType: 'A',
      ResolverIP: undefined,
      EDNS0ClientSubnetIP: '192.0.2.0',
      EDNS0ClientSubnetMask: '24',
    });
    expect(answer).toEqual({
      recordName: '*.shop.test',
      recordType: 'A',
      responseCode: 'NOERROR',
      protocol: 'UDP',
      nameserver: '127.0.0.9',
      values: ['203.0.113.1'],
    });
  });
});

describe('listGeoLocations', () => {
  it('should name continents, countries and states over every page', async () => {
    // Arrange
    route53Mock
      .on(ListGeoLocationsCommand)
      .resolvesOnce({
        GeoLocationDetailsList: [{ ContinentCode: 'EU', ContinentName: 'Europe' }],
        IsTruncated: true,
        NextCountryCode: '*',
        MaxItems: 1,
      })
      .resolves({
        GeoLocationDetailsList: [
          { CountryCode: '*', CountryName: 'Default' },
          {
            CountryCode: 'US',
            CountryName: 'United States',
            SubdivisionCode: 'AK',
            SubdivisionName: 'Alaska',
          },
        ],
        IsTruncated: false,
        MaxItems: 1,
      });

    // Act
    const locations = await service.listGeoLocations();

    // Assert
    expect(locations.map((location) => location.name)).toEqual([
      'Europe',
      'Default',
      'United States - Alaska',
    ]);
  });
});
