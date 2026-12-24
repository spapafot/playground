import {
  CreateDomainNameCommand as CreateRestDomainNameCommand,
  CreateRestApiCommand,
  DeleteRestApiCommand,
  GetDomainNameCommand as GetRestDomainNameCommand,
  GetMethodCommand,
  PutIntegrationCommand,
  PutIntegrationResponseCommand,
  PutMethodCommand,
  PutMethodResponseCommand,
} from '@aws-sdk/client-api-gateway';
import {
  CreateApiCommand,
  CreateDomainNameCommand as CreateHttpDomainNameCommand,
  CreateIntegrationCommand,
  CreateIntegrationResponseCommand,
  CreateRouteCommand,
  DeleteApiCommand,
  GetDomainNameCommand as GetHttpDomainNameCommand,
  GetIntegrationCommand,
  GetIntegrationResponsesCommand,
  GetIntegrationsCommand,
  GetRouteCommand,
} from '@aws-sdk/client-apigatewayv2';
import { afterAll, expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../test/live-emulator.js';
import {
  app,
  expectStatus,
  httpSdkClient,
  importTestCertificate,
  LIVE_NAME_PREFIX,
  readJson,
  restSdkClient,
  sendJson,
} from './apigateway-live-helpers.js';
import type { RestMethodDetail } from './rest-apis/rest-api-mappers.js';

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

  it('should keep the timeout and the other templates of a WebSocket integration', async () => {
    // Arrange
    const client = httpSdkClient();
    const api = await client.send(
      new CreateApiCommand({
        Name: uniqueName(LIVE_NAME_PREFIX),
        ProtocolType: 'WEBSOCKET',
        RouteSelectionExpression: '$request.body.action',
      }),
    );
    const ApiId = api.ApiId ?? '';
    cleanups.push(() => client.send(new DeleteApiCommand({ ApiId })));
    const { IntegrationId } = await client.send(
      new CreateIntegrationCommand({
        ApiId,
        IntegrationType: 'MOCK',
        TimeoutInMillis: 5000,
        TemplateSelectionExpression: '$request.body.kind',
        RequestTemplates: { $default: '{"statusCode": 200}', image: '{"statusCode": 201}' },
      }),
    );
    await client.send(
      new CreateIntegrationResponseCommand({
        ApiId,
        IntegrationId,
        IntegrationResponseKey: '$default',
        TemplateSelectionExpression: '\\$default',
        ResponseTemplates: { $default: 'old', image: 'an image' },
      }),
    );
    const { RouteId } = await client.send(
      new CreateRouteCommand({
        ApiId,
        RouteKey: 'ping',
        Target: `integrations/${IntegrationId}`,
        OperationName: 'Ping',
      }),
    );
    const routesPath = `${API}/websocket-apis/${ApiId}/routes`;
    const readIntegration = () => client.send(new GetIntegrationCommand({ ApiId, IntegrationId }));
    const readRoute = () => client.send(new GetRouteCommand({ ApiId, RouteId }));
    const [integrationBefore, routeBefore] = [await readIntegration(), await readRoute()];
    const { routes } = await readJson<{ routes: { integration: { responseBody: string } }[] }>(
      await app.request(routesPath),
      200,
    );
    const save = (responseBody: string) =>
      sendJson(`${routesPath}/${RouteId}`, 'PUT', {
        integration: { type: 'mock', responseBody },
        loaded: routes[0]?.integration,
      });

    // Act
    await expectStatus(await save('new'), 200);
    await expectStatus(await save('newer'), 409);

    // Assert
    const [integrationAfter, routeAfter] = [await readIntegration(), await readRoute()];
    expect(integrationAfter).toEqual({
      ...integrationBefore,
      $metadata: integrationAfter.$metadata,
    });
    expect(routeAfter).toEqual({ ...routeBefore, $metadata: routeAfter.$metadata });
    const responses = await client.send(
      new GetIntegrationResponsesCommand({ ApiId, IntegrationId }),
    );
    expect(responses.Items?.[0]?.ResponseTemplates).toEqual({
      $default: 'new',
      image: 'an image',
    });
  });

  it('should copy a WebSocket integration that another route uses', async () => {
    // Arrange
    const client = httpSdkClient();
    const api = await client.send(
      new CreateApiCommand({
        Name: uniqueName(LIVE_NAME_PREFIX),
        ProtocolType: 'WEBSOCKET',
        RouteSelectionExpression: '$request.body.action',
      }),
    );
    const ApiId = api.ApiId ?? '';
    cleanups.push(() => client.send(new DeleteApiCommand({ ApiId })));
    const shared = await client.send(
      new CreateIntegrationCommand({
        ApiId,
        IntegrationType: 'HTTP_PROXY',
        IntegrationMethod: 'POST',
        IntegrationUri: 'https://example.com/shared',
        TimeoutInMillis: 5000,
      }),
    );
    const Target = `integrations/${shared.IntegrationId}`;
    const createRoute = (RouteKey: string) =>
      client.send(new CreateRouteCommand({ ApiId, RouteKey, Target }));
    const [first, second] = [await createRoute('first'), await createRoute('second')];
    const routePath = (routeId?: string) => `${API}/websocket-apis/${ApiId}/routes/${routeId}`;

    // Act
    await expectStatus(
      await sendJson(routePath(first.RouteId), 'PUT', {
        integration: { type: 'http', method: 'POST', url: 'https://example.com/first' },
      }),
      200,
    );
    const { Items: integrations = [] } = await client.send(new GetIntegrationsCommand({ ApiId }));
    await expectStatus(await app.request(routePath(first.RouteId), { method: 'DELETE' }), 204);

    // Assert
    const uris = integrations.map((item) => [item.IntegrationUri, item.TimeoutInMillis]);
    expect(uris.sort()).toEqual([
      ['https://example.com/first', 5000],
      ['https://example.com/shared', 5000],
    ]);
    const remaining = await client.send(new GetIntegrationsCommand({ ApiId }));
    expect(remaining.Items?.map((item) => item.IntegrationId)).toEqual([shared.IntegrationId]);
    const route = await client.send(new GetRouteCommand({ ApiId, RouteId: second.RouteId }));
    expect(route.Target).toBe(Target);
  });

  it('should keep the settings of a REST method that the forms do not show', async () => {
    // Arrange
    const client = restSdkClient();
    const { id: restApiId = '', rootResourceId: resourceId = '' } = await client.send(
      new CreateRestApiCommand({ name: uniqueName(LIVE_NAME_PREFIX) }),
    );
    cleanups.push(() => client.send(new DeleteRestApiCommand({ restApiId })));
    const key = { restApiId, resourceId, httpMethod: 'POST' };
    const header = 'method.request.header.x-page';
    await client.send(
      new PutMethodCommand({
        ...key,
        authorizationType: 'AWS_IAM',
        operationName: 'CreatePet',
        requestParameters: { [header]: true },
      }),
    );
    await client.send(
      new PutIntegrationCommand({
        ...key,
        type: 'HTTP',
        integrationHttpMethod: 'POST',
        uri: 'https://example.com/pets',
        credentials: 'arn:aws:iam::000000000000:role/backend',
        cacheNamespace: 'pets',
        cacheKeyParameters: [header],
        tlsConfig: { insecureSkipVerification: true },
        timeoutInMillis: 5000,
        requestTemplates: { 'application/json': '{}', 'text/xml': '<pet/>' },
      }),
    );
    await client.send(new PutMethodResponseCommand({ ...key, statusCode: '200' }));
    await client.send(
      new PutIntegrationResponseCommand({
        ...key,
        statusCode: '200',
        responseTemplates: { 'application/json': '{}', 'text/xml': '<ok/>' },
      }),
    );
    const read = () => client.send(new GetMethodCommand(key));
    const before = await read();
    const path = `${API}/rest-apis/${restApiId}/resources/${resourceId}/methods/POST`;
    const { method } = await readJson<{ method: RestMethodDetail }>(await app.request(path), 200);
    const saveUrl = (url: string, proxy: boolean) =>
      sendJson(`${path}/integration-request`, 'PUT', {
        integration: { type: 'http', method: 'POST', url, proxy },
        loaded: method.integration,
      });

    // Act
    await expectStatus(
      await sendJson(`${path}/method-request`, 'PUT', { apiKeyRequired: true }),
      200,
    );
    await expectStatus(
      await sendJson(`${path}/integration-responses/200`, 'PUT', {
        templates: { 'application/json': '{"new": true}' },
      }),
      200,
    );
    await expectStatus(await saveUrl('https://example.com/new', false), 200);
    const changedInPlace = await read();
    await expectStatus(await saveUrl('https://example.com/newer', false), 409);
    await expectStatus(
      await sendJson(`${path}/integration-request`, 'PUT', {
        integration: {
          type: 'http',
          method: 'POST',
          url: 'https://example.com/new',
          proxy: true,
        },
      }),
      200,
    );
    const turnedIntoProxy = await read();

    // Assert
    const { integrationResponses, ...integration } = before.methodIntegration ?? {};
    expect(changedInPlace).toEqual({
      ...before,
      apiKeyRequired: true,
      methodIntegration: {
        ...integration,
        uri: 'https://example.com/new',
        integrationResponses: {
          '200': {
            ...integrationResponses?.['200'],
            responseTemplates: { 'application/json': '{"new": true}', 'text/xml': '<ok/>' },
          },
        },
      },
      $metadata: changedInPlace.$metadata,
    });
    expect(turnedIntoProxy.methodIntegration).toEqual({
      ...integration,
      type: 'HTTP_PROXY',
      uri: 'https://example.com/new',
    });
  });
});
