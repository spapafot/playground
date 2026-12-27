import {
  CreateLoadBalancerCommand,
  CreateLoadBalancerTlsCertificateCommand,
  GetLoadBalancerCommand,
  GetLoadBalancerTlsCertificatesCommand,
  type LoadBalancer,
  LightsailClient,
  type LoadBalancerTlsCertificate,
  UpdateLoadBalancerAttributeCommand,
} from '@aws-sdk/client-lightsail';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestLightsailContext } from '../lightsail-test-context.js';
import {
  createLoadBalancer,
  createTlsCertificate,
  toAttributeUpdates,
  toLoadBalancerSummary,
  toLoadBalancerTlsCertificate,
  updateLoadBalancerAttributes,
} from './load-balancers-service.js';

const lightsailMock = mockClient(LightsailClient);
const context = createTestLightsailContext();

// Shaped like the emulator's answer (probe of 2026-11-21)
const activeLoadBalancer: LoadBalancer = {
  name: 'lc-ls-net-lb',
  arn: 'arn:aws:lightsail:us-east-1:000000000000:LoadBalancer/d7a8d250',
  createdAt: new Date('2026-11-21T14:18:25.836Z'),
  location: { availabilityZone: 'all', regionName: 'us-east-1' },
  resourceType: 'LoadBalancer',
  tags: [{ key: 'team', value: 'net' }, { key: 'solo' }],
  dnsName: 'lc-ls-net-lb-d7a8d25046.us-east-1.lb.lightsail.local',
  state: 'active',
  protocol: 'HTTP_HTTPS',
  publicPorts: [443, 80],
  healthCheckPath: '/health',
  instancePort: 8080,
  instanceHealthSummary: [
    {
      instanceName: 'web-2',
      instanceHealth: 'initial',
      instanceHealthReason: 'Lb.RegistrationInProgress',
    },
    {
      instanceName: 'web-1',
      instanceHealth: 'initial',
      instanceHealthReason: 'Lb.RegistrationInProgress',
    },
  ],
  tlsCertificateSummaries: [{ name: 'lc-ls-net-cert', isAttached: true }],
  configurationOptions: {
    HealthCheckPath: '/health',
    TlsPolicyName: 'TLS-FS-1-2-Res-2019-08',
    SessionStickinessEnabled: 'true',
    HttpsRedirectionEnabled: 'true',
    SessionStickiness_LB_CookieDurationSeconds: '3600',
  },
  ipAddressType: 'dualstack',
  httpsRedirectionEnabled: true,
  tlsPolicyName: 'TLS-FS-1-2-Res-2019-08',
};

const issuedCertificate: LoadBalancerTlsCertificate = {
  name: 'lc-ls-net-cert',
  arn: 'arn:aws:lightsail:us-east-1:000000000000:LoadBalancerTlsCertificate/484e4ef5',
  createdAt: new Date('2026-11-21T14:18:28.282Z'),
  location: { availabilityZone: 'all', regionName: 'us-east-1' },
  tags: [],
  loadBalancerName: 'lc-ls-net-lb',
  isAttached: false,
  status: 'ISSUED',
  domainName: 'www.example.com',
  domainValidationRecords: [
    {
      name: 'www.example.com',
      type: 'CNAME',
      validationStatus: 'SUCCESS',
      domainName: 'www.example.com',
    },
  ],
  issuedAt: new Date('2026-11-21T14:18:28.782Z'),
  issuer: 'Amazon',
  keyAlgorithm: 'RSA_2048',
  notAfter: new Date('2027-12-21T14:18:28.782Z'),
  notBefore: new Date('2026-11-21T14:18:28.782Z'),
  serial: '48:4e:4e:f5',
  subjectAlternativeNames: ['www.example.com', 'example.com'],
};

beforeEach(() => {
  lightsailMock.reset();
});

