import { APIGatewayClient, GetRestApisCommand } from '@aws-sdk/client-api-gateway';
import { ApiGatewayV2Client, GetApisCommand } from '@aws-sdk/client-apigatewayv2';
import {
  CloudFrontClient,
  CreateInvalidationCommand,
  CreateOriginAccessControlCommand,
  DeleteOriginAccessControlCommand,
  GetOriginAccessControlCommand,
  ListCachePoliciesCommand,
  ListDistributionsCommand,
  ListInvalidationsCommand,
  ListOriginAccessControlsCommand,
  ListOriginRequestPoliciesCommand,
  ListResponseHeadersPoliciesCommand,
  UpdateOriginAccessControlCommand,
} from '@aws-sdk/client-cloudfront';
import {
  DescribeLoadBalancersCommand as DescribeClassicLoadBalancersCommand,
  ElasticLoadBalancingClient,
} from '@aws-sdk/client-elastic-load-balancing';
import {
  DescribeLoadBalancersCommand,
  ElasticLoadBalancingV2Client,
} from '@aws-sdk/client-elastic-load-balancing-v2';
import {
  LambdaClient,
  ListFunctionsCommand,
  ListFunctionUrlConfigsCommand,
} from '@aws-sdk/client-lambda';
import { GetBucketWebsiteCommand, ListBucketsCommand, S3Client } from '@aws-sdk/client-s3';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { cloudFrontError, createTestRoutes, staleETagError } from './test-distribution.js';

const cloudFront = mockClient(CloudFrontClient);
const s3 = mockClient(S3Client);
const loadBalancing = mockClient(ElasticLoadBalancingV2Client);
const classicLoadBalancing = mockClient(ElasticLoadBalancingClient);
const restApis = mockClient(APIGatewayClient);
const httpApis = mockClient(ApiGatewayV2Client);
const lambda = mockClient(LambdaClient);
const send = createTestRoutes();

beforeEach(() => {
  for (const client of [
    cloudFront,
    s3,
    loadBalancing,
    classicLoadBalancing,
    restApis,
    httpApis,
    lambda,
  ]) {
    client.reset();
  }
});

describe('invalidations', () => {
  it('should list every page in the order of CloudFront', async () => {
    // Arrange
    const page = { Marker: '', MaxItems: 1, Quantity: 1 };
    const CreateTime = new Date('2026-01-02T03:04:05Z');
    cloudFront
      .on(ListInvalidationsCommand, { DistributionId: 'E1', Marker: undefined })
      .resolves({
        InvalidationList: {
          ...page,
          IsTruncated: true,
          NextMarker: 'I2',
          Items: [{ Id: 'I2', Status: 'InProgress', CreateTime }],
        },
      })
      .on(ListInvalidationsCommand, { DistributionId: 'E1', Marker: 'I2' })
      .resolves({
        InvalidationList: {
          ...page,
          IsTruncated: false,
          Items: [{ Id: 'I1', Status: 'Completed', CreateTime }],
        },
      });

    // Act
    const { body } = await send('GET', '/distributions/E1/invalidations');

    // Assert
    expect(body.invalidations.map((item: { id: string }) => item.id)).toEqual(['I2', 'I1']);
  });

  it('should create one with a reference of its own for each request', async () => {
    // Arrange
    cloudFront.on(CreateInvalidationCommand).resolves({
      Invalidation: {
        Id: 'I1',
        Status: 'InProgress',
        CreateTime: new Date('2026-01-02T03:04:05Z'),
        InvalidationBatch: { CallerReference: 'a', Paths: { Quantity: 1, Items: ['/*'] } },
      },
    });

    // Act
    const { status, body } = await send('POST', '/distributions/E1/invalidations', {
      paths: ['/*'],
    });
    await send('POST', '/distributions/E1/invalidations', { paths: ['/*'] });

    // Assert
    expect(status).toBe(201);
    expect(body.invalidation).toEqual({
      id: 'I1',
      status: 'InProgress',
      createdAt: '2026-01-02T03:04:05.000Z',
      paths: ['/*'],
    });
    const references = cloudFront
      .commandCalls(CreateInvalidationCommand)
      .map((call) => call.args[0].input.InvalidationBatch?.CallerReference);
    expect(new Set(references).size).toBe(2);
  });
});

