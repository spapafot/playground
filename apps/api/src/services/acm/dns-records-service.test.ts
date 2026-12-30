import {
  ChangeResourceRecordSetsCommand,
  GetHostedZoneCommand,
  ListHostedZonesCommand,
  ListResourceRecordSetsCommand,
  type ResourceRecordSet,
  Route53Client,
} from '@aws-sdk/client-route-53';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createRecordsService } from '../route53/records/records-service.js';
import type { CertificateDetailDto, DomainValidationDto } from './acm-service.js';
import { createDnsRecordsService } from './dns-records-service.js';

const CERTIFICATE_ID = '11111111-2222-4333-8444-555555555555';

const route53 = mockClient(Route53Client);
let domainValidations: DomainValidationDto[] = [];
const getClient = () => new Route53Client({});
const service = createDnsRecordsService(
  getClient,
  async () => ({ domainValidations }) as CertificateDetailDto,
  createRecordsService(getClient).listRecords,
);

function validation(domainName: string, recordName: string | null): DomainValidationDto {
  return {
    domainName,
    status: 'PENDING_VALIDATION',
    renewalStatus: null,
    record: recordName
      ? { name: recordName, type: 'CNAME', value: `${recordName}validations.example.` }
      : null,
  };
}

interface FakeZone {
  id: string;
  name: string;
  isPrivate?: boolean;
  /** The names below the zone with an NS record, each with the zones whose servers it has. */
  delegations?: Record<string, string[]>;
}

const RECORDS_PER_PAGE = 2;

function nameServerOf(zoneId: string): string {
  return `ns-${zoneId.toLowerCase()}.awsdns-00.test`;
}

function nsRecord(name: string, zoneIds: string[]): ResourceRecordSet {
  return {
    Name: `${name}.`,
    Type: 'NS',
    TTL: 300,
    // As a user can write them: in capitals and with the final dot
    ResourceRecords: zoneIds.map((id) => ({ Value: `${nameServerOf(id).toUpperCase()}.` })),
  };
}

/** Route 53 with these hosted zones: one zone per page, and two records per page. */
function mockZones(zones: readonly FakeZone[]): void {
  route53.on(ListHostedZonesCommand).callsFake(({ Marker }: { Marker?: string }) => {
    const index = Number(Marker ?? 0);
    const zone = zones[index];
    const isTruncated = index + 1 < zones.length;
    return {
      HostedZones: zone && [
        {
          Id: `/hostedzone/${zone.id}`,
          Name: `${zone.name}.`,
          CallerReference: zone.id,
          Config: { PrivateZone: zone.isPrivate ?? false },
        },
      ],
      IsTruncated: isTruncated,
      NextMarker: isTruncated ? String(index + 1) : undefined,
    };
  });
  for (const { id, name, delegations = {} } of zones) {
    const records: ResourceRecordSet[] = [
      nsRecord(name, [id]),
      { Name: `${name}.`, Type: 'SOA', TTL: 900, ResourceRecords: [{ Value: 'soa' }] },
      ...Object.entries(delegations).map(([child, zoneIds]) => nsRecord(child, zoneIds)),
    ];
    route53.on(GetHostedZoneCommand, { Id: id }).resolves({
      HostedZone: { Id: `/hostedzone/${id}`, Name: `${name}.`, CallerReference: id },
      DelegationSet: { NameServers: [nameServerOf(id)] },
    });
    route53
      .on(ListResourceRecordSetsCommand, { HostedZoneId: id })
      .callsFake(({ StartRecordName }: { StartRecordName?: string }) => {
        const start = records.findIndex(
          (record) => record.Name === (StartRecordName ?? `${name}.`),
        );
        const next = records[start + RECORDS_PER_PAGE];
        return {
          ResourceRecordSets: records.slice(start, start + RECORDS_PER_PAGE),
          IsTruncated: next !== undefined,
          NextRecordName: next?.Name,
          NextRecordType: next?.Type,
        };
      });
  }
}

function recordNamesByZone(): Array<[string | undefined, Array<string | undefined>]> {
  return route53
    .commandCalls(ChangeResourceRecordSetsCommand)
    .map(({ args: [{ input }] }) => [
      input.HostedZoneId,
      (input.ChangeBatch?.Changes ?? []).map((change) => change.ResourceRecordSet?.Name),
    ]);
}

beforeEach(() => {
  route53.reset();
  route53.on(ChangeResourceRecordSetsCommand).resolves({});
  mockZones([
    { id: 'ZNET', name: 'example.net' },
    { id: 'ZPRIVATE', name: 'www.example.net', isPrivate: true },
    { id: 'ZORG', name: 'example.org' },
  ]);
  domainValidations = [
    validation('example.net', '_a.example.net.'),
    validation('*.example.net', '_a.example.net.'),
    validation('www.example.org', '_b.www.example.org.'),
    validation('example.com', '_c.example.com.'),
    validation('new.example.net', null),
  ];
});

