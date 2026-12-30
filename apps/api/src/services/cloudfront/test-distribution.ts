import { APIGatewayClient } from '@aws-sdk/client-api-gateway';
import { ApiGatewayV2Client } from '@aws-sdk/client-apigatewayv2';
import {
  CloudFrontClient,
  type CloudFrontClientResolvedConfig,
  type CustomOriginConfig,
  type DistributionConfig,
  GetDistributionCommand,
  GetDistributionConfigCommand,
  ListTagsForResourceCommand,
  type ServiceInputTypes,
  type ServiceOutputTypes,
  UpdateDistributionCommand,
} from '@aws-sdk/client-cloudfront';
import { CloudWatchLogsClient } from '@aws-sdk/client-cloudwatch-logs';
import { ElasticLoadBalancingClient } from '@aws-sdk/client-elastic-load-balancing';
import { ElasticLoadBalancingV2Client } from '@aws-sdk/client-elastic-load-balancing-v2';
import { LambdaClient } from '@aws-sdk/client-lambda';
import { S3Client } from '@aws-sdk/client-s3';
import { WAFV2Client } from '@aws-sdk/client-wafv2';
import type { AwsStub } from 'aws-sdk-client-mock';
import { toApiError } from '../../emulator/errors.js';
import type { TagMap } from '../shared/save-tags.js';
import { createCloudFrontRoutes } from './routes.js';

export const DISTRIBUTION_ID = 'E1TEST';
export const DISTRIBUTION_ARN = `arn:aws:cloudfront::000000000000:distribution/${DISTRIBUTION_ID}`;
const HTTP_PRECONDITION_FAILED = 412;
/**
 * For every client of a unit test. Without it, a call that a test forgot to mock goes to the real
 * account of whoever runs the tests, with the default profile of the machine.
 */
const UNREACHABLE = {
  region: 'us-east-1',
  endpoint: 'http://127.0.0.1:1',
  credentials: { accessKeyId: 'test', secretAccessKey: 'test' },
  maxAttempts: 1,
};

/** An error as the SDK throws it. */
export function cloudFrontError(name: string, httpStatusCode: number, message = name): Error {
  return Object.assign(new Error(message), { name, $metadata: { httpStatusCode } });
}

export function staleETagError(): Error {
  return cloudFrontError('PreconditionFailed', HTTP_PRECONDITION_FAILED);
}

const CUSTOM_CONFIG: CustomOriginConfig = {
  HTTPPort: 80,
  HTTPSPort: 443,
  OriginProtocolPolicy: 'https-only',
  OriginSslProtocols: { Quantity: 2, Items: ['TLSv1.1', 'TLSv1.2'] },
  OriginReadTimeout: 45,
  OriginKeepaliveTimeout: 9,
  IpAddressType: 'dualstack',
  OriginHttpVersion: 'http2',
  OriginMtlsConfig: { ClientCertificateArn: 'arn:aws:acm:us-east-1:000000000000:certificate/1' },
};

