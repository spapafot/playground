import { afterAll, expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import {
  app,
  createTestFunction,
  createTestTruststore,
  expectStatus,
  importTestCertificate,
  invokeDeployedApi,
  LIVE_NAME_PREFIX,
  readJson,
  sendJson,
  type TestCertificate,
} from '../apigateway-live-helpers.js';
import type { RestApiDetail } from '../rest-apis/rest-api-mappers.js';
import type { ApiMapping, DomainNameDetail, DomainNameSummary } from './domain-name-mappers.js';
import {
  createTestClientCertificate,
  type TestDomainCertificate,
} from './test-domain-certificate.js';

const BACKEND_SOURCE = `export const handler = async () => ({ statusCode: 200, body: 'hello' });\n`;
// API Gateway answers a path that no mapping covers with 403
const UNMAPPED_STATUS = 403;

function domainNameFor(name: string): string {
  return `${name}.example.com`;
}

function invokeDomain(
  domain: DomainNameSummary,
  certificate: TestCertificate,
  path: string,
  clientCertificate?: TestDomainCertificate,
) {
  return invokeDeployedApi(`https://${domain.apiGatewayDomainName ?? ''}${path}`, {
    headers: { host: domain.domainName },
    trustedServer: certificate,
    clientCertificate,
  });
}

describeLive('custom domain names against the emulator', () => {
  const cleanups: (() => unknown)[] = [];

  afterAll(async () => {
    for (const cleanup of cleanups.reverse()) await cleanup();
  });

  it('should serve a REST API stage under a base path, then at the root of the domain', async () => {
    // Arrange
    const name = uniqueName(LIVE_NAME_PREFIX);
    const certificate = await importTestCertificate(domainNameFor(name));
    cleanups.push(certificate.remove);
    const { restApi } = await readJson<{ restApi: RestApiDetail }>(
      await sendJson('/api/apigateway/rest-apis', 'POST', {
        name,
        endpointType: 'REGIONAL',
        ipAddressType: 'ipv4',
      }),
      201,
    );
    const apiPath = `/api/apigateway/rest-apis/${restApi.id}`;
    cleanups.push(() => app.request(apiPath, { method: 'DELETE' }));
    await expectStatus(
      await sendJson(`${apiPath}/resources/${restApi.rootResourceId ?? ''}/methods`, 'POST', {
        httpMethod: 'GET',
        integration: { type: 'mock' },
      }),
      201,
    );
    for (const stageName of ['dev', 'prod']) {
      await expectStatus(
        await sendJson(`${apiPath}/deployments`, 'POST', { stageName, description: '' }),
        201,
      );
    }

    // Act
    const { domainName } = await readJson<{ domainName: DomainNameSummary }>(
      await sendJson('/api/apigateway/domain-names', 'POST', {
        kind: 'rest',
        domainName: domainNameFor(name),
        endpointType: 'REGIONAL',
        certificateArn: certificate.arn,
        securityPolicy: 'TLS_1_2',
        tags: { team: 'web' },
      }),
      201,
    );
    const domainPath = `/api/apigateway/domain-names/rest/${encodeURIComponent(domainName.key)}`;
    // The mapping goes before the domain name, which API Gateway refuses to delete with mappings
    cleanups.push(() => app.request(domainPath, { method: 'DELETE' }));
    await expectStatus(
      await sendJson(`${domainPath}/mappings`, 'POST', {
        apiId: restApi.id,
        stage: 'dev',
        path: 'shop',
      }),
      201,
    );
    const underBasePath = await invokeDomain(domainName, certificate, '/shop');
    const rootBeforeUpdate = await invokeDomain(domainName, certificate, '/');
    const { mappings } = await readJson<{ mappings: ApiMapping[] }>(
      await sendJson(`${domainPath}/mappings/shop`, 'PUT', {
        apiId: restApi.id,
        stage: 'prod',
        path: '',
      }),
      200,
    );
    const rootAfterUpdate = await invokeDomain(domainName, certificate, '/');
    const detail = await readJson<{ domainName: DomainNameDetail }>(
      await app.request(domainPath),
      200,
    );

    // Assert
    expect(domainName.apiGatewayDomainName).toMatch(/^127\.0\.0\.1:\d+$/);
    expect(underBasePath.status).toBe(200);
    expect(rootBeforeUpdate.status).toBe(UNMAPPED_STATUS);
    expect(mappings).toEqual([
      { id: '(none)', apiId: restApi.id, apiName: name, stage: 'prod', path: '' },
    ]);
    expect(rootAfterUpdate.status).toBe(200);
    expect(detail.domainName).toMatchObject({
      certificateArn: certificate.arn,
      securityPolicy: 'TLS_1_2',
      tags: { team: 'web' },
    });
    await expectStatus(
      await app.request(`${domainPath}/mappings/(none)`, { method: 'DELETE' }),
      204,
    );
    await expectStatus(await app.request(domainPath, { method: 'DELETE' }), 204);
  });

  it('should serve an HTTP API stage under a mapping with several segments', async () => {
    // Arrange
    const name = uniqueName(LIVE_NAME_PREFIX);
    const certificate = await importTestCertificate(domainNameFor(name));
    cleanups.push(certificate.remove);
    const backend = await createTestFunction(name, BACKEND_SOURCE);
    cleanups.push(backend.remove);
    const { api } = await readJson<{ api: { id: string } }>(
      await sendJson('/api/apigateway/http-apis', 'POST', {
        name,
        ipAddressType: 'ipv4',
        integrations: [
          { key: 'fn', type: 'lambda', functionArn: backend.functionArn, grantPermission: true },
        ],
        routes: [{ method: 'GET', path: '/hello', integrationKey: 'fn' }],
        stages: [{ name: '$default', autoDeploy: true }],
      }),
      201,
    );
    cleanups.push(() => app.request(`/api/apigateway/http-apis/${api.id}`, { method: 'DELETE' }));
    const { domainName } = await readJson<{ domainName: DomainNameSummary }>(
      await sendJson('/api/apigateway/domain-names', 'POST', {
        kind: 'http',
        domainName: domainNameFor(name),
        endpointType: 'REGIONAL',
        certificateArn: certificate.arn,
        securityPolicy: 'TLS_1_2',
        tags: {},
      }),
      201,
    );
    const domainPath = `/api/apigateway/domain-names/http/${encodeURIComponent(domainName.key)}`;
    cleanups.push(() => app.request(domainPath, { method: 'DELETE' }));

    // Act
    const { mappings } = await readJson<{ mappings: ApiMapping[] }>(
      await sendJson(`${domainPath}/mappings`, 'POST', {
        apiId: api.id,
        stage: '$default',
        path: 'v1/orders',
      }),
      201,
    );
    const mapped = await invokeDomain(domainName, certificate, '/v1/orders/hello');
    const unmapped = await invokeDomain(domainName, certificate, '/v2/hello');
    const mappingPath = `${domainPath}/mappings/${mappings[0]?.id ?? ''}`;
    // Only the path changes, so the API and the stage stay
    const { mappings: moved } = await readJson<{ mappings: ApiMapping[] }>(
      await sendJson(mappingPath, 'PUT', { path: 'v2' }),
      200,
    );
    const afterMove = await invokeDomain(domainName, certificate, '/v2/hello');
    await expectStatus(await app.request(mappingPath, { method: 'DELETE' }), 204);
    const afterDelete = await invokeDomain(domainName, certificate, '/v1/orders/hello');

    // Assert
    expect(mappings).toEqual([
      {
        id: expect.any(String),
        apiId: api.id,
        apiName: name,
        stage: '$default',
        path: 'v1/orders',
      },
    ]);
    expect(mapped).toMatchObject({ status: 200, body: 'hello' });
    expect(unmapped.status).toBe(UNMAPPED_STATUS);
    expect(moved).toEqual([{ ...mappings[0], path: 'v2' }]);
    expect(afterMove).toMatchObject({ status: 200, body: 'hello' });
    expect(afterDelete.status).toBe(UNMAPPED_STATUS);
  });

  it('should ask callers of a mutual TLS domain name for a certificate its truststore signed', async () => {
    // Arrange
    const name = uniqueName(LIVE_NAME_PREFIX);
    const certificate = await importTestCertificate(domainNameFor(name));
    cleanups.push(certificate.remove);
    // The domain's own certificate is the authority that signs the caller's certificate. A bucket
    // named like the domain's first label would make the emulator refuse calls to the domain.
    const truststore = await createTestTruststore(`${name}-truststore`, certificate.certificate);
    cleanups.push(truststore.remove);
    const clientCertificate = createTestClientCertificate(`${name}-client`, certificate.authority);
    const { restApi } = await readJson<{ restApi: RestApiDetail }>(
      await sendJson('/api/apigateway/rest-apis', 'POST', {
        name,
        endpointType: 'REGIONAL',
        ipAddressType: 'ipv4',
      }),
      201,
    );
    const apiPath = `/api/apigateway/rest-apis/${restApi.id}`;
    cleanups.push(() => app.request(apiPath, { method: 'DELETE' }));
    await expectStatus(
      await sendJson(`${apiPath}/resources/${restApi.rootResourceId ?? ''}/methods`, 'POST', {
        httpMethod: 'GET',
        integration: { type: 'mock' },
      }),
      201,
    );
    await expectStatus(
      await sendJson(`${apiPath}/deployments`, 'POST', { stageName: 'dev', description: '' }),
      201,
    );

    // Act
    const { domainName } = await readJson<{ domainName: DomainNameSummary }>(
      await sendJson('/api/apigateway/domain-names', 'POST', {
        kind: 'rest',
        domainName: domainNameFor(name),
        endpointType: 'REGIONAL',
        certificateArn: certificate.arn,
        securityPolicy: 'TLS_1_2',
        mutualTls: { truststoreUri: truststore.uri },
        ownershipVerificationCertificateArn: certificate.arn,
        tags: {},
      }),
      201,
    );
    const domainPath = `/api/apigateway/domain-names/rest/${encodeURIComponent(domainName.key)}`;
    cleanups.push(() => app.request(domainPath, { method: 'DELETE' }));
    await expectStatus(
      await sendJson(`${domainPath}/mappings`, 'POST', {
        apiId: restApi.id,
        stage: 'dev',
        path: '',
      }),
      201,
    );
    const withClientCertificate = await invokeDomain(
      domainName,
      certificate,
      '/',
      clientCertificate,
    );
    const withoutClientCertificate = await invokeDomain(domainName, certificate, '/').catch(
      (error: unknown) => error,
    );
    const refused = await sendJson(domainPath, 'PUT', {
      mutualTls: null,
      loaded: { mutualTls: { truststoreUri: truststore.uri, truststoreVersion: 'opened' } },
    });
    const { domainName: afterUpdate } = await readJson<{ domainName: DomainNameDetail }>(
      await sendJson(domainPath, 'PUT', {
        certificateArn: certificate.arn,
        securityPolicy: 'TLS_1_2',
        mutualTls: null,
        loaded: { mutualTls: domainName.mutualTls },
      }),
      200,
    );
    const afterTurningOff = await invokeDomain(domainName, certificate, '/');

    // Assert
    expect(domainName).toMatchObject({
      mutualTls: { truststoreUri: truststore.uri, truststoreVersion: null },
      ownershipVerificationCertificateArn: certificate.arn,
    });
    expect(withClientCertificate.status).toBe(200);
    expect(withoutClientCertificate).toMatchObject({
      code: 'ERR_SSL_TLSV13_ALERT_CERTIFICATE_REQUIRED',
    });
    expect(refused.status).toBe(409);
    expect(afterUpdate.mutualTls).toBeNull();
    expect(afterTurningOff.status).toBe(200);
  });

  it('should refuse a mutual TLS truststore that does not exist and add nothing', async () => {
    // Arrange
    const name = uniqueName(LIVE_NAME_PREFIX);
    const certificate = await importTestCertificate(domainNameFor(name));
    cleanups.push(certificate.remove);
    const truststoreUri = `s3://${name}-missing/truststore.pem`;

    // Act
    const response = await sendJson('/api/apigateway/domain-names', 'POST', {
      kind: 'http',
      domainName: domainNameFor(name),
      endpointType: 'REGIONAL',
      certificateArn: certificate.arn,
      securityPolicy: 'TLS_1_2',
      mutualTls: { truststoreUri },
      ownershipVerificationCertificateArn: certificate.arn,
      tags: {},
    });
    const lookup = await app.request(
      `/api/apigateway/domain-names/http/${encodeURIComponent(domainNameFor(name))}`,
    );

    // Assert
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: {
        code: 'InvalidTruststore',
        message: `The truststore ${truststoreUri} does not exist.`,
      },
    });
    expect(lookup.status).toBe(404);
  });

  it('should refuse a truststore object with text outside its certificates and add nothing', async () => {
    // Arrange
    const name = uniqueName(LIVE_NAME_PREFIX);
    const certificate = await importTestCertificate(domainNameFor(name));
    cleanups.push(certificate.remove);
    // A valid certificate with a stray line: bad for API Gateway, harmless if it ever got through
    const truststore = await createTestTruststore(
      `${name}-truststore`,
      `issued by the test CA\n${certificate.certificate}`,
    );
    cleanups.push(truststore.remove);

    // Act
    const response = await sendJson('/api/apigateway/domain-names', 'POST', {
      kind: 'rest',
      domainName: domainNameFor(name),
      endpointType: 'REGIONAL',
      certificateArn: certificate.arn,
      securityPolicy: 'TLS_1_2',
      mutualTls: { truststoreUri: truststore.uri },
      ownershipVerificationCertificateArn: certificate.arn,
      tags: {},
    });
    const { domainNames } = await readJson<{ domainNames: DomainNameSummary[] }>(
      await app.request('/api/apigateway/domain-names'),
      200,
    );

    // Assert
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: {
        code: 'InvalidTruststore',
        message:
          'The truststore must hold only PEM certificates (-----BEGIN CERTIFICATE----- blocks).',
      },
    });
    expect(domainNames.map((domain) => domain.domainName)).not.toContain(domainNameFor(name));
  });

  it('should replace the resource policy of a private REST domain name', async () => {
    // Arrange
    const name = uniqueName(LIVE_NAME_PREFIX);
    const certificate = await importTestCertificate(domainNameFor(name));
    cleanups.push(certificate.remove);
    const policyWith = (effect: string) =>
      JSON.stringify({
        Version: '2012-10-17',
        Statement: [
          {
            Effect: effect,
            Principal: '*',
            Action: 'execute-api:Invoke',
            Resource: 'execute-api:/*',
          },
        ],
      });
    const { domainName } = await readJson<{ domainName: DomainNameSummary }>(
      await sendJson('/api/apigateway/domain-names', 'POST', {
        kind: 'rest',
        domainName: domainNameFor(name),
        endpointType: 'PRIVATE',
        certificateArn: certificate.arn,
        securityPolicy: 'TLS_1_2',
        policy: policyWith('Allow'),
        tags: {},
      }),
      201,
    );
    const domainPath = `/api/apigateway/domain-names/rest/${encodeURIComponent(domainName.key)}`;
    cleanups.push(() => app.request(domainPath, { method: 'DELETE' }));

    // Act
    const updated = await readJson<{ domainName: DomainNameDetail }>(
      await sendJson(`${domainPath}/policy`, 'PUT', { policy: policyWith('Deny') }),
      200,
    );
    const detail = await readJson<{ domainName: DomainNameDetail }>(
      await app.request(domainPath),
      200,
    );

    // Assert
    expect(JSON.parse(updated.domainName.policy ?? '{}')).toEqual(JSON.parse(policyWith('Deny')));
    expect(detail.domainName.policy).toBe(updated.domainName.policy);
  });
});