describe('origin access controls', () => {
  const settings = {
    name: 'bucket',
    description: '',
    originType: 's3',
    signingBehavior: 'always',
    signingProtocol: 'sigv4',
  };
  const stored = {
    Name: 'bucket',
    OriginAccessControlOriginType: 's3',
    SigningBehavior: 'always',
    SigningProtocol: 'sigv4',
  } as const;

  it('should list them and say which origins use one', async () => {
    // Arrange
    cloudFront
      .on(ListOriginAccessControlsCommand)
      .resolves({
        OriginAccessControlList: {
          Marker: '',
          MaxItems: 100,
          IsTruncated: false,
          Quantity: 1,
          Items: [{ Id: 'A1', Description: '', ...stored }],
        },
      })
      .on(GetOriginAccessControlCommand)
      .resolves({ OriginAccessControl: { Id: 'A1', OriginAccessControlConfig: stored }, ETag: 't' })
      .on(ListDistributionsCommand)
      .resolves({
        DistributionList: {
          Marker: '',
          MaxItems: 100,
          IsTruncated: false,
          Quantity: 1,
          Items: [
            {
              Id: 'E1',
              Origins: {
                Quantity: 2,
                Items: [
                  { Id: 'one', DomainName: 'a', OriginAccessControlId: 'A1' },
                  { Id: 'two', DomainName: 'b', OriginAccessControlId: '' },
                ],
              },
            } as never,
          ],
        },
      });

    // Act
    const list = await send('GET', '/origin-access-controls');
    const detail = await send('GET', '/origin-access-controls/A1');

    // Assert
    expect(list.body.originAccessControls).toEqual([{ id: 'A1', ...settings }]);
    expect(detail.body.originAccessControl).toEqual({
      id: 'A1',
      ...settings,
      usedBy: [{ distributionId: 'E1', originId: 'one' }],
    });
  });

  it('should save on top of a newer state when somebody saved in between', async () => {
    // Arrange
    cloudFront
      .on(GetOriginAccessControlCommand)
      .resolvesOnce({
        OriginAccessControl: { Id: 'A1', OriginAccessControlConfig: stored },
        ETag: 'first',
      })
      .resolves({
        OriginAccessControl: {
          Id: 'A1',
          OriginAccessControlConfig: { ...stored, SigningBehavior: 'never' },
        },
        ETag: 'second',
      })
      .on(UpdateOriginAccessControlCommand)
      .rejectsOnce(staleETagError())
      .resolves({});

    // Act
    const { status } = await send('PUT', '/origin-access-controls/A1', {
      ...settings,
      description: 'Mine',
      loaded: settings,
    });

    // Assert
    expect(status).toBe(204);
    expect(
      cloudFront.commandCalls(UpdateOriginAccessControlCommand)[1]?.args[0].input,
    ).toMatchObject({
      IfMatch: 'second',
      OriginAccessControlConfig: { Description: 'Mine', SigningBehavior: 'never' },
    });
  });

  it('should delete again when it was changed in the moment between', async () => {
    // Arrange
    cloudFront
      .on(GetOriginAccessControlCommand)
      .resolvesOnce({ ETag: 'old' })
      .resolves({ ETag: 'new' })
      .on(DeleteOriginAccessControlCommand)
      .rejectsOnce(staleETagError())
      .resolves({});

    // Act
    const { status } = await send('DELETE', '/origin-access-controls/A1');

    // Assert
    expect(status).toBe(204);
    expect(
      cloudFront.commandCalls(DeleteOriginAccessControlCommand).map((call) => call.args[0].input),
    ).toEqual([
      { Id: 'A1', IfMatch: 'old' },
      { Id: 'A1', IfMatch: 'new' },
    ]);
  });

  it('should answer 409 for a taken name', async () => {
    // Arrange
    cloudFront
      .on(CreateOriginAccessControlCommand)
      .rejects(cloudFrontError('OriginAccessControlAlreadyExists', 409, 'Taken.'));

    // Act
    const { status, body } = await send('POST', '/origin-access-controls', settings);

    // Assert
    expect(status).toBe(409);
    expect(body.error.message).toBe('Taken.');
  });
});