describe('the zones of a domain', () => {
  const PARENT = { id: 'ZPARENT', name: 'x.test' };
  const TWIN = { id: 'ZTWIN', name: 'x.test' };
  const SHOP = { id: 'ZSHOP', name: 'shop.x.test' };
  const SHOP_TWIN = { id: 'ZSHOPTWIN', name: 'shop.x.test' };
  const DEEP = { id: 'ZDEEP', name: 'a.shop.x.test' };

  it.each<{
    title: string;
    zones: FakeZone[];
    domain: string;
    asked: string[];
    unasked: string[];
  }>([
    {
      title: 'a parent without an NS record for the child',
      zones: [PARENT, SHOP],
      domain: 'www.shop.x.test',
      asked: ['ZPARENT'],
      unasked: ['ZSHOP'],
    },
    {
      title: 'a parent with an NS record for the child',
      zones: [{ ...PARENT, delegations: { 'shop.x.test': ['ZSHOP'] } }, SHOP],
      domain: 'www.shop.x.test',
      asked: ['ZSHOP'],
      unasked: [],
    },
    {
      title: 'the wildcard of the child, in capitals',
      zones: [{ ...PARENT, delegations: { 'shop.x.test': ['ZSHOP'] } }, SHOP],
      domain: '*.Shop.X.test',
      asked: ['ZSHOP'],
      unasked: [],
    },
    {
      title: 'a name beside the child',
      zones: [{ ...PARENT, delegations: { 'shop.x.test': ['ZSHOP'] } }, SHOP],
      domain: 'myshop.x.test',
      asked: ['ZPARENT'],
      unasked: [],
    },
    {
      title: 'a child without a parent',
      zones: [SHOP],
      domain: 'www.shop.x.test',
      asked: ['ZSHOP'],
      unasked: [],
    },
    {
      title: 'an NS record over two labels',
      zones: [{ ...PARENT, delegations: { 'a.shop.x.test': ['ZDEEP'] } }, DEEP],
      domain: 'a.shop.x.test',
      asked: ['ZDEEP'],
      unasked: [],
    },
    {
      title: 'an NS record on each of two levels',
      zones: [
        { ...PARENT, delegations: { 'shop.x.test': ['ZSHOP'] } },
        { ...SHOP, delegations: { 'a.shop.x.test': ['ZDEEP'] } },
        DEEP,
      ],
      domain: 'a.shop.x.test',
      asked: ['ZDEEP'],
      unasked: [],
    },
    {
      title: 'an NS record below another one, which hides it',
      zones: [
        { ...PARENT, delegations: { 'a.shop.x.test': ['ZDEEP'], 'shop.x.test': ['ZSHOP'] } },
        SHOP,
        DEEP,
      ],
      domain: 'a.shop.x.test',
      asked: ['ZSHOP'],
      unasked: ['ZDEEP'],
    },
    {
      title: 'an NS record on a later page of records',
      zones: [
        {
          ...PARENT,
          delegations: { 'a.x.test': ['ZNONE'], 'b.x.test': ['ZNONE'], 'shop.x.test': ['ZSHOP'] },
        },
        SHOP,
      ],
      domain: 'shop.x.test',
      asked: ['ZSHOP'],
      unasked: [],
    },
    {
      title: 'an NS record with the name servers of one of two children',
      zones: [{ ...PARENT, delegations: { 'shop.x.test': ['ZSHOPTWIN'] } }, SHOP, SHOP_TWIN],
      domain: 'shop.x.test',
      asked: ['ZSHOPTWIN'],
      unasked: [],
    },
    {
      title: 'two parents, one with an NS record',
      zones: [{ ...PARENT, delegations: { 'shop.x.test': ['ZSHOP'] } }, TWIN, SHOP],
      domain: 'shop.x.test',
      asked: ['ZSHOP', 'ZTWIN'],
      unasked: [],
    },
    {
      title: 'an NS record with foreign name servers',
      zones: [{ ...PARENT, delegations: { 'shop.x.test': ['ZNONE'] } }, SHOP],
      domain: 'shop.x.test',
      asked: [],
      unasked: ['ZPARENT', 'ZSHOP'],
    },
    {
      title: 'an NS record with the name servers of its own zone',
      zones: [{ ...PARENT, delegations: { 'shop.x.test': ['ZPARENT'] } }, SHOP],
      domain: 'shop.x.test',
      asked: ['ZPARENT'],
      unasked: ['ZSHOP'],
    },
    {
      title: 'two zones that lead to each other',
      zones: [
        { ...PARENT, delegations: { 'shop.x.test': ['ZTWIN'] } },
        { ...TWIN, delegations: { 'shop.x.test': ['ZPARENT'] } },
      ],
      domain: 'shop.x.test',
      asked: ['ZPARENT', 'ZTWIN'],
      unasked: [],
    },
    {
      title: 'a name that only ends in the same letters',
      zones: [PARENT],
      domain: 'max.test',
      asked: [],
      unasked: [],
    },
  ])('should follow the NS records for $title', async ({ zones, domain, asked, unasked }) => {
    // Arrange
    mockZones(zones);
    domainValidations = [validation(domain, '_a.x.test.')];

    // Act
    const [found] = await service.listDomains(CERTIFICATE_ID);

    // Assert
    expect(found?.hostedZones.map(({ id }) => id).sort()).toEqual(asked);
    expect(found?.unaskedZones.map(({ id }) => id).sort()).toEqual(unasked);
  });

  it('should read the records of a zone once for all domains of a certificate', async () => {
    // Arrange
    mockZones([PARENT]);
    domainValidations = ['x.test', '*.x.test', 'www.x.test'].map((name) => validation(name, null));

    // Act
    await service.listDomains(CERTIFICATE_ID);

    // Assert
    expect(route53.commandCalls(ListResourceRecordSetsCommand)).toHaveLength(1);
  });

  it('should write nothing when an NS record leads to foreign name servers', async () => {
    // Arrange
    mockZones([{ ...PARENT, delegations: { 'shop.x.test': ['ZNONE'] } }, SHOP]);
    domainValidations = [validation('www.shop.x.test', '_a.www.shop.x.test.')];

    // Act
    const creation = service.createRecords(CERTIFICATE_ID, ['www.shop.x.test']);

    // Assert
    await expect(creation).rejects.toThrow(
      'An NS record sends www.shop.x.test to name servers outside of Route 53, so ACM would not find the record.',
    );
    expect(recordNamesByZone()).toEqual([]);
  });
});

