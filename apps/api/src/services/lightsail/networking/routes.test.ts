import {
  AttachCertificateToDistributionCommand,
  AttachLoadBalancerTlsCertificateCommand,
  CreateDistributionCommand,
  CreateLoadBalancerCommand,
  CreateLoadBalancerTlsCertificateCommand,
  DeleteDistributionCommand,
  DeleteLoadBalancerCommand,
  DeleteLoadBalancerTlsCertificateCommand,
  DetachInstancesFromLoadBalancerCommand,
  GetDistributionLatestCacheResetCommand,
  GetDistributionsCommand,
  GetLoadBalancerCommand,
  GetLoadBalancersCommand,
  GetLoadBalancerTlsPoliciesCommand,
  LightsailClient,
  ResetDistributionCacheCommand,
  SetIpAddressTypeCommand,
  UpdateDistributionBundleCommand,
  UpdateDistributionCommand,
  UpdateLoadBalancerAttributeCommand,
} from '@aws-sdk/client-lightsail';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  callRoute,
  createTestLightsailContext,
  lightsailError,
  withApiErrors,
} from '../lightsail-test-context.js';
import { createNetworkingRoutes } from './routes.js';

const lightsailMock = mockClient(LightsailClient);

function routes() {
  return withApiErrors(createNetworkingRoutes(createTestLightsailContext()));
}

const VALID_DISTRIBUTION = {
  distributionName: 'lc-ls-net-cdn',
  origin: { name: 'lc-ls-net-web', regionName: 'us-east-1', protocolPolicy: 'http-only' },
  defaultCacheBehavior: { behavior: 'cache' },
  bundleId: 'small_1_0',
};

beforeEach(() => {
  lightsailMock.reset();
});

