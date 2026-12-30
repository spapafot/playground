import { errorBody, mockApi, type MockApiRequest } from '../../test/test-utils';
import type {
  Behavior,
  Distribution,
  DistributionDetail,
  FunctionSummary,
  KeyGroup,
  Origin,
  OriginAccessControl,
  PolicyOption,
  PolicyOptions,
} from './cloudfront-types';

export const DISTRIBUTION_ID = 'E0000000000001';
export const ACCESS_CONTROL_ID = 'E0000000000009';
export const DISTRIBUTION_PATH = `/cloudfront/distributions/${DISTRIBUTION_ID}`;
export const DISTRIBUTION_API = `/api${DISTRIBUTION_PATH}`;
export const CACHING_OPTIMIZED = '658327ea-f89d-4fab-a63d-7e88639e58f6';
export const CACHING_DISABLED = '4135ea2d-6df8-44a3-9df3-4b5a84be39ad';
export const ALL_VIEWER_EXCEPT_HOST = 'b689b0a8-53d0-40ab-baf2-68738e2966ac';
export const BUCKET_DOMAIN = 'shop-site.s3.us-east-1.amazonaws.com';
export const WEBSITE_DOMAIN = 'shop-site.s3-website-us-east-1.amazonaws.com';
export const LOAD_BALANCER_DOMAIN = '127.0.0.1:9301';

export const sampleRow: Distribution = {
  id: DISTRIBUTION_ID,
  arn: `arn:aws:cloudfront::000000000000:distribution/${DISTRIBUTION_ID}`,
  name: 'shop',
  domainName: '127.0.0.1:9300',
  description: 'Site of the shop',
  status: 'Deployed',
  isEnabled: true,
  aliases: ['www.example.com'],
  originDomainNames: [BUCKET_DOMAIN],
  lastModifiedAt: '2027-01-05T10:00:00.000Z',
};

export const bucketOrigin: Origin = {
  id: 'site',
  kind: 's3',
  domainName: BUCKET_DOMAIN,
  path: '',
  originAccessControlId: ACCESS_CONTROL_ID,
  originAccessIdentity: null,
  customHeaders: [],
  shieldRegion: null,
  connectionAttempts: 3,
  connectionTimeout: 10,
  responseTimeout: 30,
  responseCompletionTimeout: null,
  protocolPolicy: null,
  httpPort: null,
  httpsPort: null,
  sslProtocols: [],
  keepAliveTimeout: null,
  ipAddressType: null,
  httpVersion: null,
};

/** Has values that another client can store and that the form would refuse or write differently. */
export const customOrigin: Origin = {
  ...bucketOrigin,
  id: 'shop/api',
  kind: 'custom',
  domainName: LOAD_BALANCER_DOMAIN,
  path: '/v1',
  originAccessControlId: null,
  customHeaders: [{ name: 'X-Shop', value: ' two  blanks ' }],
  connectionTimeout: 20,
  protocolPolicy: 'match-viewer',
  httpPort: 80,
  httpsPort: 443,
  sslProtocols: ['TLSv1', 'TLSv1.2'],
  keepAliveTimeout: 5,
  ipAddressType: 'ipv4',
  httpVersion: 'http1.1',
};

export const defaultBehavior: Behavior = {
  pathPattern: null,
  targetOriginId: 'site',
  isCompressed: true,
  viewerProtocolPolicy: 'redirect-to-https',
  allowedMethods: ['GET', 'HEAD'],
  cachedMethods: ['GET', 'HEAD'],
  cachePolicyId: CACHING_OPTIMIZED,
  originRequestPolicyId: null,
  responseHeadersPolicyId: null,
  legacyCache: null,
  isSmoothStreaming: false,
  trustedKeyGroupIds: [],
  trustedSigners: [],
  viewerRequestFunction: null,
  viewerResponseFunction: null,
  originRequestFunction: null,
  originResponseFunction: null,
};

export const legacyBehavior: Behavior = {
  ...defaultBehavior,
  pathPattern: '/old/*',
  targetOriginId: 'shop/api',
  cachePolicyId: null,
  legacyCache: {
    headers: ['Accept-Language'],
    queryStrings: 'some',
    queryStringNames: ['page'],
    cookies: 'whitelist',
    cookieNames: ['theme'],
    minTtl: 0,
    defaultTtl: 60,
    maxTtl: 600,
  },
};

export const sampleDistribution: DistributionDetail = {
  id: DISTRIBUTION_ID,
  arn: sampleRow.arn,
  name: 'shop',
  domainName: sampleRow.domainName,
  status: 'Deployed',
  isEnabled: true,
  lastModifiedAt: sampleRow.lastModifiedAt,
  settings: {
    description: 'Site of the shop',
    aliases: [],
    certificateArn: null,
    minimumProtocolVersion: null,
    httpVersion: 'http2',
    defaultRootObject: 'index.html',
    priceClass: 'PriceClass_100',
    isIpv6Enabled: true,
  },
  origins: [bucketOrigin, customOrigin],
  originGroups: [{ id: 'both', originIds: ['shop/api', 'site'], statusCodes: [500, 502] }],
  behaviors: [legacyBehavior, { ...defaultBehavior, pathPattern: '/images/*' }, defaultBehavior],
  errorResponses: [
    { errorCode: 404, minTtl: 10, pagePath: '/not-found.html', responseCode: '404' },
    { errorCode: 503, minTtl: 5, pagePath: null, responseCode: null },
  ],
  webAclArn: null,
  geoRestriction: { type: 'none', countries: [] },
  legacyLogging: { isEnabled: false, bucket: '', prefix: '', includesCookies: false },
  tags: { Name: 'shop', team: 'web' },
};

