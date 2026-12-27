import { afterAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { CertificateSummary } from './certificates-service.js';
import type { AliasTarget, DomainEntrySummary, DomainSummary } from './domains-service.js';

const NAME_PREFIX = 'lc-ls-dns';
const BASE = '/api/lightsail';
const POLL_INTERVAL_MS = 200;
const STATE_TIMEOUT_MS = 10_000;

const app = liveApp();
const created = { domains: [] as string[], certificates: [] as string[] };

function send(path: string, method = 'GET', body?: unknown) {
  return app.request(`${BASE}${path}`, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function readJson<Body>(path: string): Promise<Body> {
  const response = await send(path);
  expect(response.status, path).toBe(200);
  return (await response.json()) as Body;
}

const getDomain = async (name: string) =>
  (await readJson<{ domain: DomainSummary }>(`/domains/${name}`)).domain;

async function addEntry(zone: string, entry: Record<string, unknown>): Promise<DomainEntrySummary> {
  const response = await send(`/domains/${zone}/entries`, 'POST', entry);
  const body = (await response.json()) as { entry: DomainEntrySummary };
  expect(response.status, JSON.stringify(body)).toBe(201);
  return body.entry;
}

describeLive('Lightsail domains against the emulator', () => {
  afterAll(async () => {
    for (const name of created.domains) await send(`/domains/${name}`, 'DELETE');
    for (const name of created.certificates) await send(`/certificates/${name}`, 'DELETE');
  });

  it('should offer a container service as an alias and take its address', async () => {
    // Arrange
    const zone = `${uniqueName(NAME_PREFIX)}.dev`;
    const serviceName = uniqueName(NAME_PREFIX);
    await send('/domains', 'POST', { domainName: zone });
    created.domains.push(zone);
    const createdService = await send('/container-services', 'POST', {
      serviceName,
      power: 'nano',
      scale: 1,
    });

    // Act
    const response = await send('/domains/alias-targets');
    const { aliasTargets } = (await response.json()) as { aliasTargets: AliasTarget[] };
    const target = aliasTargets.find(({ name }) => name === serviceName);
    const alias = await addEntry(zone, {
      name: `api.${zone}`,
      type: 'AAAA',
      target: target?.dnsName ?? '',
      isAlias: true,
    });
    await send(`/container-services/${serviceName}`, 'DELETE');

    // Assert
    expect(createdService.status).toBe(201);
    expect(target?.resourceType).toBe('ContainerService');
    expect(alias).toMatchObject({ type: 'AAAA', target: target?.dnsName, isAlias: true });
  });

  it('should create a zone, then add, edit and delete its records', async () => {
    // Arrange
    const zone = `${uniqueName(NAME_PREFIX)}.dev`;
    const createResponse = await send('/domains', 'POST', {
      domainName: zone,
      tags: [{ key: 'team', value: 'dns' }],
    });
    created.domains.push(zone);
    const createdZone = ((await createResponse.json()) as { domain: DomainSummary }).domain;

    // Act
    const aRecord = await addEntry(zone, { name: `www.${zone}`, type: 'A', target: '192.0.2.10' });
    const txtRecord = await addEntry(zone, { name: zone, type: 'TXT', target: '"v=spf1 -all"' });
    await addEntry(zone, { name: zone, type: 'MX', target: '10 mail.example.com' });
    const alias = await addEntry(zone, {
      name: `lb.${zone}`,
      type: 'A',
      target: 'lc-ls-dns-lb.us-east-1.lb.lightsail.local',
      isAlias: true,
    });
    const badA = await send(`/domains/${zone}/entries`, 'POST', {
      name: `bad.${zone}`,
      type: 'A',
      target: 'not-an-ip',
    });
    const duplicate = await send(`/domains/${zone}/entries`, 'POST', {
      name: `www.${zone}`,
      type: 'A',
      target: '192.0.2.10',
    });
    const outside = await send(`/domains/${zone}/entries`, 'POST', {
      name: 'www.other.example.org',
      type: 'A',
      target: '192.0.2.10',
    });
    const update = await send(`/domains/${zone}/entries/${aRecord.id}`, 'PUT', {
      name: `www2.${zone}`,
      type: 'A',
      target: '192.0.2.30',
    });
    const staleUpdate = await send(`/domains/${zone}/entries/${aRecord.id}`, 'PUT', {
      name: aRecord.name,
      type: 'A',
      target: '192.0.2.40',
      loaded: aRecord,
    });
    const deleted = await send(`/domains/${zone}/entries/${txtRecord.id}`, 'DELETE');
    const deletedAgain = await send(`/domains/${zone}/entries/${txtRecord.id}`, 'DELETE');
    const afterChanges = await getDomain(zone);

    // Assert
    expect(createResponse.status).toBe(201);
    expect(createdZone).toMatchObject({ name: zone, tags: [{ key: 'team', value: 'dns' }] });
    // Lightsail writes the zone's own records when it creates the zone
    expect(new Set(createdZone.entries.map((entry) => entry.type))).toEqual(new Set(['NS', 'SOA']));
    expect(aRecord.id).not.toBe('');
    expect(alias).toMatchObject({ isAlias: true, type: 'A' });
    expect(badA.status).toBe(400);
    expect(duplicate.status).toBe(409);
    expect(await duplicate.json()).toMatchObject({ error: { message: /already an entry/ } });
    expect(outside.status).toBe(400);
    expect([update.status, deleted.status, deletedAgain.status]).toEqual([204, 204, 404]);
    expect(staleUpdate.status).toBe(409);
    expect(afterChanges.entries.map((entry) => [entry.type, entry.name, entry.target])).toEqual(
      expect.arrayContaining([
        ['A', `www2.${zone}`, '192.0.2.30'],
        ['MX', zone, '10 mail.example.com'],
      ]),
    );
    expect(afterChanges.entries.some((entry) => entry.type === 'TXT')).toBe(false);
  });

  it('should answer 409 for a taken zone name and 404 once the zone is deleted', async () => {
    // Arrange
    const zone = `${uniqueName(NAME_PREFIX)}.dev`;
    await send('/domains', 'POST', { domainName: zone });
    created.domains.push(zone);

    // Act
    const taken = await send('/domains', 'POST', { domainName: zone });
    const deleted = await send(`/domains/${zone}`, 'DELETE');
    const afterDelete = await send(`/domains/${zone}`);

    // Assert
    expect(taken.status).toBe(409);
    expect(deleted.status).toBe(204);
    expect(afterDelete.status).toBe(404);
  });

  it('should issue a certificate for a domain with a DNS zone and delete it', async () => {
    // Arrange
    const certificateName = uniqueName(NAME_PREFIX);
    const zone = `${certificateName}.dev`;
    const domainName = `www.${zone}`;
    // Without a zone for the domain, the emulator fails the validation
    await send('/domains', 'POST', { domainName: zone });
    created.domains.push(zone);

    // Act
    const createResponse = await send('/certificates', 'POST', {
      certificateName,
      domainName,
      subjectAlternativeNames: [zone],
    });
    created.certificates.push(certificateName);
    const pending = ((await createResponse.json()) as { certificate: CertificateSummary })
      .certificate;
    const deadline = Date.now() + STATE_TIMEOUT_MS;
    let issued: CertificateSummary | undefined;
    while (Date.now() < deadline) {
      const { certificates } = await readJson<{ certificates: CertificateSummary[] }>(
        '/certificates',
      );
      issued = certificates.find((certificate) => certificate.name === certificateName);
      if (issued?.status === 'ISSUED') break;
      await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
    }
    const deleted = await send(`/certificates/${certificateName}`, 'DELETE');
    const deletedAgain = await send(`/certificates/${certificateName}`, 'DELETE');

    // Assert
    expect(createResponse.status).toBe(201);
    expect(pending).toMatchObject({ status: 'PENDING_VALIDATION', domainName });
    expect(issued).toMatchObject({
      status: 'ISSUED',
      inUseResourceCount: 0,
      subjectAlternativeNames: expect.arrayContaining([zone]) as string[],
    });
    expect(issued?.domainValidationRecords).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ domainName, recordName: null, validationStatus: 'SUCCESS' }),
        expect.objectContaining({ domainName: zone }),
      ]),
    );
    expect([deleted.status, deletedAgain.status]).toEqual([204, 404]);
  });
});
