import {
  type CachePolicyConfig,
  CloudFrontClient,
  CreateCachePolicyCommand,
  CreateOriginRequestPolicyCommand,
  CreateResponseHeadersPolicyCommand,
  DeleteCachePolicyCommand,
  DeleteResponseHeadersPolicyCommand,
  GetCachePolicyCommand,
  GetOriginRequestPolicyCommand,
  GetResponseHeadersPolicyCommand,
  ListCachePoliciesCommand,
  ListDistributionsCommand,
  ListOriginRequestPoliciesCommand,
  ListResponseHeadersPoliciesCommand,
  type OriginRequestPolicyConfig,
  type ResponseHeadersPolicyConfig,
  UpdateCachePolicyCommand,
  UpdateOriginRequestPolicyCommand,
  UpdateResponseHeadersPolicyCommand,
} from '@aws-sdk/client-cloudfront';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { cloudFrontError, createTestRoutes, fullConfig } from '../test-distribution.js';
import type { CachePolicySettings } from './cache-policy.js';
import type { ResponseHeadersPolicySettings } from './response-headers-policy.js';

const cloudFront = mockClient(CloudFrontClient);
const send = createTestRoutes();
const CHANGED_AT = new Date('2027-01-05T10:00:00Z');

const cacheConfig: CachePolicyConfig = {
  Name: 'shop-cache',
  Comment: 'For the shop',
  MinTTL: 1,
  DefaultTTL: 60,
  MaxTTL: 600,
  ParametersInCacheKeyAndForwardedToOrigin: {
    EnableAcceptEncodingGzip: true,
    EnableAcceptEncodingBrotli: false,
    HeadersConfig: { HeaderBehavior: 'whitelist', Headers: { Quantity: 1, Items: ['X-Shop'] } },
    QueryStringsConfig: { QueryStringBehavior: 'all', QueryStrings: { Quantity: 1, Items: ['a'] } },
    CookiesConfig: { CookieBehavior: 'none' },
  },
};
const cacheSettings: CachePolicySettings = {
  name: 'shop-cache',
  description: 'For the shop',
  minTtl: 1,
  defaultTtl: 60,
  maxTtl: 600,
  headers: { behavior: 'whitelist', names: ['X-Shop'] },
  queryStrings: { behavior: 'all', names: ['a'] },
  cookies: { behavior: 'none', names: [] },
  supportsGzip: true,
  supportsBrotli: false,
};

const originRequestConfig: OriginRequestPolicyConfig = {
  Name: 'shop-requests',
  Comment: '',
  HeadersConfig: { HeaderBehavior: 'allExcept', Headers: { Quantity: 1, Items: ['Host'] } },
  QueryStringsConfig: { QueryStringBehavior: 'all' },
  CookiesConfig: { CookieBehavior: 'whitelist', Cookies: { Quantity: 1, Items: ['cart'] } },
};

/** As CloudFront answers it, with an empty member for each security header that is missing. */
const headersConfig: ResponseHeadersPolicyConfig = {
  Name: 'shop-headers',
  Comment: '',
  CorsConfig: {
    AccessControlAllowOrigins: { Quantity: 1, Items: ['*'] },
    AccessControlAllowHeaders: { Quantity: 0, Items: [] },
    AccessControlAllowMethods: { Quantity: 1, Items: ['GET'] },
    AccessControlAllowCredentials: false,
    OriginOverride: true,
  },
  SecurityHeadersConfig: {
    FrameOptions: { Override: true, FrameOption: 'DENY' },
    XSSProtection: {},
    ReferrerPolicy: {},
    ContentSecurityPolicy: {},
    ContentTypeOptions: {},
    StrictTransportSecurity: {},
  } as unknown as ResponseHeadersPolicyConfig['SecurityHeadersConfig'],
  CustomHeadersConfig: {
    Quantity: 1,
    Items: [{ Header: 'X-Shop', Value: ' blue ', Override: false }],
  },
  ServerTimingHeadersConfig: { Enabled: false, SamplingRate: 12.5 },
};
const headersSettings: ResponseHeadersPolicySettings = {
  name: 'shop-headers',
  description: '',
  cors: {
    allowedOrigins: ['*'],
    allowedHeaders: [],
    allowedMethods: ['GET'],
    exposedHeaders: [],
    maxAge: null,
    allowsCredentials: false,
    overridesOrigin: true,
  },
  strictTransportSecurity: null,
  contentTypeOptions: null,
  frameOptions: { option: 'DENY', overridesOrigin: true },
  xssProtection: null,
  referrerPolicy: null,
  contentSecurityPolicy: null,
  customHeaders: [{ name: 'X-Shop', value: ' blue ', overridesOrigin: false }],
  removedHeaders: [],
  serverTiming: { isEnabled: false, samplingRate: 12.5 },
};

