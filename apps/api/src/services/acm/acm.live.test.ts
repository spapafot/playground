import { afterAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../test/live-emulator.js';
import {
  createTestDomainCertificate,
  type TestDomainCertificate,
} from '../apigateway/domain-names/test-domain-certificate.js';
import {
  createRecords as createZoneRecords,
  createZone,
  deleteCreatedZones,
  listRecords,
  record,
} from '../route53/route53-live-zones.js';
import type { CertificateDetailDto, CertificateRef, CertificateSummaryDto } from './acm-service.js';
import type { CertificateDomainDto } from './dns-records-service.js';

const PREFIX = 'f3-acm-live';
const POLL_INTERVAL_MS = 500;
const POLL_ATTEMPTS = 40;

const app = liveApp();
const certificateIds: string[] = [];
const cleanUpSteps: Array<() => Promise<unknown>> = [];

function certificatePath(id: string, suffix = ''): string {
  return `/api/acm/certificates/${encodeURIComponent(id)}${suffix}`;
}

function send(method: string, path: string, body?: unknown): Promise<Response> {
  return Promise.resolve(
    app.request(path, {
      method,
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  );
}

async function readJson<Body>(response: Response, status = 200): Promise<Body> {
  const text = await response.text();
  expect(response.status, text).toBe(status);
  return JSON.parse(text) as Body;
}

async function create(path: string, body: unknown): Promise<CertificateRef> {
  const { certificate } = await readJson<{ certificate: CertificateRef }>(
    await send('POST', `/api/acm${path}`, body),
    201,
  );
  certificateIds.push(certificate.id);
  return certificate;
}

function importInput({ certificate, privateKey }: TestDomainCertificate) {
  return { certificateBody: certificate, privateKey };
}

async function getCertificate(id: string): Promise<CertificateDetailDto> {
  return (
    await readJson<{ certificate: CertificateDetailDto }>(await send('GET', certificatePath(id)))
  ).certificate;
}

/** ACM moves a request on by itself, and lets go of a deleted resource a few seconds later. */
async function waitFor<Result>(
  read: () => Promise<Result>,
  isDone: (result: Result) => boolean,
): Promise<Result> {
  for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt += 1) {
    const result = await read();
    if (isDone(result)) return result;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
  throw new Error(`Gave up after ${POLL_ATTEMPTS} attempts.`);
}

describeLive('Certificate Manager against the emulator', () => {
  afterAll(async () => {
    for (const step of cleanUpSteps.reverse()) await step();
    for (const id of certificateIds) {
      await waitFor(
        () => send('DELETE', certificatePath(id)),
        (response) => response.status === 204 || response.status === 404,
      );
    }
    await deleteCreatedZones();
  });

  it('should import a certificate, replace it under the same ARN and delete it', async () => {
    // Arrange
    const domainName = `${uniqueName(PREFIX)}.example.net`;
    const newDomainName = `new-${domainName}`;

    // Act
    const created = await create('/certificates/import', {
      ...importInput(createTestDomainCertificate(domainName)),
      tags: { team: 'web', old: 'x' },
    });
    const imported = await getCertificate(created.id);
    const reimport = await send(
      'PUT',
      certificatePath(created.id, '/import'),
      importInput(createTestDomainCertificate(newDomainName)),
    );
    const tagging = await send('PUT', certificatePath(created.id, '/tags'), {
      tags: { team: 'api' },
      loaded: { team: 'web', old: 'x' },
    });
    const replaced = await getCertificate(created.id);
    const deletion = await send('DELETE', certificatePath(created.id));
    const afterDeletion = await send('GET', certificatePath(created.id));

    // Assert
    expect(imported).toMatchObject({
      arn: created.arn,
      domainName,
      status: 'ISSUED',
      type: 'IMPORTED',
      keyPairOrigin: 'CUSTOMER_PROVIDED',
      keyAlgorithm: 'RSA-2048',
      signatureAlgorithm: 'SHA256WITHRSA',
      renewalEligibility: 'INELIGIBLE',
      validationMethod: null,
      domainValidations: [],
      issuedAt: null,
      inUseBy: [],
      tags: { team: 'web', old: 'x' },
    });
    expect(reimport.status).toBe(204);
    expect(tagging.status).toBe(204);
    expect(replaced).toMatchObject({
      arn: created.arn,
      domainName: newDomainName,
      createdAt: imported.createdAt,
      tags: { team: 'api' },
    });
    expect(deletion.status).toBe(204);
    expect(afterDeletion.status).toBe(404);
  });

  it('should request a certificate with an EC key, list it and give its records', async () => {
    // Arrange: a name that is not reserved waits for its records
    const domainName = `${uniqueName(PREFIX)}.net`;

    // Act
    const created = await create('/certificates', {
      domainNames: [domainName, `*.${domainName}`],
      keyAlgorithm: 'EC_prime256v1',
      allowsExport: true,
      tags: { team: 'web' },
    });
    const certificate = await getCertificate(created.id);
    const { certificates } = await readJson<{ certificates: CertificateSummaryDto[] }>(
      await send('GET', '/api/acm/certificates'),
    );
    const { services } = await readJson<{
      services: Array<{ id: string; resourceCount: number | null }>;
    }>(await send('GET', '/api/services'));
    // The list behind the certificate fields of API Gateway, load balancers, Cognito and VPN
    const { certificates: options } = await readJson<{
      certificates: Array<{ domainName: string }>;
    }>(await send('GET', '/api/apigateway/domain-names/certificates'));

    // Assert
    expect(options.map((option) => option.domainName)).toContain(domainName);
    expect(certificate).toMatchObject({
      domainName,
      alternativeNames: [domainName, `*.${domainName}`],
      status: 'PENDING_VALIDATION',
      type: 'AMAZON_ISSUED',
      keyPairOrigin: 'AWS_MANAGED',
      exportOption: 'ENABLED',
      validationMethod: 'DNS',
      tags: { team: 'web' },
    });
    const [ownRecord, wildcardRecord] = certificate.domainValidations.map(({ record }) => record);
    expect(ownRecord).toMatchObject({ type: 'CNAME', name: expect.stringContaining(domainName) });
    expect(wildcardRecord).toEqual(ownRecord);
    expect(certificates.find(({ id }) => id === created.id)).toMatchObject({
      domainName,
      status: 'PENDING_VALIDATION',
      keyAlgorithm: 'EC-prime256v1',
      isInUse: false,
    });
    expect(services.find(({ id }) => id === 'acm')?.resourceCount).toBeGreaterThanOrEqual(1);
  });

  it('should tell why a request for a reserved name failed', async () => {
    // Act
    const created = await create('/certificates', {
      domainNames: [`${uniqueName(PREFIX)}.example.net`],
      keyAlgorithm: 'RSA_2048',
      allowsExport: false,
    });
    const failed = await waitFor(
      () => getCertificate(created.id),
      ({ status }) => status !== 'PENDING_VALIDATION',
    );

    // Assert
    expect(failed.status).toBe('FAILED');
    expect(failed.failureReason).toBe('ADDITIONAL_VERIFICATION_REQUIRED');
  });

  it('should create the records in Route 53, after which the certificate is issued', async () => {
    // Arrange: two zones of one name, of which ACM reads only one
    const zone = await createZone();
    const twin = await createZone({ name: zone.name });
    const created = await create('/certificates', {
      domainNames: [zone.name, `*.${zone.name}`, `www.${zone.name}`],
      keyAlgorithm: 'RSA_2048',
      allowsExport: false,
    });
    const { domains } = await readJson<{ domains: CertificateDomainDto[] }>(
      await send('GET', certificatePath(created.id, '/domains')),
    );
    const createRecords = async () =>
      send('POST', certificatePath(created.id, '/dns-records'), {
        domainNames: domains.map(({ domainName }) => domainName),
      });

    // Act: the second time every record is there already
    const responses = [await createRecords(), await createRecords()];
    const issued = await waitFor(
      () => getCertificate(created.id),
      ({ status }) => status !== 'PENDING_VALIDATION',
    );

    // Assert
    expect(domains.map(({ hostedZones }) => hostedZones.map(({ id }) => id).sort())).toEqual(
      domains.map(() => [zone.id, twin.id].sort()),
    );
    expect(responses.map(({ status }) => status)).toEqual([201, 201]);
    expect(issued.status).toBe('ISSUED');
    const records = (await listRecords(zone)).filter(({ type }) => type === 'CNAME');
    expect(records).toHaveLength(2);
  });

  it.each([
    { title: 'the parent zone without an NS record', isDelegated: false },
    { title: 'the child zone with an NS record in its parent', isDelegated: true },
  ])('should create the record in $title', async ({ isDelegated }) => {
    // Arrange: the name of the child has two labels more than the one of its parent
    const parent = await createZone();
    const child = await createZone({ name: `a.b.${parent.name}` });
    if (isDelegated) {
      await createZoneRecords(parent, [
        record({ name: child.name, type: 'NS', values: child.nameServers }),
      ]);
    }
    const domainNames = [`www.${child.name}`];
    const created = await create('/certificates', {
      domainNames,
      keyAlgorithm: 'RSA_2048',
      allowsExport: false,
    });
    const { domains } = await readJson<{ domains: CertificateDomainDto[] }>(
      await send('GET', certificatePath(created.id, '/domains')),
    );

    // Act
    const { hostedZones } = await readJson<{ hostedZones: CertificateDomainDto['hostedZones'] }>(
      await send('POST', certificatePath(created.id, '/dns-records'), { domainNames }),
      201,
    );
    const issued = await waitFor(
      () => getCertificate(created.id),
      ({ status }) => status !== 'PENDING_VALIDATION',
    );

    // Assert
    const [asked, unasked] = isDelegated ? [child, []] : [parent, [child]];
    const toZone = ({ id, name }: { id: string; name: string }) => ({ id, name });
    expect(domains).toEqual([
      {
        domainName: domainNames[0],
        hostedZones: [toZone(asked)],
        unaskedZones: unasked.map(toZone),
      },
    ]);
    expect(hostedZones).toEqual([toZone(asked)]);
    expect(issued.status).toBe('ISSUED');
  });

  it('should refuse the record of a domain that Route 53 does not have', async () => {
    // Arrange
    const domainName = `${uniqueName(PREFIX)}.net`;
    const created = await create('/certificates', {
      domainNames: [domainName],
      keyAlgorithm: 'RSA_2048',
      allowsExport: false,
    });

    // Act
    const response = await send('POST', certificatePath(created.id, '/dns-records'), {
      domainNames: [domainName],
    });

    // Assert
    expect(response.status).toBe(400);
    expect(await response.text()).toContain(`no public hosted zone for ${domainName}`);
  });

  it('should name the resource that uses a certificate and refuse to delete it', async () => {
    // Arrange
    const domainName = `${uniqueName(PREFIX)}.example.net`;
    const created = await create(
      '/certificates/import',
      importInput(createTestDomainCertificate(domainName)),
    );
    await readJson(
      await send('POST', '/api/apigateway/domain-names', {
        kind: 'http',
        domainName,
        endpointType: 'REGIONAL',
        certificateArn: created.arn,
        securityPolicy: 'TLS_1_2',
        tags: {},
      }),
      201,
    );
    cleanUpSteps.push(() => send('DELETE', `/api/apigateway/domain-names/http/${domainName}`));

    // Act
    const certificate = await waitFor(
      () => getCertificate(created.id),
      ({ inUseBy }) => inUseBy.length > 0,
    );
    const deletion = await send('DELETE', certificatePath(created.id));

    // Assert
    expect(certificate.inUseBy).toEqual([
      `arn:aws:apigateway:us-east-1::/domainnames/${domainName}`,
    ]);
    expect(deletion.status).toBe(409);
  });
});
