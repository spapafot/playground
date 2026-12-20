import { ACMClient, ListCertificatesCommand } from '@aws-sdk/client-acm';
import {
  APIGatewayClient,
  CreateBasePathMappingCommand,
  CreateDomainNameCommand as CreateRestDomainNameCommand,
  DeleteBasePathMappingCommand,
  GetBasePathMappingsCommand,
  GetDomainNameCommand as GetRestDomainNameCommand,
  GetDomainNamesCommand as GetRestDomainNamesCommand,
  GetRestApisCommand,
  UpdateBasePathMappingCommand,
  UpdateDomainNameCommand as UpdateRestDomainNameCommand,
} from '@aws-sdk/client-api-gateway';
import {
  ApiGatewayV2Client,
  CreateApiMappingCommand,
  CreateDomainNameCommand as CreateHttpDomainNameCommand,
  GetApiMappingsCommand,
  GetApisCommand,
  GetDomainNameCommand as GetHttpDomainNameCommand,
  GetDomainNamesCommand as GetHttpDomainNamesCommand,
  UpdateDomainNameCommand as UpdateHttpDomainNameCommand,
} from '@aws-sdk/client-apigatewayv2';
import { mockClient } from 'aws-sdk-client-mock';
import { Hono } from 'hono';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestApigatewayContext } from '../apigateway-test-context.js';
import { createAccessAssociationsService } from './access-associations-service.js';
import { createApiMappingsService } from './api-mappings-service.js';
import { createDomainNamesService } from './domain-names-service.js';
import { createDomainNameRoutes } from './routes.js';

const restMock = mockClient(APIGatewayClient);
const httpMock = mockClient(ApiGatewayV2Client);
const acmMock = mockClient(ACMClient);
const context = createTestApigatewayContext();
const mappings = createApiMappingsService(context);
const service = createDomainNamesService(
  context,
  mappings,
  createAccessAssociationsService(context),
);
const routes = new Hono().route('/domain-names', createDomainNameRoutes(service, mappings));
const CERTIFICATE_ARN = 'arn:aws:acm:us-east-1:000000000000:certificate/0f1e2d3c-aaaa-bbbb';
const NEW_CERTIFICATE_ARN = 'arn:aws:acm:us-east-1:000000000000:certificate/9a8b7c6d-cccc-dddd';
const TRUSTSTORE_URI = 's3://lc-apigw-truststores/truststore.pem';