function mockDistributions(): void {
  const { DefaultCacheBehavior, CacheBehaviors } = fullConfig();
  cloudFront.on(ListDistributionsCommand).resolves({
    DistributionList: {
      Marker: '',
      MaxItems: 100,
      IsTruncated: false,
      Quantity: 1,
      Items: [{ Id: 'E1TEST', Comment: 'Shop', DefaultCacheBehavior, CacheBehaviors }],
    } as never,
  });
}

/** The inputs that a command was sent with, in order. */
function inputsOf(command: Parameters<typeof cloudFront.commandCalls>[0]) {
  return cloudFront.commandCalls(command).map((call) => call.args[0].input);
}

function savedCachePolicy(): CachePolicyConfig | undefined {
  return cloudFront.commandCalls(UpdateCachePolicyCommand)[0]?.args[0].input.CachePolicyConfig;
}

function savedHeadersPolicy(): ResponseHeadersPolicyConfig | undefined {
  return cloudFront.commandCalls(UpdateResponseHeadersPolicyCommand)[0]?.args[0].input
    .ResponseHeadersPolicyConfig;
}

beforeEach(() => {
  cloudFront.reset();
  mockDistributions();
  cloudFront.on(ListCachePoliciesCommand).resolves({
    CachePolicyList: {
      MaxItems: 100,
      Quantity: 1,
      Items: [
        {
          Type: 'managed',
          CachePolicy: {
            Id: 'managed',
            LastModifiedTime: new Date(0),
            CachePolicyConfig: { Name: 'Managed-CachingDisabled', MinTTL: 0 },
          },
        },
      ],
      NextMarker: 'next',
    },
  });
  cloudFront.on(ListCachePoliciesCommand, { Marker: 'next' }).resolves({
    CachePolicyList: {
      MaxItems: 100,
      Quantity: 1,
      Items: [
        {
          Type: 'custom',
          CachePolicy: {
            Id: 'cache',
            LastModifiedTime: CHANGED_AT,
            CachePolicyConfig: cacheConfig,
          },
        },
      ],
    },
  });
  cloudFront.on(GetCachePolicyCommand).resolves({
    CachePolicy: { Id: 'cache', LastModifiedTime: CHANGED_AT, CachePolicyConfig: cacheConfig },
    ETag: 'tag',
  });
  cloudFront.on(GetResponseHeadersPolicyCommand).resolves({
    ResponseHeadersPolicy: {
      Id: 'headers',
      LastModifiedTime: CHANGED_AT,
      ResponseHeadersPolicyConfig: headersConfig,
    },
    ETag: 'tag',
  });
  cloudFront
    .on(ListResponseHeadersPoliciesCommand)
    .resolves({ ResponseHeadersPolicyList: { MaxItems: 100, Quantity: 0 } });
  cloudFront
    .on(ListOriginRequestPoliciesCommand)
    .resolves({ OriginRequestPolicyList: { MaxItems: 100, Quantity: 0 } });
});

describe('list of policies', () => {
  it('should read every page and count the distributions that use a policy', async () => {
    const { body } = await send('GET', '/cache-policies');

    expect(body.cachePolicies).toEqual([
      {
        id: 'managed',
        name: 'Managed-CachingDisabled',
        description: null,
        isManaged: true,
        lastModifiedAt: null,
        distributionCount: 0,
      },
      {
        id: 'cache',
        name: 'shop-cache',
        description: 'For the shop',
        isManaged: false,
        lastModifiedAt: CHANGED_AT.toISOString(),
        distributionCount: 1,
      },
    ]);
  });

  it('should answer the choices of a behavior for all three kinds', async () => {
    const { body } = await send('GET', '/policy-options');

    expect(body.cachePolicies.map(({ id }: { id: string }) => id)).toEqual(['managed', 'cache']);
    expect(body).toMatchObject({ originRequestPolicies: [], responseHeadersPolicies: [] });
  });
});

