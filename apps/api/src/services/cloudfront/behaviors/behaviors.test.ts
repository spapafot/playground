import { CloudFrontClient } from '@aws-sdk/client-cloudfront';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  createTestRoutes,
  DISTRIBUTION_ID,
  fullConfig,
  mockDistribution,
  savedConfigs,
  without,
} from '../test-distribution.js';
import { applyBehavior, toBehavior } from './behavior-settings.js';

const cloudFront = mockClient(CloudFrontClient);
const send = createTestRoutes();
const PATH = `/distributions/${DISTRIBUTION_ID}/behaviors`;
const config = fullConfig();
const main = config.DefaultCacheBehavior!;
const legacy = config.CacheBehaviors!.Items![0]!;
const images = config.CacheBehaviors!.Items![1]!;

beforeEach(() => {
  cloudFront.reset();
  mockDistribution(cloudFront, config);
});

describe('settings of a behavior', () => {
  it('should leave a behavior alone that did not change', () => {
    for (const behavior of [main, legacy, images]) {
      expect(applyBehavior(behavior, toBehavior(behavior))).toEqual(behavior);
    }
  });

  it('should change only the edited settings of the default behavior', async () => {
    // Arrange
    const loaded = toBehavior(main);

    // Act
    const { status } = await send('PUT', PATH, {
      ...loaded,
      isCompressed: false,
      responseHeadersPolicyId: null,
      loaded,
    });

    // Assert
    expect(status).toBe(204);
    const kept = without(main, 'ResponseHeadersPolicyId');
    expect(savedConfigs(cloudFront)).toEqual([
      { ...config, DefaultCacheBehavior: { ...kept, Compress: false } },
    ]);
  });

  it('should change the function of one event and keep the others in their order', () => {
    // Arrange
    const version = 'arn:aws:lambda:us-east-1:000000000000:function:edge:1';
    const own = 'arn:aws:cloudfront::000000000000:function/';
    const stored = {
      ...main,
      FunctionAssociations: {
        Quantity: 3,
        Items: [
          { EventType: 'viewer-response' as const, FunctionARN: `${own}a` },
          { EventType: 'viewer-request' as const, FunctionARN: `${own}b` },
          { EventType: 'viewer-request' as const, FunctionARN: `${own}twice` },
        ],
      },
      LambdaFunctionAssociations: {
        Quantity: 1,
        Items: [{ EventType: 'origin-request' as const, LambdaFunctionARN: version }],
      },
    };
    const settings = toBehavior(stored);
    expect(settings).toMatchObject({
      viewerRequestFunction: { kind: 'cloudfront-function', arn: `${own}b` },
      originRequestFunction: { kind: 'lambda', arn: version, includesBody: false },
      originResponseFunction: null,
    });

    // Act
    const changed = applyBehavior(stored, {
      ...settings,
      viewerRequestFunction: null,
      viewerResponseFunction: {
        kind: 'cloudfront-function',
        arn: `${own}c`,
        includesBody: false,
      },
      originResponseFunction: { kind: 'lambda', arn: version, includesBody: true },
    });

    // Assert
    expect(changed).toEqual({
      ...stored,
      FunctionAssociations: {
        Quantity: 1,
        Items: [{ EventType: 'viewer-response', FunctionARN: `${own}c` }],
      },
      LambdaFunctionAssociations: {
        Quantity: 2,
        Items: [
          { EventType: 'origin-request', LambdaFunctionARN: version },
          { EventType: 'origin-response', LambdaFunctionARN: version, IncludeBody: true },
        ],
      },
    });
  });

  it('should trust other key groups, or nobody any more', () => {
    // Arrange
    const settings = toBehavior(main);
    const none = { Enabled: false, Quantity: 0 };
    expect(settings).toMatchObject({ trustedKeyGroupIds: ['keys'], trustedSigners: [] });

    // Act and assert
    expect(applyBehavior(main, { ...settings, trustedKeyGroupIds: ['keys', 'more'] })).toEqual({
      ...main,
      TrustedKeyGroups: { Enabled: true, Quantity: 2, Items: ['keys', 'more'] },
    });
    expect(applyBehavior(main, { ...settings, trustedKeyGroupIds: [] })).toEqual({
      ...main,
      TrustedKeyGroups: none,
    });
    const signed = {
      ...main,
      TrustedKeyGroups: none,
      TrustedSigners: { Enabled: true, Quantity: 1, Items: ['self'] },
    };
    expect(toBehavior(signed)).toMatchObject({ trustedKeyGroupIds: [], trustedSigners: ['self'] });
    expect(applyBehavior(signed, { ...toBehavior(signed), trustedSigners: [] })).toEqual({
      ...signed,
      TrustedSigners: none,
    });
  });

  it('should replace the legacy cache settings with a policy, and keep the rest', async () => {
    // Arrange
    const loaded = toBehavior(legacy);

    // Act
    await send('PUT', PATH, { ...loaded, legacyCache: null, cachePolicyId: 'cache', loaded });

    // Assert
    const kept = without(legacy, 'ForwardedValues', 'MinTTL', 'DefaultTTL', 'MaxTTL');
    expect(savedConfigs(cloudFront)[0]?.CacheBehaviors?.Items).toEqual([
      { ...kept, CachePolicyId: 'cache' },
      images,
    ]);
  });

  it('should replace the policies with legacy cache settings', async () => {
    // Arrange
    const loaded = toBehavior(images);

    // Act
    await send('PUT', PATH, {
      ...loaded,
      cachePolicyId: null,
      legacyCache: {
        headers: ['*'],
        queryStrings: 'all',
        queryStringNames: [],
        cookies: 'none',
        cookieNames: [],
        minTtl: 0,
        defaultTtl: 60,
        maxTtl: 120,
      },
      loaded,
    });

    // Assert
    const kept = without(images, 'CachePolicyId');
    expect(savedConfigs(cloudFront)[0]?.CacheBehaviors?.Items?.[1]).toEqual({
      ...kept,
      ForwardedValues: {
        QueryString: true,
        QueryStringCacheKeys: { Quantity: 0 },
        Cookies: { Forward: 'none' },
        Headers: { Quantity: 1, Items: ['*'] },
      },
      MinTTL: 0,
      DefaultTTL: 60,
      MaxTTL: 120,
    });
  });

  it('should keep the origin request policy of a behavior with legacy cache settings', () => {
    // Arrange
    const stored = { ...legacy, OriginRequestPolicyId: 'request' };
    const settings = toBehavior(stored);

    // Act
    const saved = applyBehavior(stored, {
      ...settings,
      legacyCache: { ...settings.legacyCache!, maxTtl: 30 },
    });

    // Assert
    expect(saved).toEqual({ ...stored, MaxTTL: 30 });
  });

  it('should refuse a cache policy when the cache settings were changed elsewhere', async () => {
    // Arrange
    const loaded = { ...toBehavior(images), originRequestPolicyId: 'old' };

    // Act
    const { status, body } = await send('PUT', PATH, {
      ...loaded,
      cachePolicyId: 'other',
      loaded,
    });

    // Assert
    expect(status).toBe(409);
    expect(body.error.message).toContain('The behavior /images/* changed');
  });

  it('should refuse a new path pattern that another behavior has', async () => {
    // Arrange
    const loaded = toBehavior(images);

    // Act
    const { status } = await send('PUT', PATH, { ...loaded, pathPattern: '/legacy/*', loaded });

    // Assert
    expect(status).toBe(409);
    expect(savedConfigs(cloudFront)).toEqual([]);
  });
});

