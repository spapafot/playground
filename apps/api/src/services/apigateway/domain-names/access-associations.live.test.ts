import { afterAll, expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import {
  app,
  createExecuteApiEndpoint,
  expectStatus,
  importTestCertificate,
  LIVE_NAME_PREFIX,
  readJson,
  sendJson,
} from '../apigateway-live-helpers.js';
import type { AccessAssociation, ExecuteApiEndpoint } from './access-associations-service.js';
import type { DomainNameSummary } from './domain-name-mappers.js';

const ASSOCIATIONS_PATH = '/api/apigateway/domain-name-access-associations';
const POLICY = JSON.stringify({
  Version: '2012-10-17',
  Statement: [
    { Effect: 'Allow', Principal: '*', Action: 'execute-api:Invoke', Resource: 'execute-api:/*' },
  ],
});

async function listAssociations(): Promise<AccessAssociation[]> {
  return (
    await readJson<{ accessAssociations: AccessAssociation[] }>(
      await app.request(ASSOCIATIONS_PATH),
      200,
    )
  ).accessAssociations;
}

describeLive('domain name access associations against the emulator', () => {
  const cleanups: (() => unknown)[] = [];

  afterAll(async () => {
    for (const cleanup of cleanups.reverse()) await cleanup();
  });

  it('should associate a VPC endpoint with a private domain name until the domain goes', async () => {
    // Arrange
    const domainName = `${uniqueName(LIVE_NAME_PREFIX)}.example.com`;
    const certificate = await importTestCertificate(domainName);
    cleanups.push(certificate.remove);
    const endpoint = await createExecuteApiEndpoint();
    cleanups.push(endpoint.remove);
    const { domainName: domain } = await readJson<{ domainName: DomainNameSummary }>(
      await sendJson('/api/apigateway/domain-names', 'POST', {
        kind: 'rest',
        domainName,
        endpointType: 'PRIVATE',
        certificateArn: certificate.arn,
        securityPolicy: 'TLS_1_2',
        policy: POLICY,
        tags: {},
      }),
      201,
    );
    const domainPath = `/api/apigateway/domain-names/rest/${encodeURIComponent(domain.key)}`;
    cleanups.push(() => app.request(domainPath, { method: 'DELETE' }));

    // Act
    const { vpcEndpoints } = await readJson<{ vpcEndpoints: ExecuteApiEndpoint[] }>(
      await app.request(`${ASSOCIATIONS_PATH}/vpc-endpoints`),
      200,
    );
    const { accessAssociation } = await readJson<{ accessAssociation: AccessAssociation }>(
      await sendJson(ASSOCIATIONS_PATH, 'POST', {
        domainNameArn: domain.arn,
        vpcEndpointId: endpoint.id,
      }),
      201,
    );
    const duplicate = await sendJson(ASSOCIATIONS_PATH, 'POST', {
      domainNameArn: domain.arn,
      vpcEndpointId: endpoint.id,
    });
    const listed = await listAssociations();
    await expectStatus(await app.request(domainPath, { method: 'DELETE' }), 204);
    const afterDomainDelete = await listAssociations();

    // Assert
    expect(domain).toMatchObject({ endpointType: 'PRIVATE', apiGatewayDomainName: null });
    expect(domain.domainNameId).not.toBeNull();
    expect(vpcEndpoints.map((entry) => entry.id)).toContain(endpoint.id);
    expect(accessAssociation).toMatchObject({
      domainKey: domain.key,
      sourceType: 'VPCE',
      source: endpoint.id,
    });
    expect(duplicate.status).toBe(409);
    expect(listed.map((entry) => entry.arn)).toContain(accessAssociation.arn);
    expect(afterDomainDelete.map((entry) => entry.arn)).not.toContain(accessAssociation.arn);
  });
});
