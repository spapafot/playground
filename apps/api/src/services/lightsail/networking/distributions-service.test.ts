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