/** Has a value in each member that no page of Playground shows, to check that a save keeps it. */
export function fullConfig(): DistributionConfig {
  return {
    CallerReference: 'reference',
    Comment: 'Shop',
    Enabled: true,
    DefaultRootObject: 'index.html',
    HttpVersion: 'http2and3',
    PriceClass: 'PriceClass_200',
    IsIPV6Enabled: true,
    WebACLId: 'arn:aws:wafv2:us-east-1:000000000000:global/webacl/shop/1',
    ContinuousDeploymentPolicyId: 'policy',
    Staging: false,
    CacheTagConfig: { HeaderName: 'x-tags' },
    Aliases: { Quantity: 1, Items: ['www.example.com'] },
    Logging: { Enabled: true, IncludeCookies: true, Bucket: 'logs', Prefix: 'shop/' },
    Restrictions: {
      GeoRestriction: { RestrictionType: 'whitelist', Quantity: 1, Items: ['GR'] },
    },
    ViewerCertificate: {
      ACMCertificateArn: 'arn:aws:acm:us-east-1:000000000000:certificate/2',
      SSLSupportMethod: 'vip',
      MinimumProtocolVersion: 'TLSv1.2_2021',
    },
    Origins: {
      Quantity: 2,
      Items: [
        {
          Id: 'bucket',
          DomainName: 'shop.s3.us-east-1.amazonaws.com',
          OriginPath: '',
          CustomHeaders: { Quantity: 0 },
          S3OriginConfig: { OriginAccessIdentity: '', OriginReadTimeout: 40 },
          ConnectionAttempts: 2,
          ConnectionTimeout: 5,
          ResponseCompletionTimeout: 60,
          OriginShield: { Enabled: true, OriginShieldRegion: 'us-east-1' },
          OriginAccessControlId: 'E1ACCESS',
        },
        {
          Id: 'api',
          DomainName: 'api.example.com',
          OriginPath: '/v1',
          CustomHeaders: {
            Quantity: 1,
            Items: [{ HeaderName: 'x-secret', HeaderValue: 'a  b' }],
          },
          CustomOriginConfig: CUSTOM_CONFIG,
          ConnectionAttempts: 3,
          ConnectionTimeout: 10,
          OriginShield: { Enabled: false },
          OriginAccessControlId: '',
        },
      ],
    },
    OriginGroups: {
      Quantity: 1,
      Items: [
        {
          Id: 'both',
          FailoverCriteria: { StatusCodes: { Quantity: 2, Items: [500, 404] } },
          Members: { Quantity: 2, Items: [{ OriginId: 'bucket' }, { OriginId: 'api' }] },
          SelectionCriteria: 'media-quality-based',
        },
      ],
    },
    DefaultCacheBehavior: {
      TargetOriginId: 'both',
      ViewerProtocolPolicy: 'redirect-to-https',
      TrustedSigners: { Enabled: false, Quantity: 0 },
      TrustedKeyGroups: { Enabled: true, Quantity: 1, Items: ['keys'] },
      AllowedMethods: {
        Quantity: 2,
        Items: ['HEAD', 'GET'],
        CachedMethods: { Quantity: 2, Items: ['HEAD', 'GET'] },
      },
      SmoothStreaming: false,
      Compress: true,
      LambdaFunctionAssociations: { Quantity: 0 },
      FunctionAssociations: {
        Quantity: 1,
        Items: [{ EventType: 'viewer-request', FunctionARN: 'arn:aws:cloudfront::0:function/a' }],
      },
      FieldLevelEncryptionId: 'encryption',
      RealtimeLogConfigArn: 'arn:aws:cloudfront::000000000000:realtime-log-config/a',
      GrpcConfig: { Enabled: false },
      CachePolicyId: 'cache',
      OriginRequestPolicyId: 'request',
      ResponseHeadersPolicyId: 'headers',
    },
    CacheBehaviors: {
      Quantity: 2,
      Items: [
        {
          PathPattern: '/legacy/*',
          TargetOriginId: 'api',
          ViewerProtocolPolicy: 'https-only',
          TrustedKeyGroups: { Enabled: true, Quantity: 1, Items: ['keys'] },
          AllowedMethods: {
            Quantity: 3,
            Items: ['HEAD', 'GET', 'OPTIONS'],
            CachedMethods: { Quantity: 2, Items: ['HEAD', 'GET'] },
          },
          SmoothStreaming: true,
          Compress: false,
          FieldLevelEncryptionId: 'encryption',
          MinTTL: 1,
          DefaultTTL: 2,
          MaxTTL: 3,
          ForwardedValues: {
            QueryString: true,
            QueryStringCacheKeys: { Quantity: 1, Items: ['page'] },
            Cookies: { Forward: 'whitelist', WhitelistedNames: { Quantity: 1, Items: ['cart'] } },
            Headers: { Quantity: 1, Items: ['Accept'] },
          },
        },
        {
          PathPattern: '/images/*',
          TargetOriginId: 'bucket',
          ViewerProtocolPolicy: 'allow-all',
          CachePolicyId: 'cache',
          Compress: true,
        },
      ],
    },
    CustomErrorResponses: {
      Quantity: 2,
      Items: [
        {
          ErrorCode: 404,
          ResponsePagePath: '/not-found.html',
          ResponseCode: '200',
          ErrorCachingMinTTL: 7,
        },
        { ErrorCode: 500, ErrorCachingMinTTL: 5 },
      ],
    },
  };
}

type CloudFrontMock = AwsStub<
  ServiceInputTypes,
  ServiceOutputTypes,
  CloudFrontClientResolvedConfig
>;

export function without<Value extends object>(value: Value, ...members: (keyof Value)[]) {
  const kept = { ...value };
  for (const member of members) delete kept[member];
  return kept;
}

/** Answers with this configuration, and gives each read an ETag of its own. */
export function mockDistribution(
  cloudFront: CloudFrontMock,
  config: DistributionConfig,
  tags: TagMap = {},
): void {
  let reads = 0;
  cloudFront.on(GetDistributionConfigCommand).callsFake(() => {
    reads += 1;
    return { DistributionConfig: config, ETag: `tag-${reads}` };
  });
  cloudFront.on(GetDistributionCommand).resolves({
    Distribution: {
      Id: DISTRIBUTION_ID,
      ARN: DISTRIBUTION_ARN,
      DomainName: '127.0.0.1:9900',
      Status: 'Deployed',
      InProgressInvalidationBatches: 0,
      LastModifiedTime: new Date('2026-01-02T03:04:05Z'),
      DistributionConfig: config,
    },
  });
  cloudFront.on(ListTagsForResourceCommand).resolves({
    Tags: { Items: Object.entries(tags).map(([Key, Value]) => ({ Key, Value })) },
  });
  cloudFront.on(UpdateDistributionCommand).resolves({});
}

/** The configurations that were saved, in order. */
export function savedConfigs(cloudFront: CloudFrontMock) {
  return cloudFront
    .commandCalls(UpdateDistributionCommand)
    .map((call) => call.args[0].input.DistributionConfig);
}

/** The CloudFront routes on SDK clients that the tests mock, with the error answers of the app. */
export function createTestRoutes() {
  const s3 = new S3Client(UNREACHABLE);
  const logs = new CloudWatchLogsClient(UNREACHABLE);
  const { routes } = createCloudFrontRoutes({
    cloudFront: () => new CloudFrontClient(UNREACHABLE),
    s3: () => s3,
    waf: () => new WAFV2Client(UNREACHABLE),
    logs: () => logs,
    loadBalancing: () => new ElasticLoadBalancingV2Client(UNREACHABLE),
    classicLoadBalancing: () => new ElasticLoadBalancingClient(UNREACHABLE),
    restApis: () => new APIGatewayClient(UNREACHABLE),
    httpApis: () => new ApiGatewayV2Client(UNREACHABLE),
    lambda: () => new LambdaClient(UNREACHABLE),
  });
  routes.onError((error, context) => {
    const { status, code, message } = toApiError(error);
    return context.json({ error: { code, message } }, status);
  });

  return async function send(method: string, path: string, body?: unknown) {
    const response = await routes.request(path, {
      method,
      ...(body !== undefined && {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
    });
    const text = await response.text();
    return { status: response.status, body: text ? JSON.parse(text) : undefined };
  };
}
