import { describe, expect, it } from 'vitest';

import { dnsRecord, HEAVY_RECORD, hostedZone, LIGHT_RECORD, ZONE_ID } from '../route53-test-data';
import type { DnsRecord, RecordInput, RecordRouting } from '../route53-types';
import {
  chooseAliasEndpoint,
  NEW_RECORD,
  othersWithSameTtl,
  reapplyRecord,
  type RecordFormValues,
  toFormValues,
  toNewRecord,
  toRecordInput,
  validateRecord,
} from './record-form';

const ZONE = hostedZone();

function edit(record: DnsRecord, changes: Partial<RecordFormValues>): RecordInput {
  const values = toFormValues(record, ZONE);
  return toRecordInput({ ...values, ...changes }, ZONE, { record, values });
}

/** What a form sends for a record that it leaves as it is. */
function asInput({ trafficPolicyInstanceId, ...record }: DnsRecord): RecordInput {
  void trafficPolicyInstanceId;
  return record;
}

const ROUTINGS: RecordRouting[] = [
  { policy: 'weighted', weight: 0 },
  { policy: 'latency', region: 'eu-west-1' },
  { policy: 'failover', role: 'SECONDARY' },
  { policy: 'multivalue' },
  { policy: 'geolocation', continentCode: null, countryCode: 'US', subdivisionCode: 'CA' },
  { policy: 'geolocation', continentCode: 'EU', countryCode: null, subdivisionCode: null },
  {
    policy: 'geoproximity',
    awsRegion: null,
    localZoneGroup: null,
    coordinates: { latitude: '49.20', longitude: '-123.18' },
    bias: -5,
  },
  {
    policy: 'geoproximity',
    awsRegion: null,
    localZoneGroup: 'us-east-1-bos-1',
    coordinates: null,
    bias: 0,
  },
  { policy: 'ip-based', collectionId: 'collection-1', locationName: '*' },
  { policy: 'az-affinity', locationType: 'AvailabilityZone', locationId: 'use1-az1' },
  { policy: 'az-affinity', locationType: 'Global', locationId: 'set-by-the-cli' },
];

describe('chooseAliasEndpoint', () => {
  const choose = (values: RecordFormValues, endpoints: Array<RecordFormValues['aliasEndpoint']>) =>
    endpoints.reduce<RecordFormValues>(
      (current, endpoint) => ({
        ...current,
        ...(endpoint ? chooseAliasEndpoint(current, endpoint) : { aliasEndpoint: null }),
      }),
      values,
    );
  const EVALUATED = { ...NEW_RECORD, isAlias: true, evaluateTargetHealth: true };

  it.each([
    { endpoints: ['cloudfront-distribution'], expected: false },
    { endpoints: ['application-load-balancer', 'api-gateway'], expected: true },
    { endpoints: ['cloudfront-distribution', 'application-load-balancer'], expected: true },
    // Without an endpoint in between, as after a new record type
    {
      endpoints: ['cloudfront-distribution', null, 'cloudfront-distribution', 'api-gateway'],
      expected: true,
    },
  ] as const)('should evaluate the health after $endpoints: $expected', (testCase) => {
    expect(choose(EVALUATED, [...testCase.endpoints]).evaluateTargetHealth).toBe(testCase.expected);
  });
});

