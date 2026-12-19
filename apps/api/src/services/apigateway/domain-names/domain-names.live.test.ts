import { afterAll, expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import {
  app,
  createTestFunction,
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

const BACKEND_SOURCE = `export const handler = async () => ({ statusCode: 200, body: 'hello' });\n`;
// API Gateway answers a path that no mapping covers with 403
const UNMAPPED_STATUS = 403;

function domainNameFor(name: string): string {
  return `${name}.example.com`;
}

function invokeDomain(domain: DomainNameSummary, certificate: TestCertificate, path: string) {
  return invokeDeployedApi(`https://${domain.apiGatewayDomainName ?? ''}${path}`, {
    headers: { host: domain.domainName },
    trustedServer: certificate,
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
    await expectStatus(
      await app.request(`${domainPath}/mappings/${mappings[0]?.id ?? ''}`, { method: 'DELETE' }),
      204,
    );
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
    expect(afterDelete.status).toBe(UNMAPPED_STATUS);
  });
});
