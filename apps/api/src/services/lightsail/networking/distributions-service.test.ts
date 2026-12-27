import {
  CreateDistributionCommand,
  GetDistributionLatestCacheResetCommand,
  GetDistributionsCommand,
  type LightsailDistribution,
  LightsailClient,
  UpdateDistributionCommand,
} from '@aws-sdk/client-lightsail';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestLightsailContext } from '../lightsail-test-context.js';
import {
  createDistribution,
  getDistribution,
  getLatestCacheReset,
  toDistributionSummary,
  toSdkCacheSettings,
  updateDistribution,
} from './distributions-service.js';

const lightsailMock = mockClient(LightsailClient);
const context = createTestLightsailContext();

// Shaped like the emulator's answer (probe of 2026-11-21)
const deployedDistribution: LightsailDistribution = {
  name: 'lc-ls-net-cdn',
  arn: 'arn:aws:lightsail:us-east-1:000000000000:Distribution/ab477b6c',
  createdAt: new Date('2026-11-21T14:19:18.890Z'),
  location: { availabilityZone: 'all', regionName: 'us-east-1' },
  resourceType: 'Distribution',
  alternativeDomainNames: ['cdn.example.com'],
  status: 'Deployed',
  isEnabled: true,
  domainName: 'dab477b6c8a6df.cdn.lightsail.local',
  bundleId: 'small_1_0',
  certificateName: 'lc-ls-net-cdn-cert',
  origin: {
    name: 'lc-ls-net-web',
    resourceType: 'Instance',
    regionName: 'us-east-1',
    protocolPolicy: 'http-only',
    responseTimeout: 30,
  },
  defaultCacheBehavior: { behavior: 'cache' },
  cacheBehaviorSettings: {
    defaultTTL: 86400,
    minimumTTL: 0,
    maximumTTL: 31536000,
    allowedHTTPMethods: 'GET,HEAD',
    cachedHTTPMethods: 'GET,HEAD',
    forwardedCookies: { option: 'allow-list', cookiesAllowList: ['session'] },
    forwardedHeaders: { option: 'none' },
    forwardedQueryStrings: { option: false },
  },
  cacheBehaviors: [{ path: '/api/*', behavior: 'dont-cache' }],
  ableToUpdateBundle: true,
  ipAddressType: 'dualstack',
  subdomain: { name: 'mysite', state: 'Attached' },
  customErrorResponses: [{ errorCode: 404 }],
  waf: {
    isWafEnabled: true,
    wafRules: [
      {
        name: 'AWSManagedRulesBotControlRuleSet',
        botControlConfig: { inspectionLevel: 'COMMON' },
      },
    ],
  },
  tags: [{ key: 'team', value: 'net' }],
};

beforeEach(() => {
  lightsailMock.reset();
});

