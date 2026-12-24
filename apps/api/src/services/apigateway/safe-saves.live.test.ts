import {
  CreateDomainNameCommand as CreateRestDomainNameCommand,
  GetDomainNameCommand as GetRestDomainNameCommand,
} from '@aws-sdk/client-api-gateway';
import {
  CreateDomainNameCommand as CreateHttpDomainNameCommand,
  GetDomainNameCommand as GetHttpDomainNameCommand,
} from '@aws-sdk/client-apigatewayv2';
import { afterAll, expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../test/live-emulator.js';
import {
  app,
  expectStatus,
  httpSdkClient,
  importTestCertificate,
  LIVE_NAME_PREFIX,
  restSdkClient,
  sendJson,
} from './apigateway-live-helpers.js';

const API = '/api/apigateway';
const NEWER_POLICY = 'SecurityPolicy_TLS13_1_3_2025_09';

/** Each test makes a resource with settings that Playground does not show, and saves one change. */
describeLive('saves that keep what the user did not change, against the emulator', () => {
  const cleanups: (() => unknown)[] = [];

  afterAll(async () => {
    for (const cleanup of cleanups.reverse()) await cleanup();
  });

  it('should keep the newer security policy of a REST domain name', async () => {
    // Arrange
    const domainName = `${uniqueName(LIVE_NAME_PREFIX)}.example.com`;
    const first = await importTestCertificate(domainName);
    const second = await importTestCertificate(domainName);
    cleanups.push(first.remove, second.remove);
    const client = restSdkClient();
    await client.send(
      new CreateRestDomainNameCommand({
        domainName,
        regionalCertificateArn: first.arn,
        endpointConfiguration: { types: ['REGIONAL'] },
        securityPolicy: NEWER_POLICY,
        endpointAccessMode: 'STRICT',
      }),
    );
    const path = `${API}/domain-names/rest/${domainName}`;
    cleanups.push(() => app.request(path, { method: 'DELETE' }));
    const read = () => client.send(new GetRestDomainNameCommand({ domainName }));
    const before = await read();

    // Act
    await expectStatus(await sendJson(path, 'PUT', { certificateArn: second.arn }), 200);

    // Assert
    const after = await read();
    expect(before.securityPolicy).toBe(NEWER_POLICY);
    expect(after).toEqual({
      ...before,
      regionalCertificateArn: second.arn,
      domainNameStatus: after.domainNameStatus,
      $metadata: after.$metadata,
    });
  });

  it('should keep the IP address type and ownership certificate of an HTTP domain name', async () => {
    // Arrange
    const domainName = `${uniqueName(LIVE_NAME_PREFIX)}.example.com`;
    const first = await importTestCertificate(domainName);
    const second = await importTestCertificate(domainName);
    cleanups.push(first.remove, second.remove);
    const client = httpSdkClient();
    await client.send(
      new CreateHttpDomainNameCommand({
        DomainName: domainName,
        RoutingMode: 'ROUTING_RULE_THEN_API_MAPPING',
        DomainNameConfigurations: [
          {
            CertificateArn: first.arn,
            EndpointType: 'REGIONAL',
            SecurityPolicy: 'TLS_1_2',
            IpAddressType: 'dualstack',
            OwnershipVerificationCertificateArn: first.arn,
          },
        ],
      }),
    );
    const path = `${API}/domain-names/http/${domainName}`;
    cleanups.push(() => app.request(path, { method: 'DELETE' }));

    // Act
    await expectStatus(await sendJson(path, 'PUT', { certificateArn: second.arn }), 200);

    // Assert
    const after = await client.send(new GetHttpDomainNameCommand({ DomainName: domainName }));
    expect(after.RoutingMode).toBe('ROUTING_RULE_THEN_API_MAPPING');
    expect(after.DomainNameConfigurations).toEqual([
      expect.objectContaining({
        CertificateArn: second.arn,
        IpAddressType: 'dualstack',
        OwnershipVerificationCertificateArn: first.arn,
      }),
    ]);
  });
});
