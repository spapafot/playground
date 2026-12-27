import {
  CreateCertificateCommand,
  CreateDomainCommand,
  CreateDomainEntryCommand,
  DeleteCertificateCommand,
  DeleteDomainEntryCommand,
  type Domain,
  GetContainerServicesCommand,
  GetDistributionsCommand,
  GetDomainCommand,
  GetDomainsCommand,
  GetLoadBalancersCommand,
  LightsailClient,
  UpdateDomainEntryCommand,
} from '@aws-sdk/client-lightsail';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  callRoute,
  createTestLightsailContext,
  lightsailError,
  withApiErrors,
} from '../lightsail-test-context.js';
import { toCertificateSummary } from './certificates-service.js';
import { toDomainSummary } from './domains-service.js';
import { createDomainsRoutes } from './routes.js';

const lightsailMock = mockClient(LightsailClient);
const ZONE = 'lc-ls-dns-a.example.com';
const A_RECORD = {
  id: 'dbab5d41-cfcb-6ffc-bc22-39806a2a93ec',
  name: `www.${ZONE}`,
  target: '192.0.2.10',
  isAlias: false,
  type: 'A',
};
const TXT_RECORD = {
  id: 'c687a27d-e7aa-6963-3982-9ec49e3a2588',
  name: ZONE,
  target: '"v=spf1 -all"',
  isAlias: false,
  type: 'TXT',
};
const DOMAIN: Domain = {
  name: ZONE,
  arn: 'arn:aws:lightsail:global:000000000000:Domain/a34ee711',
  createdAt: new Date('2026-11-21T14:34:50.300Z'),
  location: { availabilityZone: 'all', regionName: 'us-east-1' },
  tags: [{ key: 'team', value: 'dns' }, { key: 'only' }],
  domainEntries: [A_RECORD, TXT_RECORD],
};

function routes() {
  return withApiErrors(createDomainsRoutes(createTestLightsailContext()));
}

describe('toDomainSummary', () => {
  it('should map the zone, its records and key-only tags', () => {
    expect(toDomainSummary(DOMAIN)).toEqual({
      name: ZONE,
      arn: DOMAIN.arn,
      createdAt: '2026-11-21T14:34:50.300Z',
      entries: [A_RECORD, TXT_RECORD],
      tags: [
        { key: 'team', value: 'dns' },
        { key: 'only', value: null },
      ],
    });
  });

  it('should give a zone without records an empty list', () => {
    expect(toDomainSummary({ name: ZONE }).entries).toEqual([]);
  });
});

describe('toCertificateSummary', () => {
  it('should keep validation records without a CNAME, as the emulator answers them', () => {
    const summary = toCertificateSummary({
      certificateName: 'lc-ls-dns-cert',
      domainName: `www.${ZONE}`,
      certificateDetail: {
        status: 'ISSUED',
        subjectAlternativeNames: [ZONE],
        domainValidationRecords: [{ domainName: `www.${ZONE}`, validationStatus: 'SUCCESS' }],
      },
    });

    expect(summary).toMatchObject({
      name: 'lc-ls-dns-cert',
      status: 'ISSUED',
      subjectAlternativeNames: [ZONE],
      domainValidationRecords: [
        {
          domainName: `www.${ZONE}`,
          recordName: null,
          recordType: null,
          recordValue: null,
          validationStatus: 'SUCCESS',
        },
      ],
    });
  });
});