describe('toRecordInput', () => {
  it.each(ROUTINGS)('should leave a record with the routing %j as it is', (routing) => {
    // Arrange
    const record = dnsRecord({ setIdentifier: ' one ', ttl: 0, routing, healthCheckId: 'hc-1' });

    // Act and assert
    expect(edit(record, {})).toEqual(asInput(record));
  });

  it('should change only the TTL when the user changes only the TTL', () => {
    // Arrange
    const record = dnsRecord({ type: 'TXT', values: ['"a" "b"', '"with \\"quotes\\"" ', '""'] });

    // Act
    const input = edit(record, { ttl: '60' });

    // Assert
    expect(input).toEqual({ ...asInput(record), ttl: 60 });
  });

  it('should keep the stored values that the user left alone when one is added', () => {
    // Arrange
    const record = dnsRecord({ type: 'TXT', values: ['"with \\"quotes\\"" '] });
    const { valueText } = toFormValues(record, ZONE);

    // Act
    const input = edit(record, { valueText: `${valueText}\n "new" ` });

    // Assert
    expect(input.values).toEqual(['"with \\"quotes\\"" ', '"new"']);
  });

  it('should change only the weight of a weighted record', () => {
    expect(edit(HEAVY_RECORD, { weight: '20' })).toEqual({
      ...asInput(HEAVY_RECORD),
      routing: { policy: 'weighted', weight: 20 },
    });
  });

  it('should keep the target of an alias that the form has no list for', () => {
    // Arrange
    const alias = {
      hostedZoneId: 'Z117KPS5GTRQ2G',
      dnsName: 'shop.us-east-1.elasticbeanstalk.com',
      evaluateTargetHealth: false,
    };
    const record = dnsRecord({ ttl: null, values: [], alias });

    // Act and assert
    expect(toFormValues(record, ZONE).aliasEndpoint).toBe('stored');
    expect(edit(record, {})).toEqual(asInput(record));
    expect(edit(record, { subdomain: 'cdn' })).toEqual({
      ...asInput(record),
      name: 'cdn.shop.test',
    });
  });

  it.each([
    { hostedZoneId: 'Z2FDTNDATAQYW2', aliasEndpoint: 'cloudfront-distribution' },
    { hostedZoneId: 'Z1UJRXOUMOOFQ8', aliasEndpoint: 'api-gateway' },
    { hostedZoneId: 'Z35SXDOTRQ7X7K', aliasEndpoint: 'application-load-balancer' },
  ])('should know a stored $aliasEndpoint by its zone and keep it', (test) => {
    // Arrange
    const { hostedZoneId } = test;
    const alias = { hostedZoneId, dnsName: '127.0.0.1:9910', evaluateTargetHealth: true };
    const record = dnsRecord({ ttl: null, values: [], alias });

    // Act and assert
    expect(toFormValues(record, ZONE).aliasEndpoint).toBe(test.aliasEndpoint);
    expect(edit(record, {})).toEqual(asInput(record));
  });

  it('should send no TTL and no values for an alias', () => {
    // Arrange
    const aliasTarget = { hostedZoneId: ZONE_ID, dnsName: 'www.shop.test' };

    // Act
    const input = edit(dnsRecord({ name: 'api.shop.test' }), {
      isAlias: true,
      aliasEndpoint: 'record',
      aliasTarget,
      evaluateTargetHealth: true,
    });

    // Assert
    expect(input).toMatchObject({
      ttl: null,
      values: [],
      alias: { ...aliasTarget, evaluateTargetHealth: true },
    });
  });

  it('should drop the record ID and the health check when the policy becomes simple', () => {
    expect(edit(HEAVY_RECORD, { policy: 'simple' })).toMatchObject({
      setIdentifier: null,
      healthCheckId: null,
      routing: { policy: 'simple' },
    });
  });

  it('should keep the health check of a simple record that was set outside of the form', () => {
    // Arrange
    const record = dnsRecord({ healthCheckId: 'hc-1' });

    // Act and assert
    expect(edit(record, { ttl: '60' }).healthCheckId).toBe('hc-1');
  });
});

describe('toNewRecord', () => {
  it('should add the name of the zone, and use it alone for the root domain', () => {
    // Arrange
    const values = { ...NEW_RECORD, valueText: '203.0.113.1' };

    // Act and assert
    expect(toNewRecord({ ...values, subdomain: ' *.dev ' }, ZONE).name).toBe('*.dev.shop.test');
    expect(toNewRecord(values, ZONE)).toMatchObject({ name: 'shop.test', ttl: 300 });
  });
});

