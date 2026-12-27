// Fixtures for the networking page tests, shaped like the emulator's answers (probe of
// 2026-11-21). Static IP fixtures are the instances area's testStaticIp.
import type { DistributionPlan } from '../lightsail-types';
import type {
  DistributionSummary,
  LoadBalancerSummary,
  LoadBalancerTlsCertificate,
  LoadBalancerTlsPolicy,
} from './networking-types';

export const STATIC_IPS_API = '/api/lightsail/static-ips';
export const LOAD_BALANCERS_API = '/api/lightsail/load-balancers';
export const TLS_POLICIES_API = '/api/lightsail/load-balancer-tls-policies';
export const DISTRIBUTIONS_API = '/api/lightsail/distributions';
export const DISTRIBUTION_BUNDLES_API = '/api/lightsail/catalog/distribution-bundles';
export const INSTANCES_API = '/api/lightsail/instances';
export const BUCKETS_API = '/api/lightsail/buckets';
export const CERTIFICATES_API = '/api/lightsail/certificates';

export const LOAD_BALANCER_NAME = 'lc-ls-net-lb';
export const DISTRIBUTION_NAME = 'lc-ls-net-cdn';

export function staticIpApi(name: string, suffix = ''): string {
  return `${STATIC_IPS_API}/${encodeURIComponent(name)}${suffix}`;
}

export function loadBalancerApi(name: string = LOAD_BALANCER_NAME, suffix = ''): string {
  return `${LOAD_BALANCERS_API}/${encodeURIComponent(name)}${suffix}`;
}

export function distributionApi(name: string = DISTRIBUTION_NAME, suffix = ''): string {
  return `${DISTRIBUTIONS_API}/${encodeURIComponent(name)}${suffix}`;
}

export function testLoadBalancer(
  overrides: Partial<LoadBalancerSummary> = {},
): LoadBalancerSummary {
  return {
    name: LOAD_BALANCER_NAME,
    arn: 'arn:aws:lightsail:us-east-1:000000000000:LoadBalancer/d7a8d250',
    createdAt: '2026-11-21T14:18:25.836Z',
    location: { regionName: 'us-east-1', availabilityZone: 'all' },
    dnsName: 'lc-ls-net-lb-d7a8d25046.us-east-1.lb.lightsail.local',
    state: 'active',
    protocol: 'HTTP',
    publicPorts: [80],
    instancePort: 80,
    healthCheckPath: '/',
    instanceHealthSummary: [],
    tlsCertificateSummaries: [],
    configurationOptions: { sessionStickinessEnabled: false, cookieDurationSeconds: 86_400 },
    httpsRedirectionEnabled: false,
    tlsPolicyName: null,
    ipAddressType: 'dualstack',
    tags: [],
    ...overrides,
  };
}

export function testTlsCertificate(
  overrides: Partial<LoadBalancerTlsCertificate> = {},
): LoadBalancerTlsCertificate {
  return {
    name: 'lc-ls-net-cert',
    arn: 'arn:aws:lightsail:us-east-1:000000000000:LoadBalancerTlsCertificate/484e4ef5',
    createdAt: '2026-11-21T14:18:28.282Z',
    loadBalancerName: LOAD_BALANCER_NAME,
    isAttached: false,
    status: 'ISSUED',
    domainName: 'www.example.com',
    subjectAlternativeNames: ['www.example.com', 'example.com'],
    domainValidationRecords: [
      {
        domainName: 'www.example.com',
        recordName: 'www.example.com',
        recordType: 'CNAME',
        recordValue: null,
        validationStatus: 'SUCCESS',
      },
      {
        domainName: 'example.com',
        recordName: 'example.com',
        recordType: 'CNAME',
        recordValue: null,
        validationStatus: 'SUCCESS',
      },
    ],
    issuedAt: '2026-11-21T14:18:28.782Z',
    notBefore: '2026-11-21T14:18:28.782Z',
    notAfter: '2027-12-21T14:18:28.782Z',
    issuer: 'Amazon',
    keyAlgorithm: 'RSA_2048',
    serial: '48:4e:4e:f5',
    tags: [],
    ...overrides,
  };
}

export const testTlsPolicies: LoadBalancerTlsPolicy[] = [
  {
    name: 'TLS-2016-08',
    isDefault: true,
    description: 'Enables TLS versions 1, 1.1, and 1.2',
    protocols: ['Protocol-TLSv1', 'Protocol-TLSV1.1', 'Protocol-TLSv1.2'],
    ciphers: [],
  },
  {
    name: 'TLS-FS-1-2-Res-2019-08',
    isDefault: false,
    description: 'Enables only TLS version 1.2',
    protocols: ['Protocol-TLSv1.2'],
    ciphers: [],
  },
];

export const testDistributionPlans: DistributionPlan[] = [
  { bundleId: 'small_1_0', name: '50GB', price: 2.5, transferPerMonthInGb: 50, isActive: true },
  { bundleId: 'medium_1_0', name: '200GB', price: 5, transferPerMonthInGb: 200, isActive: true },
  { bundleId: 'large_1_0', name: '500GB', price: 10, transferPerMonthInGb: 500, isActive: true },
];

export function testDistribution(
  overrides: Partial<DistributionSummary> = {},
): DistributionSummary {
  return {
    name: DISTRIBUTION_NAME,
    arn: 'arn:aws:lightsail:us-east-1:000000000000:Distribution/ab477b6c',
    createdAt: '2026-11-21T14:19:18.890Z',
    location: { regionName: 'us-east-1', availabilityZone: 'all' },
    status: 'Deployed',
    isEnabled: true,
    domainName: 'dab477b6c8a6df.cdn.lightsail.local',
    bundleId: 'small_1_0',
    ableToUpdateBundle: true,
    origin: {
      name: 'lc-ls-web-1',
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
      defaultTTL: 86_400,
      minimumTTL: 0,
      maximumTTL: 31_536_000,
      allowedHTTPMethods: 'GET,HEAD',
      cachedHTTPMethods: 'GET,HEAD',
      forwardedCookies: { option: 'none', cookiesAllowList: [] },
      forwardedHeaders: { option: 'none', headersAllowList: [] },
      forwardedQueryStrings: { option: false, queryStringsAllowList: [] },
    },
    cacheBehaviors: [],
    certificateName: null,
    alternativeDomainNames: [],
    ipAddressType: 'dualstack',
    webAddress: null,
    errorResponses: [],
    waf: { isEnabled: false, ruleGroups: [] },
    tags: [],
    ...overrides,
  };
}