describe('createDnsRecordsService', () => {
  it('should tell the public hosted zones of each domain, from every page', async () => {
    // Act
    const domains = await service.listDomains(CERTIFICATE_ID);

    // Assert
    expect(domains.map(({ domainName, hostedZones }) => [domainName, hostedZones[0]?.id])).toEqual([
      ['example.net', 'ZNET'],
      ['*.example.net', 'ZNET'],
      ['www.example.org', 'ZORG'],
      ['example.com', undefined],
      ['new.example.net', 'ZNET'],
    ]);
  });

  it('should write one batch per zone, with a shared record once', async () => {
    // Act
    const zones = await service.createRecords(CERTIFICATE_ID, [
      'example.net',
      '*.example.net',
      'www.example.org',
    ]);

    // Assert
    expect(zones.map(({ id }) => id)).toEqual(['ZNET', 'ZORG']);
    expect(recordNamesByZone()).toEqual([
      ['ZNET', ['_a.example.net.']],
      ['ZORG', ['_b.www.example.org.']],
    ]);
    const [call] = route53.commandCalls(ChangeResourceRecordSetsCommand);
    expect(call?.args[0].input.ChangeBatch?.Changes).toEqual([
      {
        Action: 'UPSERT',
        ResourceRecordSet: {
          Name: '_a.example.net.',
          Type: 'CNAME',
          TTL: 300,
          ResourceRecords: [{ Value: '_a.example.net.validations.example.' }],
        },
      },
    ]);
  });

  it.each([
    { domainName: 'example.com', message: 'Route 53 has no public hosted zone for example.com.' },
    {
      domainName: 'new.example.net',
      message: 'The certificate has no validation record for new.example.net.',
    },
    {
      domainName: 'other.example.net',
      message: 'The certificate has no validation record for other.example.net.',
    },
  ])('should write nothing when $domainName cannot get its record', async (testCase) => {
    // Act
    const creation = service.createRecords(CERTIFICATE_ID, ['example.net', testCase.domainName]);

    // Assert
    await expect(creation).rejects.toThrow(testCase.message);
    expect(recordNamesByZone()).toEqual([]);
  });

  it('should name the records that stay when a later zone refuses its own', async () => {
    // Arrange
    route53
      .on(ChangeResourceRecordSetsCommand, { HostedZoneId: 'ZORG' })
      .rejects(Object.assign(new Error('refused'), { name: 'AccessDenied' }));

    // Act
    const creation = service.createRecords(CERTIFICATE_ID, ['example.net', 'www.example.org']);

    // Assert
    await expect(creation).rejects.toThrow(
      'The records in example.net were created. ' +
        'The records in the hosted zone example.org (ZORG) were not created. refused',
    );
  });
});