describe('validateRecord', () => {
  const VALID: RecordFormValues = { ...NEW_RECORD, valueText: '203.0.113.1' };

  it('should accept a simple record', () => {
    expect(validateRecord(VALID)).toEqual({});
  });

  it.each<[Partial<RecordFormValues>, keyof RecordFormValues]>([
    [{ subdomain: 'a b' }, 'subdomain'],
    [{ subdomain: 'www.' }, 'subdomain'],
    [{ ttl: '' }, 'ttl'],
    [{ ttl: '1.5' }, 'ttl'],
    [{ ttl: '2147483648' }, 'ttl'],
    [{ valueText: '\n' }, 'valueText'],
    [{ isAlias: true }, 'aliasEndpoint'],
    [{ isAlias: true, aliasEndpoint: 'record' }, 'aliasTarget'],
    [{ policy: 'multivalue' }, 'recordId'],
    [{ policy: 'multivalue', recordId: 'x'.repeat(129) }, 'recordId'],
    [{ policy: 'weighted', recordId: 'a', weight: '256' }, 'weight'],
    [{ policy: 'weighted', recordId: 'a' }, 'weight'],
    [{ policy: 'latency', recordId: 'a' }, 'latencyRegion'],
    [{ policy: 'failover', recordId: 'a' }, 'failoverRole'],
    [{ policy: 'geolocation', recordId: 'a' }, 'geolocation'],
    [{ policy: 'geoproximity', recordId: 'a' }, 'geoproximityRegion'],
    [{ policy: 'ip-based', recordId: 'a' }, 'cidrLocation'],
    [{ policy: 'az-affinity', recordId: 'a', azLocationType: 'Region' }, 'azLocationId'],
  ])('should refuse %j', (changes, field) => {
    expect(Object.keys(validateRecord({ ...VALID, ...changes }))).toEqual([field]);
  });

  it('should check the coordinates and the bias of a geoproximity record', () => {
    // Arrange
    const values: RecordFormValues = {
      ...VALID,
      policy: 'geoproximity',
      recordId: 'a',
      geoproximityType: 'coordinates',
      latitude: '91',
      longitude: '-123.185',
      bias: '100',
    };

    // Act and assert
    expect(Object.keys(validateRecord(values)).sort()).toEqual(['bias', 'latitude', 'longitude']);
    expect(validateRecord({ ...values, latitude: '-90', longitude: '180', bias: '-99' })).toEqual(
      {},
    );
  });
});

describe('validateRecord with the coordinates of a pole and of the date line', () => {
  it('should say that Route 53 takes them only without decimals', () => {
    // Arrange
    const values: RecordFormValues = {
      ...NEW_RECORD,
      valueText: '203.0.113.1',
      policy: 'geoproximity',
      recordId: 'a',
      geoproximityType: 'coordinates',
      latitude: '90.00',
      longitude: '-180.00',
    };

    // Act
    const errors = validateRecord(values);

    // Assert
    expect(errors.latitude).toContain('Enter 90 and -90 without decimals.');
    expect(errors.longitude).toContain('Enter 180 and -180 without decimals.');
  });
});

describe('validateRecord of an edit', () => {
  const stored = dnsRecord({ type: 'CAA', values: ['0 issue ca.example.com'] });
  const opened = toFormValues(stored, ZONE);

  it('should accept a second value next to a stored one that the form would refuse', () => {
    const valueText = `${opened.valueText}\n0 issue "b.example"`;

    expect(validateRecord({ ...opened, valueText }, stored)).toEqual({});
  });

  it('should check the stored values again for another type', () => {
    expect(Object.keys(validateRecord({ ...opened, type: 'A' }, stored))).toEqual(['valueText']);
  });
});

describe('othersWithSameTtl', () => {
  const ALIAS_RECORD = dnsRecord({
    ...LIGHT_RECORD,
    setIdentifier: 'alias',
    ttl: null,
    values: [],
    alias: { hostedZoneId: ZONE.id, dnsName: 'www.shop.test', evaluateTargetHealth: false },
  });
  const RECORDS = [dnsRecord(), HEAVY_RECORD, LIGHT_RECORD, ALIAS_RECORD];
  const others = (changes: Partial<RecordFormValues> = {}, record = HEAVY_RECORD) =>
    othersWithSameTtl({ ...toFormValues(record, ZONE), ...changes }, record, RECORDS, ZONE);

  it('should find the other weighted records of the name that have a TTL', () => {
    expect(others()).toEqual([LIGHT_RECORD]);
    expect(others({ subdomain: 'SHARES', recordId: 'spare' })).toEqual([LIGHT_RECORD]);
  });

  it.each<[string, Partial<RecordFormValues>]>([
    ['another name', { subdomain: 'other' }],
    ['another type', { type: 'AAAA' }],
    ['another policy', { policy: 'multivalue' }],
  ])('should find none when the record gets %s', (_, changes) => {
    expect(others(changes)).toEqual([]);
  });

  it('should find none without a routing policy', () => {
    expect(others({}, dnsRecord())).toEqual([]);
  });
});

describe('reapplyRecord', () => {
  it('should put the change of the user on top of a change made elsewhere', () => {
    // Arrange
    const opened = toFormValues(HEAVY_RECORD, ZONE);
    const reopened = toFormValues({ ...HEAVY_RECORD, values: ['192.0.2.99'] }, ZONE);

    // Act
    const values = reapplyRecord(opened, { ...opened, ttl: '30' }, reopened);

    // Assert
    expect(values).toMatchObject({ ttl: '30', valueText: '192.0.2.99', weight: '75' });
  });
});