describe('one policy', () => {
  it('should answer its settings and the behaviors that use it', async () => {
    const { body } = await send('GET', '/cache-policies/cache');

    expect(body.cachePolicy).toEqual({
      id: 'cache',
      isManaged: false,
      lastModifiedAt: CHANGED_AT.toISOString(),
      settings: cacheSettings,
      usedBy: [
        { distributionId: 'E1TEST', description: 'Shop', pathPatterns: ['/images/*', null] },
      ],
    });
  });

  it('should answer 404 for one that does not exist', async () => {
    cloudFront.on(GetCachePolicyCommand).rejects(cloudFrontError('NoSuchCachePolicy', 404));

    expect((await send('GET', '/cache-policies/gone')).status).toBe(404);
    expect(inputsOf(ListDistributionsCommand)).toEqual([]);
  });

  it('should answer a missing security header as none', async () => {
    const { body } = await send('GET', '/response-headers-policies/headers');

    expect(body.responseHeadersPolicy.settings).toEqual(headersSettings);
  });
});

describe('create a policy', () => {
  it('should send a cache policy with the names of what it includes', async () => {
    cloudFront.on(CreateCachePolicyCommand).resolves({
      CachePolicy: { Id: 'new', LastModifiedTime: CHANGED_AT, CachePolicyConfig: cacheConfig },
    });

    const response = await send('POST', '/cache-policies', {
      ...cacheSettings,
      queryStrings: { behavior: 'all', names: [] },
      cookies: { behavior: 'allExcept', names: ['session'] },
    });

    expect(response).toEqual({ status: 201, body: { cachePolicy: { id: 'new' } } });
    expect(inputsOf(CreateCachePolicyCommand)[0]).toMatchObject({
      CachePolicyConfig: {
        ...cacheConfig,
        ParametersInCacheKeyAndForwardedToOrigin: {
          EnableAcceptEncodingGzip: true,
          EnableAcceptEncodingBrotli: false,
          HeadersConfig: {
            HeaderBehavior: 'whitelist',
            Headers: { Quantity: 1, Items: ['X-Shop'] },
          },
          QueryStringsConfig: { QueryStringBehavior: 'all' },
          CookiesConfig: {
            CookieBehavior: 'allExcept',
            Cookies: { Quantity: 1, Items: ['session'] },
          },
        },
      },
    });
  });

  it('should send an origin request policy', async () => {
    cloudFront.on(CreateOriginRequestPolicyCommand).resolves({
      OriginRequestPolicy: {
        Id: 'new',
        LastModifiedTime: CHANGED_AT,
        OriginRequestPolicyConfig: originRequestConfig,
      },
    });

    const response = await send('POST', '/origin-request-policies', {
      name: 'shop-requests',
      description: '',
      headers: { behavior: 'allExcept', names: ['Host'] },
      queryStrings: { behavior: 'all', names: [] },
      cookies: { behavior: 'whitelist', names: ['cart'] },
    });

    expect(response.body).toEqual({ originRequestPolicy: { id: 'new' } });
    expect(inputsOf(CreateOriginRequestPolicyCommand)[0]).toMatchObject({
      OriginRequestPolicyConfig: originRequestConfig,
    });
  });

  it('should send only the parts of a response headers policy that are on', async () => {
    cloudFront.on(CreateResponseHeadersPolicyCommand).resolves({
      ResponseHeadersPolicy: {
        Id: 'new',
        LastModifiedTime: CHANGED_AT,
        ResponseHeadersPolicyConfig: headersConfig,
      },
    });

    await send('POST', '/response-headers-policies', {
      ...headersSettings,
      cors: null,
      frameOptions: null,
      xssProtection: {
        isEnabled: true,
        blocks: false,
        reportUri: 'https://example.com/report',
        overridesOrigin: true,
      },
      customHeaders: [],
      removedHeaders: ['X-Powered-By'],
      serverTiming: { isEnabled: false, samplingRate: null },
    });

    expect(
      cloudFront.commandCalls(CreateResponseHeadersPolicyCommand)[0]?.args[0].input
        .ResponseHeadersPolicyConfig,
    ).toEqual({
      Name: 'shop-headers',
      Comment: '',
      SecurityHeadersConfig: {
        XSSProtection: {
          Override: true,
          Protection: true,
          ModeBlock: false,
          ReportUri: 'https://example.com/report',
        },
      },
      RemoveHeadersConfig: { Quantity: 1, Items: [{ Header: 'X-Powered-By' }] },
    });
  });

  it('should answer 409 for a name that is taken', async () => {
    cloudFront
      .on(CreateCachePolicyCommand)
      .rejects(cloudFrontError('CachePolicyAlreadyExists', 409, 'The name exists.'));

    const response = await send('POST', '/cache-policies', cacheSettings);

    expect(response.status).toBe(409);
    expect(response.body.error.message).toBe('The name exists.');
  });
});