function send(method: string, path: string, body: unknown): Promise<Response> {
  return Promise.resolve(
    routes.request(path, {
      method,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );
}

beforeEach(() => {
  restMock.reset();
  httpMock.reset();
  acmMock.reset();
});

describe('domain names', () => {
  it('should list HTTP and REST domain names together by name', async () => {
    // Arrange
    httpMock.on(GetHttpDomainNamesCommand).resolves({
      Items: [
        {
          DomainName: 'web.example.com',
          DomainNameConfigurations: [
            { ApiGatewayDomainName: '127.0.0.1:10601', CertificateArn: CERTIFICATE_ARN },
          ],
        },
      ],
    });
    restMock.on(GetRestDomainNamesCommand).resolves({
      items: [
        {
          domainName: 'api.example.com',
          domainNameId: 'abc123',
          endpointConfiguration: { types: ['PRIVATE'] },
          certificateArn: CERTIFICATE_ARN,
          regionalDomainName: 'ignored',
        },
      ],
    });

    // Act
    const domains = await service.listDomainNames();

    // Assert
    expect(domains.map((domain) => [domain.kind, domain.key])).toEqual([
      ['rest', 'api.example.com+abc123'],
      ['http', 'web.example.com'],
    ]);
    expect(domains[0]).toMatchObject({
      endpointType: 'PRIVATE',
      certificateArn: CERTIFICATE_ARN,
      apiGatewayDomainName: null,
    });
    expect(domains[1]?.apiGatewayDomainName).toBe('127.0.0.1:10601');
  });

  it('should create a private REST domain name with its policy and certificate', async () => {
    // Arrange
    restMock.on(CreateRestDomainNameCommand).resolves({ domainName: 'api.example.com' });

    // Act
    const response = await send('POST', '/domain-names', {
      kind: 'rest',
      domainName: 'api.example.com',
      endpointType: 'PRIVATE',
      certificateArn: CERTIFICATE_ARN,
      securityPolicy: 'TLS_1_2',
      policy: '{"Version":"2012-10-17","Statement":[]}',
      tags: {},
    });

    // Assert
    expect(response.status).toBe(201);
    expect(restMock.commandCalls(CreateRestDomainNameCommand)[0]?.args[0].input).toEqual({
      domainName: 'api.example.com',
      certificateArn: CERTIFICATE_ARN,
      regionalCertificateArn: undefined,
      endpointConfiguration: { types: ['PRIVATE'] },
      securityPolicy: 'TLS_1_2',
      policy: '{"Version":"2012-10-17","Statement":[]}',
      tags: undefined,
    });
  });

  it('should create a regional HTTP domain name with its tags', async () => {
    // Arrange
    httpMock.on(CreateHttpDomainNameCommand).resolves({ DomainName: 'web.example.com' });

    // Act
    const response = await send('POST', '/domain-names', {
      kind: 'http',
      domainName: 'web.example.com',
      endpointType: 'REGIONAL',
      certificateArn: CERTIFICATE_ARN,
      securityPolicy: 'TLS_1_2',
      tags: { team: 'web' },
    });

    // Assert
    expect(response.status).toBe(201);
    expect(httpMock.commandCalls(CreateHttpDomainNameCommand)[0]?.args[0].input).toEqual({
      DomainName: 'web.example.com',
      DomainNameConfigurations: [
        { CertificateArn: CERTIFICATE_ARN, EndpointType: 'REGIONAL', SecurityPolicy: 'TLS_1_2' },
      ],
      Tags: { team: 'web' },
    });
  });

  it('should create a regional REST domain name with mutual TLS', async () => {
    // Arrange
    restMock.on(CreateRestDomainNameCommand).resolves({ domainName: 'mtls.example.com' });

    // Act
    const response = await send('POST', '/domain-names', {
      kind: 'rest',
      domainName: 'mtls.example.com',
      endpointType: 'REGIONAL',
      certificateArn: CERTIFICATE_ARN,
      securityPolicy: 'TLS_1_2',
      mutualTls: { truststoreUri: TRUSTSTORE_URI, truststoreVersion: 'v1' },
      ownershipVerificationCertificateArn: NEW_CERTIFICATE_ARN,
      tags: {},
    });

    // Assert
    expect(response.status).toBe(201);
    expect(restMock.commandCalls(CreateRestDomainNameCommand)[0]?.args[0].input).toMatchObject({
      regionalCertificateArn: CERTIFICATE_ARN,
      mutualTlsAuthentication: { truststoreUri: TRUSTSTORE_URI, truststoreVersion: 'v1' },
      ownershipVerificationCertificateArn: NEW_CERTIFICATE_ARN,
    });
  });

  it('should turn mutual TLS off on an HTTP domain name and keep its ownership certificate', async () => {
    // Arrange
    const configuration = {
      CertificateArn: CERTIFICATE_ARN,
      EndpointType: 'REGIONAL' as const,
      SecurityPolicy: 'TLS_1_2' as const,
      OwnershipVerificationCertificateArn: NEW_CERTIFICATE_ARN,
    };
    httpMock.on(GetHttpDomainNameCommand).resolves({
      DomainName: 'web.example.com',
      DomainNameConfigurations: [configuration],
      MutualTlsAuthentication: { TruststoreUri: TRUSTSTORE_URI },
    });
    httpMock.on(UpdateHttpDomainNameCommand).resolves({});
    httpMock.on(GetApiMappingsCommand).resolves({ Items: [] });
    httpMock.on(GetApisCommand).resolves({ Items: [] });

    // Act
    const response = await send('PUT', '/domain-names/http/web.example.com', {
      certificateArn: CERTIFICATE_ARN,
      securityPolicy: 'TLS_1_2',
      mutualTls: null,
    });

    // Assert
    expect(response.status).toBe(200);
    expect(httpMock.commandCalls(UpdateHttpDomainNameCommand)[0]?.args[0].input).toEqual({
      DomainName: 'web.example.com',
      DomainNameConfigurations: [configuration],
      MutualTlsAuthentication: { TruststoreUri: '' },
    });
  });

  it('should patch the truststore of a REST domain name that already uses mutual TLS', async () => {
    // Arrange
    restMock.on(GetRestDomainNameCommand).resolves({
      domainName: 'mtls.example.com',
      endpointConfiguration: { types: ['REGIONAL'] },
      regionalCertificateArn: CERTIFICATE_ARN,
      securityPolicy: 'TLS_1_2',
      mutualTlsAuthentication: { truststoreUri: TRUSTSTORE_URI, truststoreVersion: 'v1' },
      ownershipVerificationCertificateArn: CERTIFICATE_ARN,
    });
    restMock.on(UpdateRestDomainNameCommand).resolves({});
    restMock.on(GetBasePathMappingsCommand).resolves({ items: [] });
    restMock.on(GetRestApisCommand).resolves({ items: [] });

    // Act
    const response = await send('PUT', '/domain-names/rest/mtls.example.com', {
      certificateArn: CERTIFICATE_ARN,
      securityPolicy: 'TLS_1_2',
      mutualTls: { truststoreUri: 's3://lc-apigw-truststores/next.pem' },
      ownershipVerificationCertificateArn: CERTIFICATE_ARN,
    });

    // Assert
    expect(response.status).toBe(200);
    expect(restMock.commandCalls(UpdateRestDomainNameCommand)[0]?.args[0].input).toEqual({
      domainName: 'mtls.example.com',
      patchOperations: [
        {
          op: 'replace',
          path: '/mutualTlsAuthentication/truststoreUri',
          value: 's3://lc-apigw-truststores/next.pem',
        },
        { op: 'replace', path: '/mutualTlsAuthentication/truststoreVersion', value: '' },
      ],
    });
  });

  it.each([
    [{ mutualTls: { truststoreUri: TRUSTSTORE_URI } }, 'ownershipVerificationCertificateArn'],
    [{ mutualTls: { truststoreUri: 'https://example.com/ca.pem' } }, 'truststoreUri'],
    [
      {
        endpointType: 'PRIVATE',
        policy: '{}',
        mutualTls: { truststoreUri: TRUSTSTORE_URI },
        ownershipVerificationCertificateArn: CERTIFICATE_ARN,
      },
      'mutualTls',
    ],
    [{ domainName: 'Not a domain' }, 'domainName'],
    [{ kind: 'http', endpointType: 'PRIVATE' }, 'endpointType'],
    [{ kind: 'http', securityPolicy: 'TLS_1_0' }, 'securityPolicy'],
    [{ endpointType: 'PRIVATE' }, 'policy'],
    [{ certificateArn: 'not-an-arn' }, 'certificateArn'],
  ])('should refuse %j', async (override, field) => {
    // Arrange
    const body = {
      kind: 'rest',
      domainName: 'api.example.com',
      endpointType: 'REGIONAL',
      certificateArn: CERTIFICATE_ARN,
      securityPolicy: 'TLS_1_2',
      tags: {},
      ...override,
    };

    // Act
    const response = await send('POST', '/domain-names', body);

    // Assert
    expect(response.status).toBe(400);
    expect(JSON.stringify(await response.json())).toContain(field);
  });

  it('should patch only the changed settings of a private REST domain name', async () => {
    // Arrange
    restMock.on(GetRestDomainNameCommand).resolves({
      domainName: 'api.example.com',
      domainNameId: 'abc123',
      endpointConfiguration: { types: ['PRIVATE'] },
      certificateArn: CERTIFICATE_ARN,
      securityPolicy: 'TLS_1_2',
    });
    restMock.on(UpdateRestDomainNameCommand).resolves({});
    restMock.on(GetBasePathMappingsCommand).resolves({ items: [] });
    restMock.on(GetRestApisCommand).resolves({ items: [] });

    // Act
    const response = await send('PUT', '/domain-names/rest/api.example.com%2Babc123', {
      certificateArn: NEW_CERTIFICATE_ARN,
      securityPolicy: 'TLS_1_2',
      mutualTls: null,
    });

    // Assert
    expect(response.status).toBe(200);
    expect(restMock.commandCalls(UpdateRestDomainNameCommand)[0]?.args[0].input).toEqual({
      domainName: 'api.example.com',
      domainNameId: 'abc123',
      patchOperations: [{ op: 'replace', path: '/certificateArn', value: NEW_CERTIFICATE_ARN }],
    });
  });

  it('should replace the resource policy of a private REST domain name', async () => {
    // Arrange
    const policy = '{"Version":"2012-10-17","Statement":[]}';
    restMock.on(UpdateRestDomainNameCommand).resolves({});
    restMock.on(GetRestDomainNameCommand).resolves({
      domainName: 'api.example.com',
      domainNameId: 'abc123',
      endpointConfiguration: { types: ['PRIVATE'] },
      policy,
    });
    restMock.on(GetBasePathMappingsCommand).resolves({ items: [] });
    restMock.on(GetRestApisCommand).resolves({ items: [] });

    // Act
    const response = await send('PUT', '/domain-names/rest/api.example.com%2Babc123/policy', {
      policy,
    });

    // Assert
    expect(response.status).toBe(200);
    expect(restMock.commandCalls(UpdateRestDomainNameCommand)[0]?.args[0].input).toEqual({
      domainName: 'api.example.com',
      domainNameId: 'abc123',
      patchOperations: [{ op: 'replace', path: '/policy', value: policy }],
    });
  });

  it('should refuse a resource policy that is not a JSON object', async () => {
    // Act
    const response = await send('PUT', '/domain-names/rest/api.example.com%2Babc123/policy', {
      policy: '[]',
    });

    // Assert
    expect(response.status).toBe(400);
    expect(restMock.commandCalls(UpdateRestDomainNameCommand)).toEqual([]);
  });

  it('should list ACM certificates by domain name', async () => {
    // Arrange
    acmMock.on(ListCertificatesCommand).resolves({
      CertificateSummaryList: [
        { CertificateArn: NEW_CERTIFICATE_ARN, DomainName: 'web.example.com', Status: 'ISSUED' },
        { CertificateArn: CERTIFICATE_ARN, DomainName: '*.example.com', Status: 'FAILED' },
      ],
    });

    // Act
    const response = await routes.request('/domain-names/certificates');

    // Assert
    expect(await response.json()).toEqual({
      certificates: [
        { arn: CERTIFICATE_ARN, domainName: '*.example.com', status: 'FAILED' },
        { arn: NEW_CERTIFICATE_ARN, domainName: 'web.example.com', status: 'ISSUED' },
      ],
    });
  });
});

describe('API mappings', () => {
  it('should list HTTP API mappings with API names, the root first', async () => {
    // Arrange
    httpMock.on(GetApisCommand).resolves({
      Items: [{ ApiId: 'a1', Name: 'orders', ProtocolType: 'HTTP', RouteSelectionExpression: '' }],
    });
    httpMock.on(GetApiMappingsCommand).resolves({
      Items: [
        { ApiMappingId: 'm2', ApiId: 'a1', Stage: '$default', ApiMappingKey: 'v1/orders' },
        { ApiMappingId: 'm1', ApiId: 'gone', Stage: 'dev' },
      ],
    });

    // Act
    const list = await mappings.listMappings('http', 'web.example.com');

    // Assert
    expect(list).toEqual([
      { id: 'm1', apiId: 'gone', apiName: null, stage: 'dev', path: '' },
      { id: 'm2', apiId: 'a1', apiName: 'orders', stage: '$default', path: 'v1/orders' },
    ]);
  });

  it('should map a REST API at the root without a base path', async () => {
    // Arrange
    restMock.on(CreateBasePathMappingCommand).resolves({});
    restMock.on(GetBasePathMappingsCommand).resolves({
      items: [{ basePath: '(none)', restApiId: 'r1', stage: 'dev' }],
    });
    restMock.on(GetRestApisCommand).resolves({ items: [{ id: 'r1', name: 'shop' }] });

    // Act
    const response = await send('POST', '/domain-names/rest/api.example.com/mappings', {
      apiId: 'r1',
      stage: 'dev',
      path: '',
    });

    // Assert
    expect(response.status).toBe(201);
    expect(restMock.commandCalls(CreateBasePathMappingCommand)[0]?.args[0].input).toEqual({
      domainName: 'api.example.com',
      domainNameId: undefined,
      restApiId: 'r1',
      stage: 'dev',
      basePath: undefined,
    });
    expect(await response.json()).toEqual({
      mappings: [{ id: '(none)', apiId: 'r1', apiName: 'shop', stage: 'dev', path: '' }],
    });
  });

  it('should refuse a REST base path with several segments but take one for HTTP APIs', async () => {
    // Arrange
    httpMock.on(CreateApiMappingCommand).resolves({});
    httpMock.on(GetApiMappingsCommand).resolves({ Items: [] });
    httpMock.on(GetApisCommand).resolves({ Items: [] });
    const mapping = { apiId: 'a1', stage: 'dev', path: 'v1/orders' };

    // Act
    const restResponse = await send('POST', '/domain-names/rest/api.example.com/mappings', mapping);
    const httpResponse = await send('POST', '/domain-names/http/web.example.com/mappings', mapping);

    // Assert
    expect(restResponse.status).toBe(400);
    expect(httpResponse.status).toBe(201);
    expect(httpMock.commandCalls(CreateApiMappingCommand)[0]?.args[0].input).toMatchObject({
      ApiMappingKey: 'v1/orders',
    });
  });

  it('should patch the stage and base path of a REST mapping', async () => {
    // Arrange
    restMock.on(GetBasePathMappingsCommand).resolves({
      items: [{ basePath: 'shop', restApiId: 'r1', stage: 'dev' }],
    });
    restMock.on(GetRestApisCommand).resolves({ items: [] });
    restMock.on(UpdateBasePathMappingCommand).resolves({});

    // Act
    const response = await send('PUT', '/domain-names/rest/api.example.com/mappings/shop', {
      apiId: 'r1',
      stage: 'prod',
      path: '',
    });

    // Assert
    expect(response.status).toBe(200);
    expect(restMock.commandCalls(UpdateBasePathMappingCommand)[0]?.args[0].input).toEqual({
      domainName: 'api.example.com',
      domainNameId: undefined,
      basePath: 'shop',
      patchOperations: [
        { op: 'replace', path: '/stage', value: 'prod' },
        { op: 'replace', path: '/basePath', value: '' },
      ],
    });
  });

  it('should delete the root REST mapping by its (none) base path', async () => {
    // Arrange
    restMock.on(DeleteBasePathMappingCommand).resolves({});

    // Act
    const response = await routes.request('/domain-names/rest/api.example.com/mappings/(none)', {
      method: 'DELETE',
    });

    // Assert
    expect(response.status).toBe(204);
    expect(restMock.commandCalls(DeleteBasePathMappingCommand)[0]?.args[0].input).toMatchObject({
      basePath: '(none)',
    });
  });
});