describe('load balancers service', () => {
  describe('toLoadBalancerSummary', () => {
    it('should read the stickiness settings from configurationOptions and sort ports and targets', () => {
      // Act
      const summary = toLoadBalancerSummary(activeLoadBalancer, 'us-east-1');

      // Assert
      expect(summary).toEqual({
        name: 'lc-ls-net-lb',
        arn: 'arn:aws:lightsail:us-east-1:000000000000:LoadBalancer/d7a8d250',
        createdAt: '2026-11-21T14:18:25.836Z',
        location: { regionName: 'us-east-1', availabilityZone: 'all' },
        dnsName: 'lc-ls-net-lb-d7a8d25046.us-east-1.lb.lightsail.local',
        state: 'active',
        protocol: 'HTTP_HTTPS',
        publicPorts: [80, 443],
        instancePort: 8080,
        healthCheckPath: '/health',
        instanceHealthSummary: [
          { instanceName: 'web-1', health: 'initial', reason: 'Lb.RegistrationInProgress' },
          { instanceName: 'web-2', health: 'initial', reason: 'Lb.RegistrationInProgress' },
        ],
        tlsCertificateSummaries: [{ name: 'lc-ls-net-cert', isAttached: true }],
        configurationOptions: { sessionStickinessEnabled: true, cookieDurationSeconds: 3600 },
        httpsRedirectionEnabled: true,
        tlsPolicyName: 'TLS-FS-1-2-Res-2019-08',
        ipAddressType: 'dualstack',
        tags: [
          { key: 'team', value: 'net' },
          { key: 'solo', value: null },
        ],
      });
    });

    it('should default a provisioning load balancer without options to no stickiness and no policy', () => {
      // Act
      const summary = toLoadBalancerSummary(
        { name: 'lc-ls-net-new', state: 'provisioning' },
        'us-east-1',
      );

      // Assert
      expect(summary).toMatchObject({
        state: 'provisioning',
        publicPorts: [],
        instanceHealthSummary: [],
        configurationOptions: { sessionStickinessEnabled: false, cookieDurationSeconds: null },
        httpsRedirectionEnabled: false,
        tlsPolicyName: null,
        location: { regionName: 'us-east-1', availabilityZone: 'all' },
      });
    });
  });

  describe('toLoadBalancerTlsCertificate', () => {
    it('should keep the validation records with a null value when the emulator sends none', () => {
      // Act
      const certificate = toLoadBalancerTlsCertificate(issuedCertificate);

      // Assert
      expect(certificate).toMatchObject({
        name: 'lc-ls-net-cert',
        status: 'ISSUED',
        isAttached: false,
        domainName: 'www.example.com',
        subjectAlternativeNames: ['www.example.com', 'example.com'],
        issuedAt: '2026-11-21T14:18:28.782Z',
        notAfter: '2027-12-21T14:18:28.782Z',
        domainValidationRecords: [
          {
            domainName: 'www.example.com',
            recordName: 'www.example.com',
            recordType: 'CNAME',
            recordValue: null,
            validationStatus: 'SUCCESS',
          },
        ],
      });
    });
  });

  describe('toAttributeUpdates', () => {
    it('should turn each given attribute into one text update', () => {
      // Act
      const updates = toAttributeUpdates({
        healthCheckPath: '/ping',
        sessionStickinessEnabled: true,
        cookieDurationSeconds: 600,
        httpsRedirectionEnabled: false,
        tlsPolicyName: 'TLS-2016-08',
      });

      // Assert
      expect(updates).toEqual([
        { attributeName: 'HealthCheckPath', attributeValue: '/ping' },
        { attributeName: 'SessionStickinessEnabled', attributeValue: 'true' },
        { attributeName: 'SessionStickiness_LB_CookieDurationSeconds', attributeValue: '600' },
        { attributeName: 'HttpsRedirectionEnabled', attributeValue: 'false' },
        { attributeName: 'TlsPolicyName', attributeValue: 'TLS-2016-08' },
      ]);
    });
  });

  describe('updateLoadBalancerAttributes', () => {
    it('should send one UpdateLoadBalancerAttribute per attribute', async () => {
      // Arrange
      lightsailMock.on(GetLoadBalancerCommand).resolves({ loadBalancer: activeLoadBalancer });
      lightsailMock.on(UpdateLoadBalancerAttributeCommand).resolves({});

      // Act
      await updateLoadBalancerAttributes(context, 'lc-ls-net-lb', {
        sessionStickinessEnabled: false,
        healthCheckPath: '/',
      });

      // Assert
      expect(
        lightsailMock
          .commandCalls(UpdateLoadBalancerAttributeCommand)
          .map((call) => call.args[0].input),
      ).toEqual([
        { loadBalancerName: 'lc-ls-net-lb', attributeName: 'HealthCheckPath', attributeValue: '/' },
        {
          loadBalancerName: 'lc-ls-net-lb',
          attributeName: 'SessionStickinessEnabled',
          attributeValue: 'false',
        },
      ]);
    });

    it('should refuse a new cookie duration when somebody turned session persistence off', async () => {
      // Arrange
      lightsailMock.on(GetLoadBalancerCommand).resolves({
        loadBalancer: {
          ...activeLoadBalancer,
          configurationOptions: {
            SessionStickinessEnabled: 'false',
            SessionStickiness_LB_CookieDurationSeconds: '500',
          },
        },
      });

      // Act
      const save = updateLoadBalancerAttributes(context, 'lc-ls-net-lb', {
        cookieDurationSeconds: 900,
        loaded: { sessionStickinessEnabled: true, cookieDurationSeconds: 500 },
      });

      // Assert
      await expect(save).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
      expect(lightsailMock.commandCalls(UpdateLoadBalancerAttributeCommand)).toHaveLength(0);
    });

    it('should put the first attribute back when the second one is refused', async () => {
      // Arrange
      lightsailMock.on(GetLoadBalancerCommand).resolves({ loadBalancer: activeLoadBalancer });
      lightsailMock.on(UpdateLoadBalancerAttributeCommand).resolves({});
      lightsailMock
        .on(UpdateLoadBalancerAttributeCommand, {
          attributeName: 'SessionStickiness_LB_CookieDurationSeconds',
        })
        .rejects(new Error('Refused.'));

      // Act
      const save = updateLoadBalancerAttributes(context, 'lc-ls-net-lb', {
        sessionStickinessEnabled: false,
        cookieDurationSeconds: 600,
      });

      // Assert
      await expect(save).rejects.toThrow('Refused.');
      expect(
        lightsailMock
          .commandCalls(UpdateLoadBalancerAttributeCommand)
          .map(({ args }) => `${args[0].input.attributeName}=${args[0].input.attributeValue}`),
      ).toEqual([
        'SessionStickinessEnabled=false',
        'SessionStickiness_LB_CookieDurationSeconds=600',
        'SessionStickinessEnabled=true',
      ]);
    });
  });

  describe('createLoadBalancer', () => {
    it('should send the certificate and tags and answer the new load balancer', async () => {
      // Arrange
      lightsailMock.on(CreateLoadBalancerCommand).resolves({});
      lightsailMock
        .on(GetLoadBalancerCommand)
        .resolves({ loadBalancer: { name: 'lc-ls-net-lb', state: 'provisioning' } });

      // Act
      const created = await createLoadBalancer(context, {
        loadBalancerName: 'lc-ls-net-lb',
        instancePort: 80,
        healthCheckPath: '/',
        certificate: {
          certificateName: 'lc-ls-net-cert',
          domainName: 'www.example.com',
          alternativeNames: [],
        },
        tags: [{ key: 'solo' }],
      });

      // Assert
      expect(created).toMatchObject({ name: 'lc-ls-net-lb', state: 'provisioning' });
      expect(lightsailMock.commandCalls(CreateLoadBalancerCommand)[0]?.args[0].input).toEqual({
        loadBalancerName: 'lc-ls-net-lb',
        instancePort: 80,
        healthCheckPath: '/',
        certificateName: 'lc-ls-net-cert',
        certificateDomainName: 'www.example.com',
        certificateAlternativeNames: undefined,
        ipAddressType: undefined,
        tags: [{ key: 'solo' }],
      });
    });
  });

  describe('createTlsCertificate', () => {
    it('should answer the new certificate from the load balancer certificate list', async () => {
      // Arrange
      lightsailMock.on(CreateLoadBalancerTlsCertificateCommand).resolves({});
      lightsailMock.on(GetLoadBalancerTlsCertificatesCommand).resolves({
        tlsCertificates: [
          { ...issuedCertificate, name: 'lc-ls-net-other' },
          { ...issuedCertificate, status: 'PENDING_VALIDATION' },
        ],
      });

      // Act
      const certificate = await createTlsCertificate(context, 'lc-ls-net-lb', {
        certificateName: 'lc-ls-net-cert',
        domainName: 'www.example.com',
        alternativeNames: ['example.com'],
        tags: [],
      });

      // Assert
      expect(certificate).toMatchObject({ name: 'lc-ls-net-cert', status: 'PENDING_VALIDATION' });
      expect(
        lightsailMock.commandCalls(CreateLoadBalancerTlsCertificateCommand)[0]?.args[0].input,
      ).toEqual({
        loadBalancerName: 'lc-ls-net-lb',
        certificateName: 'lc-ls-net-cert',
        certificateDomainName: 'www.example.com',
        certificateAlternativeNames: ['example.com'],
        tags: undefined,
      });
    });
  });
});
