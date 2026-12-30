import {
  ChangeResourceRecordSetsCommand,
  ListHostedZonesCommand,
  Route53Client,
} from '@aws-sdk/client-route-53';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import type { CertificateDetailDto, DomainValidationDto } from './acm-service.js';
import { createDnsRecordsService, zonesOfDomain } from './dns-records-service.js';

const CERTIFICATE_ID = '11111111-2222-4333-8444-555555555555';

const route53 = mockClient(Route53Client);
let domainValidations: DomainValidationDto[] = [];
const service = createDnsRecordsService(
  () => new Route53Client({}),
  async () => ({ domainValidations }) as CertificateDetailDto,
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
  route53
    .on(ListHostedZonesCommand)
    .resolvesOnce({
      IsTruncated: true,
      NextMarker: 'next',
      HostedZones: [
        { Id: '/hostedzone/ZNET', Name: 'example.net.', CallerReference: 'a' },
        {
          Id: '/hostedzone/ZPRIVATE',
          Name: 'www.example.net.',
          CallerReference: 'b',
          Config: { PrivateZone: true },
        },
      ],
    })
    .resolves({
      HostedZones: [{ Id: '/hostedzone/ZORG', Name: 'example.org.', CallerReference: 'c' }],
    });
  domainValidations = [
    validation('example.net', '_a.example.net.'),
    validation('*.example.net', '_a.example.net.'),
    validation('www.example.org', '_b.www.example.org.'),
    validation('example.com', '_c.example.com.'),
    validation('new.example.net', null),
  ];
});

describe('zonesOfDomain', () => {
  const zone = (id: string, name: string) => ({ id, name });

  it.each([
    { domain: 'www.shop.example.net', expected: ['shop'] },
    { domain: '*.shop.example.net', expected: ['shop'] },
    { domain: 'Shop.Example.net', expected: ['shop'] },
    { domain: 'myshop.example.net', expected: ['first', 'second'] },
    { domain: 'notexample.net', expected: [] },
  ])('should find the most specific zones for $domain', ({ domain, expected }) => {
    // Act
    const zones = zonesOfDomain(domain, [
      zone('first', 'example.net'),
      zone('shop', 'shop.example.net'),
      zone('second', 'example.net'),
    ]);

    // Assert
    expect(zones.map(({ id }) => id)).toEqual(expected);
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