describe('policy options', () => {
  it('should read every page and tell managed policies from custom ones', async () => {
    // Arrange
    const policy = (Id: string, Name: string, Comment = '') =>
      ({ Id, CachePolicyConfig: { Name, Comment, MinTTL: 0 } }) as never;
    cloudFront
      .on(ListCachePoliciesCommand, { Marker: undefined })
      .resolves({
        CachePolicyList: {
          MaxItems: 1,
          Quantity: 1,
          NextMarker: 'next',
          Items: [
            { Type: 'managed', CachePolicy: policy('1', 'Managed-CachingOptimized', 'Best') },
          ],
        },
      })
      .on(ListCachePoliciesCommand, { Marker: 'next' })
      .resolves({
        CachePolicyList: {
          MaxItems: 1,
          Quantity: 1,
          Items: [{ Type: 'custom', CachePolicy: policy('2', 'own') }],
        },
      })
      .on(ListOriginRequestPoliciesCommand)
      .resolves({})
      .on(ListResponseHeadersPoliciesCommand)
      .resolves({});

    // Act
    const { body } = await send('GET', '/policy-options');

    // Assert
    expect(body).toEqual({
      cachePolicies: [
        { id: '1', name: 'Managed-CachingOptimized', description: 'Best', isManaged: true },
        { id: '2', name: 'own', description: null, isManaged: false },
      ],
      originRequestPolicies: [],
      responseHeadersPolicies: [],
    });
  });
});

describe('origin options', () => {
  it('should add the website of a bucket that has one', async () => {
    // Arrange
    s3.on(ListBucketsCommand)
      .resolves({ Buckets: [{ Name: 'site' }, { Name: 'files' }] })
      .on(GetBucketWebsiteCommand, { Bucket: 'site' })
      .resolves({})
      .on(GetBucketWebsiteCommand, { Bucket: 'files' })
      .rejects(cloudFrontError('NoSuchWebsiteConfiguration', 404));

    // Act
    const { body } = await send('GET', '/origin-options/s3');

    // Assert
    expect(body.originOptions).toEqual([
      {
        name: 'site',
        domainName: 'site.s3.us-east-1.amazonaws.com',
        websiteDomainName: 'site.s3-website-us-east-1.amazonaws.com',
      },
      { name: 'files', domainName: 'files.s3.us-east-1.amazonaws.com', websiteDomainName: null },
    ]);
  });

  it('should list load balancers of every kind that has an address', async () => {
    // Arrange
    loadBalancing.on(DescribeLoadBalancersCommand).resolves({
      LoadBalancers: [
        { LoadBalancerName: 'web', DNSName: '127.0.0.1:9901', Type: 'application' },
        { LoadBalancerName: 'inspect', DNSName: 'gateway.test', Type: 'gateway' },
      ],
    });
    classicLoadBalancing.on(DescribeClassicLoadBalancersCommand).resolves({
      LoadBalancerDescriptions: [{ LoadBalancerName: 'old', DNSName: 'old.elb.localhost:9902' }],
    });

    // Act
    const { body } = await send('GET', '/origin-options/load-balancer');

    // Assert
    expect(body.originOptions.map((option: { name: string }) => option.name)).toEqual([
      'web',
      'old',
    ]);
  });

  it('should list HTTP and REST APIs by the name that CloudFront reaches', async () => {
    // Arrange
    httpApis.on(GetApisCommand).resolves({
      Items: [
        { ApiId: 'h1', Name: 'orders', ProtocolType: 'HTTP' } as never,
        { ApiId: 'w1', Name: 'chat', ProtocolType: 'WEBSOCKET' } as never,
      ],
    });
    restApis.on(GetRestApisCommand).resolves({ items: [{ id: 'r1', name: 'legacy' }] });

    // Act
    const { body } = await send('GET', '/origin-options/api-gateway');

    // Assert
    expect(body.originOptions).toMatchObject([
      { name: 'orders', domainName: 'h1.execute-api.us-east-1.amazonaws.com' },
      { name: 'legacy', domainName: 'r1.execute-api.us-east-1.amazonaws.com' },
    ]);
  });

  it('should turn the address of a function URL into the name that AWS gives it', async () => {
    // Arrange
    lambda
      .on(ListFunctionsCommand)
      .resolves({ Functions: [{ FunctionName: 'render' }, { FunctionName: 'job' }] })
      .on(ListFunctionUrlConfigsCommand, { FunctionName: 'render' })
      .resolves({
        FunctionUrlConfigs: [
          { FunctionUrl: 'https://127.0.0.1:9901/_aws/lambda-url/abc123/' } as never,
        ],
      })
      .on(ListFunctionUrlConfigsCommand, { FunctionName: 'job' })
      .resolves({ FunctionUrlConfigs: [] });

    // Act
    const { body } = await send('GET', '/origin-options/lambda-function-url');

    // Assert
    expect(body.originOptions).toEqual([
      {
        name: 'render',
        domainName: 'abc123.lambda-url.us-east-1.on.aws',
        websiteDomainName: null,
      },
    ]);
  });
});