describe('list of behaviors', () => {
  it('should add a behavior after the others', async () => {
    // Arrange
    const added = { ...toBehavior(images), pathPattern: '/new' };

    // Act
    const { status, body } = await send('POST', PATH, added);
    const again = await send('POST', PATH, { ...added, pathPattern: '/images/*' });

    // Assert: an update names also the members without a value, or CloudFront refuses it
    expect(status).toBe(201);
    expect(body).toEqual({ behavior: { pathPattern: '/new' } });
    expect(again.status).toBe(409);
    expect(savedConfigs(cloudFront)[0]?.CacheBehaviors?.Items).toEqual([
      legacy,
      images,
      expect.objectContaining({ ...images, PathPattern: '/new', FieldLevelEncryptionId: '' }),
    ]);
  });

  it('should delete only the behavior with the path pattern', async () => {
    // Act
    const { status } = await send(
      'DELETE',
      `${PATH}?pathPattern=${encodeURIComponent('/legacy/*')}`,
    );

    // Assert
    expect(status).toBe(204);
    expect(savedConfigs(cloudFront)).toEqual([
      { ...config, CacheBehaviors: { Quantity: 1, Items: [images] } },
    ]);
  });

  it('should save a new order, unless the behaviors changed elsewhere', async () => {
    // Arrange
    const orderPath = `/distributions/${DISTRIBUTION_ID}/behavior-order`;
    const pathPatterns = ['/images/*', '/legacy/*'];

    // Act
    const saved = await send('PUT', orderPath, {
      pathPatterns,
      loaded: ['/legacy/*', '/images/*'],
    });
    const refused = await send('PUT', orderPath, { pathPatterns, loaded: ['/legacy/*'] });

    // Assert
    expect(saved.status).toBe(204);
    expect(savedConfigs(cloudFront)).toEqual([
      { ...config, CacheBehaviors: { Quantity: 2, Items: [images, legacy] } },
    ]);
    expect(refused.status).toBe(409);
  });
});