export const sampleControl: OriginAccessControl = {
  id: ACCESS_CONTROL_ID,
  name: 'shop-control',
  description: 'For the site',
  originType: 's3',
  signingBehavior: 'always',
  signingProtocol: 'sigv4',
};

function policy(id: string, name: string, isManaged = true): PolicyOption {
  return { id, name, description: null, isManaged };
}

export const POLICY_OPTIONS: PolicyOptions = {
  cachePolicies: [
    policy(CACHING_OPTIMIZED, 'Managed-CachingOptimized'),
    policy(CACHING_DISABLED, 'Managed-CachingDisabled'),
    policy('own-cache', 'shop-cache', false),
  ],
  originRequestPolicies: [policy(ALL_VIEWER_EXCEPT_HOST, 'Managed-AllViewerExceptHostHeader')],
  responseHeadersPolicies: [policy('cors', 'Managed-SimpleCORS')],
};

export const FUNCTION_ARN = 'arn:aws:cloudfront::000000000000:function/rewrite';

export const sampleFunctionRow: FunctionSummary = {
  name: 'rewrite',
  arn: FUNCTION_ARN,
  description: 'Adds index.html',
  runtime: 'cloudfront-js-2.0',
  status: 'DEPLOYED',
  lastModifiedAt: '2027-01-05T10:00:00.000Z',
};

export const KEY_GROUP_ID = 'group-of-the-shop';

export const sampleKeyGroups: KeyGroup[] = [
  {
    id: KEY_GROUP_ID,
    name: 'shop',
    description: 'Viewers who paid',
    publicKeyIds: ['KRSA', 'KEC'],
    lastModifiedAt: '2027-01-05T10:00:00.000Z',
  },
  {
    id: 'group-of-the-press',
    name: 'press',
    description: '',
    publicKeyIds: ['KEC'],
    lastModifiedAt: '2027-01-05T10:00:00.000Z',
  },
];

/** The API as every page of a distribution needs it. */
export function mockCloudFront(
  routes: Parameters<typeof mockApi>[0] = {},
  distribution: DistributionDetail = sampleDistribution,
) {
  return mockApi({
    '/api/cloudfront/distributions': { body: { distributions: [sampleRow] } },
    [DISTRIBUTION_API]: { body: { distribution } },
    [`${DISTRIBUTION_API}/log-deliveries`]: { body: { logDeliveries: [] } },
    [`${DISTRIBUTION_API}/origins/site/bucket-access`]: {
      body: {
        bucketAccess: {
          bucketName: 'shop-site',
          policy: '{}',
          access: 'granted',
          canGrant: false,
        },
      },
    },
    '/api/cloudfront/functions': {
      body: {
        functions: [
          sampleFunctionRow,
          {
            ...sampleFunctionRow,
            name: 'draft',
            arn: FUNCTION_ARN.replace('rewrite', 'draft'),
            status: 'UNPUBLISHED',
          },
        ],
      },
    },
    '/api/cloudfront/policy-options': { body: POLICY_OPTIONS },
    '/api/cloudfront/key-groups': { body: { keyGroups: sampleKeyGroups } },
    '/api/cloudfront/origin-access-controls': { body: { originAccessControls: [sampleControl] } },
    '/api/cloudfront/origin-options/s3': {
      body: {
        originOptions: [
          { name: 'shop-site', domainName: BUCKET_DOMAIN, websiteDomainName: WEBSITE_DOMAIN },
        ],
      },
    },
    '/api/cloudfront/origin-options/load-balancer': {
      body: {
        originOptions: [
          { name: 'shop-lb', domainName: LOAD_BALANCER_DOMAIN, websiteDomainName: null },
        ],
      },
    },
    '/api/cloudfront/origin-options/api-gateway': { body: { originOptions: [] } },
    '/api/cloudfront/origin-options/lambda-function-url': { body: { originOptions: [] } },
    '/api/apigateway/domain-names/certificates': { body: { certificates: [] } },
    ...routes,
  });
}

/**
 * A distribution that was changed elsewhere while its form was open: the first save is refused,
 * and every read from then on answers `changed`.
 */
export function mockChangedElsewhere(
  savePath: string,
  changed: DistributionDetail,
  opened: DistributionDetail = sampleDistribution,
  routes: Parameters<typeof mockApi>[0] = {},
) {
  let hasChanged = false;
  return mockCloudFront({
    ...routes,
    [DISTRIBUTION_API]: () => ({
      body: { distribution: hasChanged ? changed : opened },
    }),
    [`PUT ${DISTRIBUTION_API}${savePath}`]: ({ body }: MockApiRequest) => {
      if (hasChanged && body !== undefined) return { status: 204 };
      hasChanged = true;
      return { status: 409, body: errorBody('ChangedSinceOpened', 'It was changed elsewhere.') };
    },
  });
}