describe('distributions service', () => {
  describe('toDistributionSummary', () => {
    it('should map the origin, caching and certificate of a deployed distribution', () => {
      // Act
      const summary = toDistributionSummary(deployedDistribution, 'us-east-1');

      // Assert
      expect(summary).toEqual({
        name: 'lc-ls-net-cdn',
        arn: 'arn:aws:lightsail:us-east-1:000000000000:Distribution/ab477b6c',
        createdAt: '2026-11-21T14:19:18.890Z',
        location: { regionName: 'us-east-1', availabilityZone: 'all' },
        status: 'Deployed',
        isEnabled: true,
        domainName: 'dab477b6c8a6df.cdn.lightsail.local',
        bundleId: 'small_1_0',
        ableToUpdateBundle: true,
        origin: {
          name: 'lc-ls-net-web',
          resourceType: 'Instance',
          regionName: 'us-east-1',
          protocolPolicy: 'http-only',
          responseTimeout: 30,
          ipAddressType: null,
          isPrivateAccessEnabled: false,
        },
        originPublicDns: null,
        defaultCacheBehavior: { behavior: 'cache' },
        cacheBehaviorSettings: {
          defaultTTL: 86400,
          minimumTTL: 0,
          maximumTTL: 31536000,
          allowedHTTPMethods: 'GET,HEAD',
          cachedHTTPMethods: 'GET,HEAD',
          forwardedCookies: { option: 'allow-list', cookiesAllowList: ['session'] },
          forwardedHeaders: { option: 'none', headersAllowList: [] },
          forwardedQueryStrings: { option: false, queryStringsAllowList: [] },
        },
        cacheBehaviors: [{ path: '/api/*', behavior: 'dont-cache' }],
        certificateName: 'lc-ls-net-cdn-cert',
        alternativeDomainNames: ['cdn.example.com'],
        ipAddressType: 'dualstack',
        webAddress: { name: 'mysite', state: 'Attached', errorDetails: null },
        waf: {
          isEnabled: true,
          ruleGroups: [
            {
              name: 'AWSManagedRulesBotControlRuleSet',
              atpConfig: null,
              acfpConfig: null,
              botControlConfig: { inspectionLevel: 'COMMON' },
            },
          ],
        },
        errorResponses: [
          { errorCode: 404, minimumTtl: 10, responsePagePath: null, responseCode: null },
        ],
        tags: [{ key: 'team', value: 'net' }],
      });
    });

    it('should answer null settings and no protocol policy for a load balancer origin without them', () => {
      // Act
      const summary = toDistributionSummary(
        {
          name: 'lc-ls-net-cdn',
          status: 'InProgress',
          origin: { name: 'lc-ls-net-lb', resourceType: 'LoadBalancer', regionName: 'us-east-1' },
          originPublicDNS: 'lc-ls-net-lb-1.us-east-1.lb.lightsail.local',
          defaultCacheBehavior: { behavior: 'dont-cache' },
        },
        'us-east-1',
      );

      // Assert
      expect(summary).toMatchObject({
        status: 'InProgress',
        isEnabled: false,
        origin: { name: 'lc-ls-net-lb', resourceType: 'LoadBalancer', protocolPolicy: null },
        originPublicDns: 'lc-ls-net-lb-1.us-east-1.lb.lightsail.local',
        cacheBehaviorSettings: null,
        cacheBehaviors: [],
        certificateName: null,
        webAddress: null,
        waf: { isEnabled: false, ruleGroups: [] },
      });
    });
  });

  describe('toSdkCacheSettings', () => {
    it('should send allow lists only with the allow-list option', () => {
      // Act
      const settings = toSdkCacheSettings({
        defaultTTL: 60,
        forwardedCookies: { option: 'all', cookiesAllowList: ['ignored'] },
        forwardedHeaders: { option: 'allow-list', headersAllowList: ['Host'] },
        forwardedQueryStrings: { option: false, queryStringsAllowList: ['ignored'] },
      });

      // Assert
      expect(settings).toEqual({
        defaultTTL: 60,
        minimumTTL: undefined,
        maximumTTL: undefined,
        allowedHTTPMethods: undefined,
        cachedHTTPMethods: undefined,
        forwardedCookies: { option: 'all', cookiesAllowList: undefined },
        forwardedHeaders: { option: 'allow-list', headersAllowList: ['Host'] },
        forwardedQueryStrings: { option: false, queryStringsAllowList: undefined },
      });
    });
  });

  describe('getDistribution', () => {
    it('should answer NotFoundException when the list holds no such distribution', async () => {
      // Arrange
      lightsailMock.on(GetDistributionsCommand).resolves({ distributions: [] });

      // Act
      const result = getDistribution(context, 'lc-ls-net-missing');

      // Assert
      await expect(result).rejects.toMatchObject({ name: 'NotFoundException' });
    });
  });

  describe('createDistribution', () => {
    it('should fill in the Region and leave out empty per-path behaviors', async () => {
      // Arrange
      lightsailMock.on(CreateDistributionCommand).resolves({ distribution: deployedDistribution });

      // Act
      const created = await createDistribution(context, {
        distributionName: 'lc-ls-net-cdn',
        origin: { name: 'lc-ls-net-web', protocolPolicy: 'http-only' },
        defaultCacheBehavior: { behavior: 'cache' },
        cacheBehaviors: [],
        bundleId: 'small_1_0',
        tags: [],
      });

      // Assert
      expect(created.name).toBe('lc-ls-net-cdn');
      expect(lightsailMock.commandCalls(CreateDistributionCommand)[0]?.args[0].input).toEqual({
        distributionName: 'lc-ls-net-cdn',
        origin: { name: 'lc-ls-net-web', regionName: 'us-east-1', protocolPolicy: 'http-only' },
        defaultCacheBehavior: { behavior: 'cache' },
        cacheBehaviorSettings: undefined,
        cacheBehaviors: undefined,
        bundleId: 'small_1_0',
        ipAddressType: undefined,
        tags: undefined,
      });
    });
  });

  describe('updateDistribution', () => {
    it('should send an empty per-path list so the overrides are removed', async () => {
      // Arrange
      lightsailMock.on(UpdateDistributionCommand).resolves({});

      // Act
      await updateDistribution(context, 'lc-ls-net-cdn', { cacheBehaviors: [], isEnabled: false });

      // Assert
      expect(lightsailMock.commandCalls(UpdateDistributionCommand)[0]?.args[0].input).toMatchObject(
        {
          distributionName: 'lc-ls-net-cdn',
          cacheBehaviors: [],
          isEnabled: false,
        },
      );
    });

    describe('with the values that the form was opened with', () => {
      const summary = toDistributionSummary(deployedDistribution, 'us-east-1');
      const loaded = {
        origin: { ...summary.origin },
        cacheBehaviorSettings: { ...summary.cacheBehaviorSettings },
        cacheBehaviors: summary.cacheBehaviors.map((behavior) => ({ ...behavior })),
        defaultCacheBehavior: { behavior: 'cache' as const },
      };

      function mockStored(stored: Partial<LightsailDistribution> = {}): void {
        lightsailMock
          .on(GetDistributionsCommand)
          .resolves({ distributions: [{ ...deployedDistribution, ...stored }] });
        lightsailMock.on(UpdateDistributionCommand).resolves({});
      }

      const sentUpdate = () =>
        lightsailMock.commandCalls(UpdateDistributionCommand)[0]?.args[0].input;

      it('should add the settings that the user left alone, also those changed elsewhere', async () => {
        // Arrange
        mockStored({
          cacheBehaviorSettings: {
            ...deployedDistribution.cacheBehaviorSettings,
            allowedHTTPMethods: 'GET,HEAD,OPTIONS',
          },
        });

        // Act
        await updateDistribution(context, 'lc-ls-net-cdn', {
          cacheBehaviorSettings: { defaultTTL: 60 },
          loaded,
        });

        // Assert
        expect(sentUpdate()?.cacheBehaviorSettings).toEqual({
          ...deployedDistribution.cacheBehaviorSettings,
          allowedHTTPMethods: 'GET,HEAD,OPTIONS',
          defaultTTL: 60,
        });
        expect(sentUpdate()?.cacheBehaviors).toBeUndefined();
      });

      it('should keep the response timeout and address type of an origin that stays', async () => {
        // Arrange
        const origin = {
          ...deployedDistribution.origin,
          responseTimeout: 55,
          ipAddressType: 'ipv4',
        } as const;
        mockStored({ origin });

        // Act
        await updateDistribution(context, 'lc-ls-net-cdn', {
          origin: { name: 'lc-ls-net-web', protocolPolicy: 'https-only' },
          // The timeout changed elsewhere; the form does not show it
          loaded: { origin: { ...loaded.origin, responseTimeout: 30, ipAddressType: 'ipv4' } },
        });

        // Assert
        expect(sentUpdate()?.origin).toEqual({
          name: 'lc-ls-net-web',
          regionName: 'us-east-1',
          protocolPolicy: 'https-only',
          responseTimeout: 55,
          ipAddressType: 'ipv4',
        });
      });

      it('should not give a new origin the response timeout of the old one', async () => {
        // Arrange
        mockStored();

        // Act
        await updateDistribution(context, 'lc-ls-net-cdn', {
          origin: { name: 'lc-ls-net-lb', protocolPolicy: 'http-only' },
          loaded,
        });

        // Assert
        expect(sentUpdate()?.origin?.responseTimeout).toBeUndefined();
      });

      it('should turn off private origin access with an origin that is not a bucket', async () => {
        // Arrange
        const origin = {
          name: 'lc-ls-net-assets',
          resourceType: 'Bucket',
          isPrivateOriginAccessEnabled: true,
        } as const;
        mockStored({ origin });

        // Act
        await updateDistribution(context, 'lc-ls-net-cdn', {
          origin: { name: 'lc-ls-net-web', protocolPolicy: 'http-only' },
          isPrivateAccessEnabled: false,
        });

        // Assert
        expect(sentUpdate()).toMatchObject({
          origin: { name: 'lc-ls-net-web' },
          enablePrivateOriginAccess: false,
        });
      });

      it.each([
        [
          'private origin access',
          { origin: { ...deployedDistribution.origin, isPrivateOriginAccessEnabled: true } },
          { origin: { name: 'lc-ls-net-lb' } },
        ],
        [
          'the origin',
          { origin: { ...deployedDistribution.origin, name: 'lc-ls-net-other' } },
          { origin: { name: 'lc-ls-net-lb' } },
        ],
        [
          'the overrides',
          { cacheBehaviors: [] },
          { cacheBehaviors: [{ path: 'images/*', behavior: 'cache' as const }] },
        ],
        [
          'the same setting',
          {
            cacheBehaviorSettings: {
              ...deployedDistribution.cacheBehaviorSettings,
              forwardedHeaders: { option: 'all' as const },
            },
          },
          {
            cacheBehaviorSettings: {
              forwardedHeaders: { option: 'none' as const, headersAllowList: [] },
            },
          },
        ],
        [
          'the default behavior that an override differs from',
          { defaultCacheBehavior: { behavior: 'dont-cache' as const } },
          { cacheBehaviors: [{ path: 'images/*', behavior: 'dont-cache' as const }] },
        ],
        [
          'the overrides of the default behavior',
          { cacheBehaviors: [] },
          { defaultCacheBehavior: { behavior: 'dont-cache' as const } },
        ],
        [
          'the allowed methods of the cached ones',
          {
            cacheBehaviorSettings: {
              ...deployedDistribution.cacheBehaviorSettings,
              allowedHTTPMethods: 'GET,HEAD,OPTIONS,PUT,PATCH,POST,DELETE',
            },
          },
          { cacheBehaviorSettings: { cachedHTTPMethods: 'GET,HEAD,OPTIONS' as const } },
        ],
        [
          'a TTL next to the changed one',
          {
            cacheBehaviorSettings: {
              ...deployedDistribution.cacheBehaviorSettings,
              maximumTTL: 100,
            },
          },
          { cacheBehaviorSettings: { defaultTTL: 500 } },
        ],
      ])('should refuse the save when %s changed elsewhere', async (_part, stored, update) => {
        // Arrange
        mockStored(stored);

        // Act
        const save = updateDistribution(context, 'lc-ls-net-cdn', { ...update, loaded });

        // Assert
        await expect(save).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
        expect(lightsailMock.commandCalls(UpdateDistributionCommand)).toHaveLength(0);
      });
    });
  });

  describe('getLatestCacheReset', () => {
    it('should answer null before the first reset', async () => {
      // Arrange
      lightsailMock.on(GetDistributionLatestCacheResetCommand).resolves({});

      // Act
      const reset = await getLatestCacheReset(context, 'lc-ls-net-cdn');

      // Assert
      expect(reset).toBeNull();
    });

    it('should answer the status and time of the latest reset', async () => {
      // Arrange
      lightsailMock.on(GetDistributionLatestCacheResetCommand).resolves({
        status: 'Completed',
        createTime: new Date('2026-11-21T14:19:20.137Z'),
      });

      // Act
      const reset = await getLatestCacheReset(context, 'lc-ls-net-cdn');

      // Assert
      expect(reset).toEqual({ status: 'Completed', createdAt: '2026-11-21T14:19:20.137Z' });
    });
  });
});
