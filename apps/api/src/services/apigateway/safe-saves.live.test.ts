import {
  CreateDomainNameCommand as CreateRestDomainNameCommand,
  CreateAuthorizerCommand as CreateRestAuthorizerCommand,
  CreateRestApiCommand,
  DeleteRestApiCommand,
  GetDomainNameCommand as GetRestDomainNameCommand,
  GetAuthorizerCommand as GetRestAuthorizerCommand,
  GetMethodCommand,
  PutIntegrationCommand,
  PutIntegrationResponseCommand,
  PutMethodCommand,
  PutMethodResponseCommand,
} from '@aws-sdk/client-api-gateway';
import {
  CreateApiCommand,
  CreateAuthorizerCommand as CreateHttpAuthorizerCommand,
  CreateDomainNameCommand as CreateHttpDomainNameCommand,
  CreateIntegrationCommand,
  CreateIntegrationResponseCommand,
  CreateRouteCommand,
  DeleteApiCommand,
  GetAuthorizerCommand as GetHttpAuthorizerCommand,
  GetDomainNameCommand as GetHttpDomainNameCommand,
  GetIntegrationCommand,
  GetIntegrationResponsesCommand,
  GetIntegrationsCommand,
  GetRouteCommand,
  UpdateAuthorizerCommand as UpdateHttpAuthorizerCommand,
  UpdateRouteCommand,
} from '@aws-sdk/client-apigatewayv2';
import { afterAll, expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../test/live-emulator.js';
import {
  app,
  createCognitoLogin,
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
const INVOKE_ROLE = 'arn:aws:iam::000000000000:role/authorizer-invoke';
const AUTHORIZER_URI =
  'arn:aws:apigateway:us-east-1:lambda:path/2015-03-31/functions/arn:aws:lambda:us-east-1:000000000000:function:check/invocations';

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

  it('should keep the role of a Lambda authorizer and the audience added elsewhere', async () => {
    // Arrange
    const client = httpSdkClient();
    const login = await createCognitoLogin(uniqueName(LIVE_NAME_PREFIX));
    cleanups.push(login.remove);
    const { ApiId = '' } = await client.send(
      new CreateApiCommand({ Name: uniqueName(LIVE_NAME_PREFIX), ProtocolType: 'HTTP' }),
    );
    cleanups.push(() => client.send(new DeleteApiCommand({ ApiId })));
    const lambda = await client.send(
      new CreateHttpAuthorizerCommand({
        ApiId,
        Name: 'function',
        AuthorizerType: 'REQUEST',
        AuthorizerUri: AUTHORIZER_URI,
        AuthorizerCredentialsArn: INVOKE_ROLE,
        AuthorizerPayloadFormatVersion: '2.0',
        EnableSimpleResponses: true,
        IdentitySource: ['$request.header.Authorization', '$request.header.X-Tenant'],
      }),
    );
    const jwt = await client.send(
      new CreateHttpAuthorizerCommand({
        ApiId,
        Name: 'jwt',
        AuthorizerType: 'JWT',
        IdentitySource: ['$request.header.Authorization'],
        JwtConfiguration: { Issuer: login.issuer, Audience: ['web'] },
      }),
    );
    const read = (AuthorizerId?: string) =>
      client.send(new GetHttpAuthorizerCommand({ ApiId, AuthorizerId }));
    const [lambdaBefore, jwtBefore] = [
      await read(lambda.AuthorizerId),
      await read(jwt.AuthorizerId),
    ];
    const save = (authorizerId: string | undefined, changes: object) =>
      sendJson(`${API}/http-apis/${ApiId}/authorizers/${authorizerId}`, 'PUT', changes);
    await client.send(
      new UpdateHttpAuthorizerCommand({
        ApiId,
        AuthorizerId: jwt.AuthorizerId,
        JwtConfiguration: { Issuer: login.issuer, Audience: ['web', 'added-elsewhere'] },
      }),
    );

    // Act
    await expectStatus(await save(lambda.AuthorizerId, { resultTtlInSeconds: 60 }), 200);
    await expectStatus(
      await save(jwt.AuthorizerId, {
        audiences: ['web', 'mobile'],
        loaded: { audiences: ['web'] },
      }),
      200,
    );

    // Assert
    const [lambdaAfter, jwtAfter] = [await read(lambda.AuthorizerId), await read(jwt.AuthorizerId)];
    expect(lambdaBefore.AuthorizerCredentialsArn).toBe(INVOKE_ROLE);
    expect(lambdaAfter).toEqual({
      ...lambdaBefore,
      AuthorizerResultTtlInSeconds: 60,
      $metadata: lambdaAfter.$metadata,
    });
    expect(jwtAfter).toEqual({
      ...jwtBefore,
      JwtConfiguration: { Issuer: login.issuer, Audience: ['web', 'added-elsewhere', 'mobile'] },
      $metadata: jwtAfter.$metadata,
    });
  });

  it('should not open an HTTP route that was protected since the dialog was opened', async () => {
    // Arrange
    const client = httpSdkClient();
    const { ApiId = '' } = await client.send(
      new CreateApiCommand({ Name: uniqueName(LIVE_NAME_PREFIX), ProtocolType: 'HTTP' }),
    );
    cleanups.push(() => client.send(new DeleteApiCommand({ ApiId })));
    const { AuthorizerId } = await client.send(
      new CreateHttpAuthorizerCommand({
        ApiId,
        Name: 'function',
        AuthorizerType: 'REQUEST',
        AuthorizerUri: AUTHORIZER_URI,
        AuthorizerPayloadFormatVersion: '2.0',
        IdentitySource: ['$request.header.Authorization'],
      }),
    );
    const { RouteId } = await client.send(
      new CreateRouteCommand({ ApiId, RouteKey: 'GET /orders', OperationName: 'ListOrders' }),
    );
    await client.send(
      new UpdateRouteCommand({ ApiId, RouteId, AuthorizationType: 'CUSTOM', AuthorizerId }),
    );
    const read = () => client.send(new GetRouteCommand({ ApiId, RouteId }));
    const before = await read();
    const save = (loaded: object) =>
      sendJson(`${API}/http-apis/${ApiId}/routes/${RouteId}/authorization`, 'PUT', {
        authorizationType: 'AWS_IAM',
        authorizerId: null,
        scopes: [],
        loaded,
      });

    // Act
    await expectStatus(
      await save({ authorizationType: 'NONE', authorizerId: null, scopes: [] }),
      409,
    );
    const refused = await read();
    await expectStatus(
      await save({ authorizationType: 'CUSTOM', authorizerId: AuthorizerId, scopes: [] }),
      200,
    );

    // Assert
    expect(refused).toEqual({ ...before, $metadata: refused.$metadata });
    const after = await read();
    expect(after).toMatchObject({ AuthorizationType: 'AWS_IAM', OperationName: 'ListOrders' });
    expect(after.AuthorizerId ?? '').toBe('');
  });

  it('should keep the settings of a REST authorizer that did not change', async () => {
    // Arrange
    const client = restSdkClient();
    const pools = await Promise.all(
      ['a', 'b', 'c'].map((suffix) =>
        createCognitoLogin(`${uniqueName(LIVE_NAME_PREFIX)}-${suffix}`),
      ),
    );
    cleanups.push(...pools.map((pool) => pool.remove));
    const [shown = '', addedElsewhere = '', added = ''] = pools.map(
      ({ issuer }) =>
        `arn:aws:cognito-idp:us-east-1:000000000000:userpool/${issuer.split('/').pop()}`,
    );
    const { id: restApiId = '' } = await client.send(
      new CreateRestApiCommand({ name: uniqueName(LIVE_NAME_PREFIX) }),
    );
    cleanups.push(() => client.send(new DeleteRestApiCommand({ restApiId })));
    const token = await client.send(
      new CreateRestAuthorizerCommand({
        restApiId,
        name: 'token',
        type: 'TOKEN',
        authType: 'custom',
        authorizerUri: AUTHORIZER_URI,
        authorizerCredentials: INVOKE_ROLE,
        identitySource: 'method.request.header.X-Token',
        identityValidationExpression: '^Bearer',
        authorizerResultTtlInSeconds: 0,
      }),
    );
    const cognito = await client.send(
      new CreateRestAuthorizerCommand({
        restApiId,
        name: 'cognito',
        type: 'COGNITO_USER_POOLS',
        identitySource: 'method.request.header.Authorization',
        providerARNs: [shown, addedElsewhere],
      }),
    );
    const read = (authorizerId?: string) =>
      client.send(new GetRestAuthorizerCommand({ restApiId, authorizerId }));
    const [tokenBefore, cognitoBefore] = [await read(token.id), await read(cognito.id)];
    const save = (authorizerId: string | undefined, changes: object) =>
      sendJson(`${API}/rest-apis/${restApiId}/authorizers/${authorizerId}`, 'PUT', changes);

    // Act
    await expectStatus(await save(token.id, { name: 'renamed' }), 200);
    await expectStatus(
      await save(cognito.id, {
        providerArns: [shown, added],
        loaded: { providerArns: [shown] },
      }),
      200,
    );

    // Assert
    const [tokenAfter, cognitoAfter] = [await read(token.id), await read(cognito.id)];
    expect(tokenAfter).toEqual({
      ...tokenBefore,
      name: 'renamed',
      $metadata: tokenAfter.$metadata,
    });
    expect({ ...cognitoAfter, providerARNs: cognitoAfter.providerARNs?.sort() }).toEqual({
      ...cognitoBefore,
      providerARNs: [shown, addedElsewhere, added].sort(),
      $metadata: cognitoAfter.$metadata,
    });
  });
});