describe('Lightsail networking routes', () => {
  describe('GET /load-balancers', () => {
    it('should list every page of load balancers', async () => {
      // Arrange
      lightsailMock
        .on(GetLoadBalancersCommand, { pageToken: undefined })
        .resolves({ loadBalancers: [{ name: 'lc-ls-net-a' }], nextPageToken: 'next' })
        .on(GetLoadBalancersCommand, { pageToken: 'next' })
        .resolves({ loadBalancers: [{ name: 'lc-ls-net-b' }] });

      // Act
      const response = await callRoute(routes(), '/load-balancers');

      // Assert
      expect(response.status).toBe(200);
      expect(
        (response.body?.loadBalancers as { name: string }[]).map(
          (loadBalancer) => loadBalancer.name,
        ),
      ).toEqual(['lc-ls-net-a', 'lc-ls-net-b']);
    });
  });

  describe('GET /load-balancers/:name', () => {
    it('should answer 404 for a missing load balancer', async () => {
      // Arrange
      lightsailMock
        .on(GetLoadBalancerCommand)
        .rejects(lightsailError('NotFoundException', 'The specified resource does not exist'));

      // Act
      const response = await callRoute(routes(), '/load-balancers/lc-ls-net-missing');

      // Assert
      expect(response.status).toBe(404);
    });
  });

  describe('POST /load-balancers', () => {
    it.each([
      ['a name with a space', { loadBalancerName: 'my lb' }],
      ['port 0', { instancePort: 0 }],
      ['port 65536', { instancePort: 65_536 }],
      ['a health check path without a leading slash', { healthCheckPath: 'health' }],
      [
        'a certificate for a name that is not a domain',
        {
          certificate: {
            certificateName: 'lc-ls-net-cert',
            domainName: 'not a domain',
            alternativeNames: [],
          },
        },
      ],
      [
        'a certificate with a wildcard',
        {
          certificate: {
            certificateName: 'lc-ls-net-cert',
            domainName: 'example.com',
            alternativeNames: ['*.example.com'],
          },
        },
      ],
    ])('should refuse %s', async (_label, overrides) => {
      // Act
      const response = await callRoute(routes(), '/load-balancers', 'POST', {
        loadBalancerName: 'lc-ls-net-lb',
        instancePort: 80,
        ...overrides,
      });

      // Assert
      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
      expect(lightsailMock.commandCalls(CreateLoadBalancerCommand)).toHaveLength(0);
    });

    it('should answer 201 with the new load balancer and the default health check path', async () => {
      // Arrange
      lightsailMock.on(CreateLoadBalancerCommand).resolves({});
      lightsailMock
        .on(GetLoadBalancerCommand)
        .resolves({ loadBalancer: { name: 'lc-ls-net-lb', state: 'provisioning' } });

      // Act
      const response = await callRoute(routes(), '/load-balancers', 'POST', {
        loadBalancerName: 'lc-ls-net-lb',
        instancePort: 80,
      });

      // Assert
      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({
        loadBalancer: { name: 'lc-ls-net-lb', state: 'provisioning' },
      });
      expect(lightsailMock.commandCalls(CreateLoadBalancerCommand)[0]?.args[0].input).toMatchObject(
        { healthCheckPath: '/' },
      );
    });

    it('should answer 409 for a taken name', async () => {
      // Arrange
      lightsailMock
        .on(CreateLoadBalancerCommand)
        .rejects(
          lightsailError(
            'InvalidInputException',
            "a load balancer named 'lc-ls-net-lb' already exists in us-east-1",
          ),
        );

      // Act
      const response = await callRoute(routes(), '/load-balancers', 'POST', {
        loadBalancerName: 'lc-ls-net-lb',
        instancePort: 80,
      });

      // Assert
      expect(response.status).toBe(409);
    });
  });

  describe('DELETE /load-balancers/:name', () => {
    it('should answer 204', async () => {
      // Arrange
      lightsailMock.on(DeleteLoadBalancerCommand).resolves({});

      // Act
      const response = await callRoute(routes(), '/load-balancers/lc-ls-net-lb', 'DELETE');

      // Assert
      expect(response.status).toBe(204);
    });
  });

  describe('instances', () => {
    it('should refuse an attach without instance names', async () => {
      // Act
      const response = await callRoute(routes(), '/load-balancers/lc-ls-net-lb/instances', 'POST', {
        instanceNames: [],
      });

      // Assert
      expect(response.status).toBe(400);
    });

    it('should detach one instance by name', async () => {
      // Arrange
      lightsailMock.on(DetachInstancesFromLoadBalancerCommand).resolves({});

      // Act
      const response = await callRoute(
        routes(),
        '/load-balancers/lc-ls-net-lb/instances/lc-ls-net-web',
        'DELETE',
      );

      // Assert
      expect(response.status).toBe(204);
      expect(
        lightsailMock.commandCalls(DetachInstancesFromLoadBalancerCommand)[0]?.args[0].input,
      ).toEqual({ loadBalancerName: 'lc-ls-net-lb', instanceNames: ['lc-ls-net-web'] });
    });
  });

  describe('PATCH /load-balancers/:name/attributes', () => {
    it.each([
      ['an empty body', {}],
      ['a cookie duration of 0', { cookieDurationSeconds: 0 }],
      ['a cookie duration over a week', { cookieDurationSeconds: 604_801 }],
      ['a path without a slash', { healthCheckPath: 'ping' }],
    ])('should refuse %s', async (_label, body) => {
      // Act
      const response = await callRoute(
        routes(),
        '/load-balancers/lc-ls-net-lb/attributes',
        'PATCH',
        body,
      );

      // Assert
      expect(response.status).toBe(400);
      expect(lightsailMock.commandCalls(UpdateLoadBalancerAttributeCommand)).toHaveLength(0);
    });

    it('should answer 204 after updating each attribute', async () => {
      // Arrange
      lightsailMock.on(GetLoadBalancerCommand).resolves({ loadBalancer: {} });
      lightsailMock.on(UpdateLoadBalancerAttributeCommand).resolves({});

      // Act
      const response = await callRoute(
        routes(),
        '/load-balancers/lc-ls-net-lb/attributes',
        'PATCH',
        { httpsRedirectionEnabled: true, tlsPolicyName: 'TLS-FS-1-2-Res-2019-08' },
      );

      // Assert
      expect(response.status).toBe(204);
      expect(lightsailMock.commandCalls(UpdateLoadBalancerAttributeCommand)).toHaveLength(2);
    });
  });

  describe('certificates', () => {
    it('should refuse alternative names that repeat', async () => {
      // Act
      const response = await callRoute(
        routes(),
        '/load-balancers/lc-ls-net-lb/certificates',
        'POST',
        {
          certificateName: 'lc-ls-net-cert',
          domainName: 'example.com',
          alternativeNames: ['www.example.com', 'WWW.example.com'],
        },
      );

      // Assert
      expect(response.status).toBe(400);
      expect(lightsailMock.commandCalls(CreateLoadBalancerTlsCertificateCommand)).toHaveLength(0);
    });

    it('should answer 409 when attaching a certificate that is not issued yet', async () => {
      // Arrange
      lightsailMock
        .on(AttachLoadBalancerTlsCertificateCommand)
        .rejects(
          lightsailError(
            'OperationFailureException',
            'The certificate lc-ls-net-cert is PENDING_VALIDATION',
          ),
        );

      // Act
      const response = await callRoute(
        routes(),
        '/load-balancers/lc-ls-net-lb/certificates/lc-ls-net-cert/attach',
        'POST',
      );

      // Assert
      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({
        error: { message: 'The certificate lc-ls-net-cert is PENDING_VALIDATION' },
      });
    });

    it('should pass force when deleting an attached certificate', async () => {
      // Arrange
      lightsailMock.on(DeleteLoadBalancerTlsCertificateCommand).resolves({});

      // Act
      const response = await callRoute(
        routes(),
        '/load-balancers/lc-ls-net-lb/certificates/lc-ls-net-cert?force=true',
        'DELETE',
      );

      // Assert
      expect(response.status).toBe(204);
      expect(
        lightsailMock.commandCalls(DeleteLoadBalancerTlsCertificateCommand)[0]?.args[0].input,
      ).toEqual({
        loadBalancerName: 'lc-ls-net-lb',
        certificateName: 'lc-ls-net-cert',
        force: true,
      });
    });
  });

  describe('GET /load-balancer-tls-policies', () => {
    it('should list the policies with the default marked', async () => {
      // Arrange
      lightsailMock.on(GetLoadBalancerTlsPoliciesCommand).resolves({
        tlsPolicies: [
          { name: 'TLS-2016-08', isDefault: true, protocols: ['Protocol-TLSv1.2'] },
          { name: 'TLS-FS-1-2-Res-2019-08', isDefault: false },
        ],
      });

      // Act
      const response = await callRoute(routes(), '/load-balancer-tls-policies');

      // Assert
      expect(response.body).toMatchObject({
        tlsPolicies: [
          { name: 'TLS-2016-08', isDefault: true },
          { name: 'TLS-FS-1-2-Res-2019-08', isDefault: false, protocols: [] },
        ],
      });
    });
  });

  describe('POST /distributions', () => {
    it.each([
      ['an unknown default behavior', { defaultCacheBehavior: { behavior: 'sometimes' } }],
      ['an unknown protocol policy', { origin: { name: 'lc-ls-net-web', protocolPolicy: 'tls' } }],
      [
        'an allowed method set the emulator refuses',
        { cacheBehaviorSettings: { allowedHTTPMethods: 'GET' } },
      ],
      [
        'a header that cannot be forwarded',
        {
          cacheBehaviorSettings: {
            forwardedHeaders: { option: 'allow-list', headersAllowList: ['X-Custom'] },
          },
        },
      ],
      ['a negative TTL', { cacheBehaviorSettings: { defaultTTL: -5 } }],
      [
        'a default TTL above the maximum',
        { cacheBehaviorSettings: { defaultTTL: 100, maximumTTL: 50 } },
      ],
      [
        'two behaviors for one path',
        {
          cacheBehaviors: [
            { path: 'images/*', behavior: 'cache' },
            { path: 'images/*', behavior: 'dont-cache' },
          ],
        },
      ],
      ['an IPv6-only distribution', { ipAddressType: 'ipv6' }],
      ['a web address with three parts', { webAddressName: 'a.blog.mysite' }],
    ])('should refuse %s', async (_label, overrides) => {
      // Act
      const response = await callRoute(routes(), '/distributions', 'POST', {
        ...VALID_DISTRIBUTION,
        ...overrides,
      });

      // Assert
      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
      expect(lightsailMock.commandCalls(CreateDistributionCommand)).toHaveLength(0);
    });

    it('should answer 201 with the new distribution', async () => {
      // Arrange
      lightsailMock.on(CreateDistributionCommand).resolves({
        distribution: { name: 'lc-ls-net-cdn', status: 'InProgress', isEnabled: true },
      });

      // Act
      const response = await callRoute(routes(), '/distributions', 'POST', {
        ...VALID_DISTRIBUTION,
        webAddressName: 'mysite',
      });

      // Assert
      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({
        distribution: { name: 'lc-ls-net-cdn', status: 'InProgress' },
      });
      expect(lightsailMock.commandCalls(CreateDistributionCommand)[0]?.args[0].input).toMatchObject(
        { subdomainName: 'mysite' },
      );
    });

    it('should answer 404 with the emulator message when the origin is missing', async () => {
      // Arrange
      lightsailMock
        .on(CreateDistributionCommand)
        .rejects(lightsailError('NotFoundException', 'The origin does not exist'));

      // Act
      const response = await callRoute(routes(), '/distributions', 'POST', VALID_DISTRIBUTION);

      // Assert
      expect(response.status).toBe(404);
      expect(response.body).toMatchObject({ error: { message: 'The origin does not exist' } });
    });
  });

  describe('GET /distributions/:name', () => {
    it('should answer the distribution under a singular key', async () => {
      // Arrange
      lightsailMock
        .on(GetDistributionsCommand, { distributionName: 'lc-ls-net-cdn' })
        .resolves({ distributions: [{ name: 'lc-ls-net-cdn', status: 'Deployed' }] });

      // Act
      const response = await callRoute(routes(), '/distributions/lc-ls-net-cdn');

      // Assert
      expect(response.body).toMatchObject({
        distribution: { name: 'lc-ls-net-cdn', status: 'Deployed' },
      });
    });
  });

  describe('PATCH /distributions/:name', () => {
    it('should refuse an empty change', async () => {
      // Act
      const response = await callRoute(routes(), '/distributions/lc-ls-net-cdn', 'PATCH', {});

      // Assert
      expect(response.status).toBe(400);
      expect(lightsailMock.commandCalls(UpdateDistributionCommand)).toHaveLength(0);
    });

    it('should answer 204 after disabling the distribution', async () => {
      // Arrange
      lightsailMock.on(UpdateDistributionCommand).resolves({});

      // Act
      const response = await callRoute(routes(), '/distributions/lc-ls-net-cdn', 'PATCH', {
        isEnabled: false,
      });

      // Assert
      expect(response.status).toBe(204);
    });
  });

  describe('PUT /distributions/:name/bundle', () => {
    it('should answer 409 when the plan was already changed this cycle', async () => {
      // Arrange
      lightsailMock
        .on(GetDistributionsCommand)
        .resolves({ distributions: [{ name: 'lc-ls-net-cdn' }] });
      lightsailMock
        .on(UpdateDistributionBundleCommand)
        .rejects(
          lightsailError(
            'OperationFailureException',
            'The bundle of the distribution has already been updated',
          ),
        );

      // Act
      const response = await callRoute(routes(), '/distributions/lc-ls-net-cdn/bundle', 'PUT', {
        bundleId: 'large_1_0',
      });

      // Assert
      expect(response.status).toBe(409);
    });
  });

  describe('cache reset', () => {
    it('should answer 201 with the reset that started', async () => {
      // Arrange
      lightsailMock.on(ResetDistributionCacheCommand).resolves({
        status: 'InProgress',
        createTime: new Date('2026-11-21T14:19:20.137Z'),
      });

      // Act
      const response = await callRoute(
        routes(),
        '/distributions/lc-ls-net-cdn/cache-reset',
        'POST',
      );

      // Assert
      expect(response.status).toBe(201);
      expect(response.body).toEqual({
        cacheReset: { status: 'InProgress', createdAt: '2026-11-21T14:19:20.137Z' },
      });
    });

    it('should answer a null reset before the first one', async () => {
      // Arrange
      lightsailMock.on(GetDistributionLatestCacheResetCommand).resolves({});

      // Act
      const response = await callRoute(routes(), '/distributions/lc-ls-net-cdn/cache-reset');

      // Assert
      expect(response.body).toEqual({ cacheReset: null });
    });
  });

  describe('POST /distributions/:name/certificate', () => {
    it('should refuse a body without a certificate name', async () => {
      // Act
      const response = await callRoute(
        routes(),
        '/distributions/lc-ls-net-cdn/certificate',
        'POST',
        {},
      );

      // Assert
      expect(response.status).toBe(400);
    });
  });

  describe('IPv6 networking', () => {
    it.each([
      ['/distributions/lc-ls-net-cdn', 'Distribution', 'lc-ls-net-cdn'],
      ['/load-balancers/lc-ls-net-lb', 'LoadBalancer', 'lc-ls-net-lb'],
    ])('should set the IP address type of %s', async (path, resourceType, resourceName) => {
      // Arrange
      lightsailMock.on(SetIpAddressTypeCommand).resolves({});

      // Act
      const response = await callRoute(routes(), `${path}/ip-address-type`, 'PUT', {
        ipAddressType: 'ipv4',
      });

      // Assert
      expect(response.status).toBe(204);
      expect(lightsailMock.commandCalls(SetIpAddressTypeCommand)[0]?.args[0].input).toEqual({
        resourceType,
        resourceName,
        ipAddressType: 'ipv4',
      });
    });

    it('should refuse a distribution without IPv4', async () => {
      // Act
      const response = await callRoute(
        routes(),
        '/distributions/lc-ls-net-cdn/ip-address-type',
        'PUT',
        { ipAddressType: 'ipv6' },
      );

      // Assert
      expect(response.status).toBe(400);
    });
  });

  describe('a distribution with a web address', () => {
    it.each([
      ['delete it', 'DELETE', '', undefined],
      ['attach a certificate', 'POST', '/certificate', { certificateName: 'cdn-cert' }],
    ])('should refuse to %s', async (_label, method, suffix, body) => {
      // Arrange
      lightsailMock.on(GetDistributionsCommand).resolves({
        distributions: [
          { name: 'lc-ls-net-cdn', subdomain: { name: 'mysite', state: 'Attached' } },
        ],
      });

      // Act
      const response = await callRoute(
        routes(),
        `/distributions/lc-ls-net-cdn${suffix}`,
        method,
        body,
      );

      // Assert
      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({
        error: {
          message: expect.stringMatching(
            /^The web address mysite\.amazonlightsail\.com is attached to lc-ls-net-cdn\. Detach it/,
          ),
        },
      });
      expect(lightsailMock.commandCalls(DeleteDistributionCommand)).toHaveLength(0);
      expect(lightsailMock.commandCalls(AttachCertificateToDistributionCommand)).toHaveLength(0);
    });

    it('should delete a distribution without a web address', async () => {
      // Arrange
      lightsailMock
        .on(GetDistributionsCommand)
        .resolves({ distributions: [{ name: 'lc-ls-net-cdn' }] });
      lightsailMock.on(DeleteDistributionCommand).resolves({});

      // Act
      const response = await callRoute(routes(), '/distributions/lc-ls-net-cdn', 'DELETE');

      // Assert
      expect(response.status).toBe(204);
    });
  });
});