describe('edit a policy', () => {
  it('should keep everything that the user did not change as it is stored', async () => {
    cloudFront.on(UpdateCachePolicyCommand).resolves({});

    const response = await send('PUT', '/cache-policies/cache', {
      ...cacheSettings,
      description: ' New  text ',
      loaded: cacheSettings,
    });

    expect(response.status).toBe(204);
    expect(savedCachePolicy()).toEqual({ ...cacheConfig, Comment: ' New  text ' });
    expect(inputsOf(UpdateCachePolicyCommand)[0]).toMatchObject({ IfMatch: 'tag' });
  });

  it('should keep a change of another setting that was made elsewhere', async () => {
    cloudFront.on(UpdateCachePolicyCommand).resolves({});
    const opened = { ...cacheSettings, supportsBrotli: true, description: 'Old' };

    await send('PUT', '/cache-policies/cache', { ...opened, name: 'renamed', loaded: opened });

    expect(savedCachePolicy()).toEqual({ ...cacheConfig, Name: 'renamed' });
  });

  it('should refuse a TTL when another one was changed elsewhere', async () => {
    const opened = { ...cacheSettings, maxTtl: 1000 };

    const response = await send('PUT', '/cache-policies/cache', {
      ...opened,
      defaultTtl: 900,
      loaded: opened,
    });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('ChangedSinceOpened');
    expect(inputsOf(UpdateCachePolicyCommand)).toEqual([]);
  });

  it('should save again when somebody else saved in the moment between', async () => {
    cloudFront
      .on(UpdateCachePolicyCommand)
      .rejectsOnce(cloudFrontError('InvalidIfMatchVersion', 400))
      .resolves({});

    const response = await send('PUT', '/cache-policies/cache', {
      ...cacheSettings,
      supportsBrotli: true,
      loaded: cacheSettings,
    });

    expect(response.status).toBe(204);
    expect(inputsOf(UpdateCachePolicyCommand)).toHaveLength(2);
  });

  it('should not send the empty security headers back that CloudFront answers', async () => {
    cloudFront.on(UpdateResponseHeadersPolicyCommand).resolves({});

    await send('PUT', '/response-headers-policies/headers', {
      ...headersSettings,
      description: 'New',
      loaded: headersSettings,
    });

    expect(savedHeadersPolicy()).toEqual({
      ...headersConfig,
      Comment: 'New',
      SecurityHeadersConfig: { FrameOptions: { Override: true, FrameOption: 'DENY' } },
    });
  });

  it('should add one security header and take another away', async () => {
    cloudFront.on(UpdateResponseHeadersPolicyCommand).resolves({});

    await send('PUT', '/response-headers-policies/headers', {
      ...headersSettings,
      frameOptions: null,
      strictTransportSecurity: {
        maxAge: 600,
        includesSubdomains: true,
        isPreloaded: false,
        overridesOrigin: true,
      },
      loaded: headersSettings,
    });

    expect(savedHeadersPolicy()?.SecurityHeadersConfig).toEqual({
      StrictTransportSecurity: {
        Override: true,
        AccessControlMaxAgeSec: 600,
        IncludeSubdomains: true,
        Preload: false,
      },
    });
  });

  describe('header values that CloudFront takes and then fails with', () => {
    const PATH = '/response-headers-policies/headers';
    const contentPolicy = { policy: "default-src 'self';\nimg-src *;", overridesOrigin: true };
    const team = { name: 'X-Team', value: 'Gr\u00fcn', overridesOrigin: true };

    it.each([
      ['a line break in the content security policy', { contentSecurityPolicy: contentPolicy }],
      ['a letter with an accent in a custom header', { customHeaders: [team] }],
      [
        'a letter with an accent in the report URI',
        {
          xssProtection: {
            isEnabled: true,
            blocks: false,
            reportUri: 'https://www.example.com/\u00fc',
            overridesOrigin: true,
          },
        },
      ],
      [
        'a letter with an accent in an origin',
        { cors: { ...headersSettings.cors, allowedOrigins: ['https://gr\u00fcn.example.com'] } },
      ],
    ])('should refuse %s', async (_case, change) => {
      const edited = { ...headersSettings, ...change };

      const response = await send('PUT', PATH, { ...edited, loaded: headersSettings });
      const created = await send('POST', '/response-headers-policies', edited);

      expect(response.status).toBe(400);
      expect(response.body.error.message).toMatch(/can have only ASCII characters/);
      expect(created.status).toBe(400);
      expect(inputsOf(UpdateResponseHeadersPolicyCommand)).toEqual([]);
      expect(inputsOf(CreateResponseHeadersPolicyCommand)).toEqual([]);
    });

    it('should keep a stored one, and save another change of the same list', async () => {
      // Arrange
      const stored = {
        ...headersConfig,
        CustomHeadersConfig: {
          Quantity: 1,
          Items: [{ Header: 'X-Team', Value: team.value, Override: true }],
        },
        SecurityHeadersConfig: {
          ContentSecurityPolicy: { Override: true, ContentSecurityPolicy: contentPolicy.policy },
        },
      };
      cloudFront.on(GetResponseHeadersPolicyCommand).resolves({
        ResponseHeadersPolicy: {
          Id: 'headers',
          LastModifiedTime: CHANGED_AT,
          ResponseHeadersPolicyConfig: stored,
        },
        ETag: 'tag',
      });
      cloudFront.on(UpdateResponseHeadersPolicyCommand).resolves({});
      const loaded = {
        ...headersSettings,
        frameOptions: null,
        contentSecurityPolicy: contentPolicy,
        customHeaders: [team],
      };

      // Act
      const response = await send('PUT', PATH, {
        ...loaded,
        contentSecurityPolicy: { ...contentPolicy, overridesOrigin: false },
        customHeaders: [team, { name: 'X-Shop', value: 'a\tb', overridesOrigin: true }],
        loaded,
      });

      // Assert
      expect(response.status).toBe(204);
      expect(savedHeadersPolicy()).toEqual({
        ...stored,
        CustomHeadersConfig: {
          Quantity: 2,
          Items: [
            { Header: 'X-Team', Value: team.value, Override: true },
            { Header: 'X-Shop', Value: 'a\tb', Override: true },
          ],
        },
        SecurityHeadersConfig: {
          ContentSecurityPolicy: { Override: false, ContentSecurityPolicy: contentPolicy.policy },
        },
      });
    });
  });

  it('should write nothing when nothing changed', async () => {
    const response = await send('PUT', '/response-headers-policies/headers', {
      ...headersSettings,
      loaded: headersSettings,
    });

    expect(response.status).toBe(204);
    expect(inputsOf(UpdateResponseHeadersPolicyCommand)).toEqual([]);
  });

  it('should change the headers of an origin request policy only', async () => {
    cloudFront.on(GetOriginRequestPolicyCommand).resolves({
      OriginRequestPolicy: {
        Id: 'request',
        LastModifiedTime: CHANGED_AT,
        OriginRequestPolicyConfig: originRequestConfig,
      },
      ETag: 'tag',
    });
    cloudFront.on(UpdateOriginRequestPolicyCommand).resolves({});
    const { body } = await send('GET', '/origin-request-policies/request');
    const { settings } = body.originRequestPolicy;

    await send('PUT', '/origin-request-policies/request', {
      ...settings,
      headers: { behavior: 'allViewer', names: [] },
      loaded: settings,
    });

    expect(inputsOf(UpdateOriginRequestPolicyCommand)[0]).toMatchObject({
      OriginRequestPolicyConfig: {
        ...originRequestConfig,
        HeadersConfig: { HeaderBehavior: 'allViewer' },
      },
    });
  });
});

describe('delete a policy', () => {
  it('should delete with the ETag of a fresh read', async () => {
    cloudFront.on(DeleteResponseHeadersPolicyCommand).resolves({});

    expect((await send('DELETE', '/response-headers-policies/headers')).status).toBe(204);
    expect(inputsOf(DeleteResponseHeadersPolicyCommand)[0]).toMatchObject({
      Id: 'headers',
      IfMatch: 'tag',
    });
  });

  it('should answer 409 for one that a behavior uses', async () => {
    cloudFront.on(DeleteCachePolicyCommand).rejects(cloudFrontError('CachePolicyInUse', 409));

    expect((await send('DELETE', '/cache-policies/cache')).status).toBe(409);
  });
});