describe('Lightsail domains routes', () => {
  beforeEach(() => {
    lightsailMock.reset();
    lightsailMock.on(GetDomainCommand).resolves({ domain: DOMAIN });
  });

  describe('DNS zones', () => {
    it('should list the zones under "domains"', async () => {
      // Arrange
      lightsailMock.on(GetDomainsCommand).resolves({ domains: [DOMAIN] });

      // Act
      const response = await callRoute(routes(), '/domains');

      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({ domains: [{ name: ZONE, entries: [{}, {}] }] });
    });

    it('should create a zone with lower-case name and tags and answer 201 with it', async () => {
      // Arrange
      lightsailMock.on(CreateDomainCommand).resolves({});

      // Act
      const response = await callRoute(routes(), '/domains', 'POST', {
        domainName: ' LC-LS-DNS-A.example.com ',
        tags: [{ key: 'team', value: 'dns' }, { key: 'only' }],
      });

      // Assert
      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({ domain: { name: ZONE } });
      expect(lightsailMock.commandCalls(CreateDomainCommand)[0]?.args[0].input).toEqual({
        domainName: ZONE,
        tags: [{ key: 'team', value: 'dns' }, { key: 'only' }],
      });
    });

    it('should refuse a name without two labels before calling the emulator', async () => {
      const response = await callRoute(routes(), '/domains', 'POST', { domainName: 'localhost' });

      expect(response.status).toBe(400);
      expect(lightsailMock.commandCalls(CreateDomainCommand)).toHaveLength(0);
    });

    it('should answer 409 for a zone name that is taken', async () => {
      // Arrange
      lightsailMock
        .on(CreateDomainCommand)
        .rejects(
          lightsailError(
            'InvalidInputException',
            `domainName '${ZONE}' already names a domain recordset of this account`,
          ),
        );

      // Act
      const response = await callRoute(routes(), '/domains', 'POST', { domainName: ZONE });

      // Assert
      expect(response.status).toBe(409);
    });

    it('should answer 404 for a missing zone', async () => {
      // Arrange
      lightsailMock.on(GetDomainCommand).rejects(lightsailError('NotFoundException'));

      // Act
      const response = await callRoute(routes(), `/domains/${ZONE}`);

      // Assert
      expect(response.status).toBe(404);
    });
  });

  describe('DNS records', () => {
    it('should create a record and answer 201 with its id from the zone', async () => {
      // Arrange
      lightsailMock.on(CreateDomainEntryCommand).resolves({});

      // Act
      const response = await callRoute(routes(), `/domains/${ZONE}/entries`, 'POST', {
        name: `www.${ZONE}`,
        type: 'A',
        target: '192.0.2.10',
      });

      // Assert
      expect(response.status).toBe(201);
      expect(response.body).toEqual({ entry: A_RECORD });
      expect(lightsailMock.commandCalls(CreateDomainEntryCommand)[0]?.args[0].input).toEqual({
        domainName: ZONE,
        domainEntry: { name: `www.${ZONE}`, type: 'A', target: '192.0.2.10', isAlias: false },
      });
    });

    it('should refuse an A record whose value is not an IPv4 address', async () => {
      // Act
      const response = await callRoute(routes(), `/domains/${ZONE}/entries`, 'POST', {
        name: `www.${ZONE}`,
        type: 'A',
        target: 'not-an-ip',
      });

      // Assert
      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ error: { message: /target: An A record/ } });
      expect(lightsailMock.commandCalls(CreateDomainEntryCommand)).toHaveLength(0);
    });

    it('should accept an alias A record that resolves to a DNS name', async () => {
      // Arrange
      lightsailMock.on(CreateDomainEntryCommand).resolves({});

      // Act
      const response = await callRoute(routes(), `/domains/${ZONE}/entries`, 'POST', {
        name: `lb.${ZONE}`,
        type: 'A',
        target: 'lb-1.us-east-1.lb.lightsail.local',
        isAlias: true,
      });

      // Assert
      expect(response.status).toBe(201);
      expect(
        lightsailMock.commandCalls(CreateDomainEntryCommand)[0]?.args[0].input.domainEntry,
      ).toMatchObject({ isAlias: true });
    });

    it('should update a record by id with the whole record', async () => {
      // Arrange
      lightsailMock.on(UpdateDomainEntryCommand).resolves({});

      // Act
      const response = await callRoute(routes(), `/domains/${ZONE}/entries/${A_RECORD.id}`, 'PUT', {
        name: `www2.${ZONE}`,
        type: 'A',
        target: '192.0.2.30',
      });

      // Assert
      expect(response.status).toBe(204);
      expect(lightsailMock.commandCalls(UpdateDomainEntryCommand)[0]?.args[0].input).toEqual({
        domainName: ZONE,
        domainEntry: {
          id: A_RECORD.id,
          name: `www2.${ZONE}`,
          type: 'A',
          target: '192.0.2.30',
          isAlias: false,
        },
      });
    });

    it('should refuse a save when the record changed since the form was opened', async () => {
      // Act
      const response = await callRoute(routes(), `/domains/${ZONE}/entries/${A_RECORD.id}`, 'PUT', {
        name: A_RECORD.name,
        type: 'A',
        target: '192.0.2.30',
        loaded: { ...A_RECORD, name: `old.${ZONE}` },
      });

      // Assert
      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({ error: { code: 'ChangedSinceOpened' } });
      expect(lightsailMock.commandCalls(UpdateDomainEntryCommand)).toHaveLength(0);
    });

    it('should name a record that was deleted since the form was opened', async () => {
      // Act
      const response = await callRoute(routes(), `/domains/${ZONE}/entries/gone`, 'PUT', {
        name: A_RECORD.name,
        type: 'A',
        target: '192.0.2.30',
        loaded: { ...A_RECORD, id: 'gone' },
      });

      // Assert
      expect(response.status).toBe(404);
      expect(response.body).toMatchObject({
        error: {
          message: `The DNS record A ${A_RECORD.name} does not exist in the DNS zone ${ZONE}.`,
        },
      });
      expect(lightsailMock.commandCalls(UpdateDomainEntryCommand)).toHaveLength(0);
    });

    it('should rename a record whose stored target the checks would refuse', async () => {
      // Arrange
      const stored = { ...A_RECORD, target: 'not-an-ip' };
      lightsailMock
        .on(GetDomainCommand)
        .resolves({ domain: { ...DOMAIN, domainEntries: [stored] } });
      lightsailMock.on(UpdateDomainEntryCommand).resolves({});
      const path = `/domains/${ZONE}/entries/${A_RECORD.id}`;
      const renamed = { name: `www2.${ZONE}`, type: 'A', target: 'not-an-ip' };

      // Act
      const response = await callRoute(routes(), path, 'PUT', { ...renamed, loaded: stored });
      const withoutLoaded = await callRoute(routes(), path, 'PUT', renamed);

      // Assert
      expect([response.status, withoutLoaded.status]).toEqual([204, 400]);
      expect(lightsailMock.commandCalls(UpdateDomainEntryCommand)).toHaveLength(1);
    });

    it('should say that the record is gone when it was deleted meanwhile', async () => {
      // Act
      const response = await callRoute(routes(), `/domains/${ZONE}/entries/gone`, 'PUT', {
        name: A_RECORD.name,
        type: 'A',
        target: '192.0.2.30',
        loaded: { ...A_RECORD, id: 'gone' },
      });

      // Assert
      expect(response.status).toBe(404);
      expect(lightsailMock.commandCalls(UpdateDomainEntryCommand)).toHaveLength(0);
    });

    it('should delete a record with its stored name, type and target', async () => {
      // Arrange
      lightsailMock.on(DeleteDomainEntryCommand).resolves({});

      // Act
      const response = await callRoute(
        routes(),
        `/domains/${ZONE}/entries/${TXT_RECORD.id}`,
        'DELETE',
      );

      // Assert
      expect(response.status).toBe(204);
      expect(lightsailMock.commandCalls(DeleteDomainEntryCommand)[0]?.args[0].input).toEqual({
        domainName: ZONE,
        domainEntry: TXT_RECORD,
      });
    });

    it('should answer 404 for a record id the zone does not hold', async () => {
      // Act
      const response = await callRoute(routes(), `/domains/${ZONE}/entries/unknown`, 'DELETE');

      // Assert
      expect(response.status).toBe(404);
      expect(lightsailMock.commandCalls(DeleteDomainEntryCommand)).toHaveLength(0);
    });
  });

  describe('alias targets', () => {
    it('should list load balancers, distributions and container services by address', async () => {
      // Arrange
      lightsailMock.on(GetLoadBalancersCommand).resolves({
        loadBalancers: [
          { name: 'lc-ls-dns-lb', dnsName: 'lc-ls-dns-lb-1.us-east-1.lb.lightsail.local' },
        ],
      });
      lightsailMock.on(GetDistributionsCommand).resolves({
        distributions: [
          { name: 'lc-ls-dns-cdn', domainName: 'd1.cdn.lightsail.local' },
          { name: 'lc-ls-dns-pending' },
        ],
      });
      lightsailMock.on(GetContainerServicesCommand).resolves({
        containerServices: [
          {
            containerServiceName: 'lc-ls-dns-api',
            url: 'https://127.0.0.1:9297/lightsail-container-service/us-east-1/lc-ls-dns-api/1/',
          },
        ],
      });

      // Act
      const response = await callRoute(routes(), '/domains/alias-targets');

      // Assert
      expect(response.body).toEqual({
        aliasTargets: [
          {
            resourceType: 'LoadBalancer',
            name: 'lc-ls-dns-lb',
            dnsName: 'lc-ls-dns-lb-1.us-east-1.lb.lightsail.local',
          },
          {
            resourceType: 'Distribution',
            name: 'lc-ls-dns-cdn',
            dnsName: 'd1.cdn.lightsail.local',
          },
          {
            resourceType: 'ContainerService',
            name: 'lc-ls-dns-api',
            dnsName: '127.0.0.1:9297/lightsail-container-service/us-east-1/lc-ls-dns-api/1',
          },
        ],
      });
    });
  });

  describe('certificates', () => {
    it('should create a certificate with its alternative names and answer 201', async () => {
      // Arrange
      lightsailMock.on(CreateCertificateCommand).resolves({
        certificate: {
          certificateName: 'lc-ls-dns-cert',
          domainName: `www.${ZONE}`,
          certificateDetail: { status: 'PENDING_VALIDATION' },
        },
      });

      // Act
      const response = await callRoute(routes(), '/certificates', 'POST', {
        certificateName: 'lc-ls-dns-cert',
        domainName: `www.${ZONE}`,
        subjectAlternativeNames: [ZONE],
      });

      // Assert
      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({
        certificate: { name: 'lc-ls-dns-cert', status: 'PENDING_VALIDATION' },
      });
      expect(lightsailMock.commandCalls(CreateCertificateCommand)[0]?.args[0].input).toEqual({
        certificateName: 'lc-ls-dns-cert',
        domainName: `www.${ZONE}`,
        subjectAlternativeNames: [ZONE],
        tags: undefined,
      });
    });

    it('should refuse more than 9 alternative names and repeated domains', async () => {
      // Arrange
      const tooMany = Array.from({ length: 10 }, (_, index) => `s${index}.${ZONE}`);

      // Act
      const many = await callRoute(routes(), '/certificates', 'POST', {
        certificateName: 'lc-ls-dns-cert',
        domainName: ZONE,
        subjectAlternativeNames: tooMany,
      });
      const repeated = await callRoute(routes(), '/certificates', 'POST', {
        certificateName: 'lc-ls-dns-cert',
        domainName: ZONE,
        subjectAlternativeNames: [ZONE],
      });

      // Assert
      expect([many.status, repeated.status]).toEqual([400, 400]);
      expect(lightsailMock.commandCalls(CreateCertificateCommand)).toHaveLength(0);
    });

    it('should delete a certificate by name', async () => {
      // Arrange
      lightsailMock.on(DeleteCertificateCommand).resolves({});

      // Act
      const response = await callRoute(routes(), '/certificates/lc-ls-dns-cert', 'DELETE');

      // Assert
      expect(response.status).toBe(204);
      expect(lightsailMock.commandCalls(DeleteCertificateCommand)[0]?.args[0].input).toEqual({
        certificateName: 'lc-ls-dns-cert',
      });
    });
  });
});
