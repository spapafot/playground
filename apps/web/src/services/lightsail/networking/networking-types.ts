// DTOs of apps/api/src/services/lightsail/networking (load balancers and distributions). Static
// IPs are the instances area's (instances/instances-types.ts).
import type { LightsailLocation, LightsailTag, LightsailTagInput } from '../lightsail-types';

export interface LoadBalancerInstanceHealth {
  instanceName: string;
  /** initial, healthy, unhealthy, unused, draining or unavailable. */
  health: string;
  reason: string | null;
}

export interface LoadBalancerCertificateReference {
  name: string;
  isAttached: boolean;
}

export interface LoadBalancerConfigurationOptions {
  sessionStickinessEnabled: boolean;
  cookieDurationSeconds: number | null;
}

export interface LoadBalancerSummary {
  name: string;
  arn: string | null;
  createdAt: string | null;
  location: LightsailLocation;
  dnsName: string | null;
  /** provisioning, active, active_impaired, failed or unknown. */
  state: string;
  /** HTTP, or HTTP_HTTPS once a certificate is attached. */
  protocol: string | null;
  publicPorts: number[];
  instancePort: number | null;
  healthCheckPath: string | null;
  instanceHealthSummary: LoadBalancerInstanceHealth[];
  tlsCertificateSummaries: LoadBalancerCertificateReference[];
  configurationOptions: LoadBalancerConfigurationOptions;
  httpsRedirectionEnabled: boolean;
  /** Null until a policy is chosen: the load balancer uses the default one. */
  tlsPolicyName: string | null;
  ipAddressType: string | null;
  tags: LightsailTag[];
}

export interface TlsValidationRecord {
  domainName: string | null;
  recordName: string | null;
  recordType: string | null;
  recordValue: string | null;
  validationStatus: string | null;
}

export interface LoadBalancerTlsCertificate {
  name: string;
  arn: string | null;
  createdAt: string | null;
  loadBalancerName: string | null;
  isAttached: boolean;
  status: string;
  domainName: string | null;
  subjectAlternativeNames: string[];
  domainValidationRecords: TlsValidationRecord[];
  issuedAt: string | null;
  notBefore: string | null;
  notAfter: string | null;
  issuer: string | null;
  keyAlgorithm: string | null;
  serial: string | null;
  tags: LightsailTag[];
}

export interface LoadBalancerTlsPolicy {
  name: string;
  isDefault: boolean;
  description: string | null;
  protocols: string[];
  ciphers: string[];
}

export interface CreateLoadBalancerInput {
  loadBalancerName: string;
  instancePort: number;
  healthCheckPath: string;
  tags: LightsailTagInput[];
}

export interface CreateTlsCertificateInput {
  certificateName: string;
  domainName: string;
  alternativeNames: string[];
}

/** Every field is optional: only the given ones change. */
export interface LoadBalancerAttributesInput {
  healthCheckPath?: string;
  sessionStickinessEnabled?: boolean;
  cookieDurationSeconds?: number;
  httpsRedirectionEnabled?: boolean;
  tlsPolicyName?: string;
  /** Session persistence as the form was opened with it. */
  loaded?: LoadBalancerSummary['configurationOptions'];
}

/** With IPv6 or without it. */
export type IpAddressType = 'dualstack' | 'ipv4';
export interface PrivateOriginAccessChange {
  name: string;
  isEnabled: boolean;
  loaded: { originName: string | null };
}

export interface SaveErrorResponseInput {
  name: string;
  /** The code of the entry to replace, or of the new one. */
  errorCode: number;
  errorResponse: {
    errorCode: number;
    minimumTtl: number;
    responsePagePath?: string;
    responseCode?: string;
  };
  /** The stored entry that the form was opened with; null for none. */
  loaded: DistributionErrorResponse | null;
}

type WithInspection<Settings> = {
  [Field in Exclude<keyof Settings, 'responseInspection'>]?: string;
} & { responseInspection?: WafResponseCodes };

/** The settings of a rule group. Most rule groups have none. */
export interface WafRuleGroupSettings {
  atpConfig?: WithInspection<WafLoginSettings>;
  acfpConfig?: WithInspection<WafSignUpSettings>;
  botControlConfig?: { inspectionLevel: string };
}

export interface SaveWafRuleGroupInput {
  name: string;
  ruleGroup: string;
  settings: WafRuleGroupSettings;
  /** The stored rule group that the form was opened with; null when it was off. */
  loaded?: WafRuleGroup | null;
}

export interface IpAddressTypeChange {
  name: string;
  ipAddressType: IpAddressType;
}

export type CacheBehavior = 'cache' | 'dont-cache';
export type ForwardOption = 'none' | 'allow-list' | 'all';
export type OriginIpAddressType = 'ipv4' | 'dualstack' | 'ipv6';
export type OriginProtocolPolicy = 'http-only' | 'https-only';
export type OriginResourceType = 'Instance' | 'Bucket' | 'LoadBalancer' | 'ContainerService';

export interface DistributionOrigin {
  name: string;
  resourceType: string | null;
  regionName: string | null;
  protocolPolicy: string | null;
  responseTimeout: number | null;
  /** ipv4, dualstack or ipv6; null when it was never chosen. */
  ipAddressType: string | null;
  /** The distribution can serve the private objects of a bucket origin. */
  isPrivateAccessEnabled: boolean;
}

export interface CacheBehaviorPerPath {
  path: string;
  behavior: CacheBehavior;
}

export interface DistributionCacheSettings {
  defaultTTL: number | null;
  minimumTTL: number | null;
  maximumTTL: number | null;
  allowedHTTPMethods: string | null;
  cachedHTTPMethods: string | null;
  forwardedCookies: { option: ForwardOption; cookiesAllowList: string[] } | null;
  forwardedHeaders: { option: ForwardOption; headersAllowList: string[] } | null;
  forwardedQueryStrings: { option: boolean; queryStringsAllowList: string[] } | null;
}

/** The Lightsail web address that leads to a distribution. */
export interface DistributionWebAddress {
  /** "mysite", without amazonlightsail.com. */
  name: string;
  /** Creating, Attaching, Attached or Error. */
  state: string;
  errorDetails: string | null;
}

/** What the distribution answers when the origin answers with an HTTP error code. */
export interface DistributionErrorResponse {
  errorCode: number;
  /** How many seconds the error stays in the cache. */
  minimumTtl: number;
  /** The page and the code that the viewer gets; null for the default error page. */
  responsePagePath: string | null;
  responseCode: string | null;
}

export interface WafResponseCodes {
  successCodes: number[];
  failureCodes: number[];
}

/** Account takeover prevention: where the application takes its logins. */
export interface WafLoginSettings {
  loginPath: string | null;
  /** JSON or FORM_ENCODED. */
  payloadType: string | null;
  usernameField: string | null;
  passwordField: string | null;
  responseInspection: WafResponseCodes | null;
}

/** Account creation fraud prevention: where the application takes new accounts. */
export interface WafSignUpSettings {
  registrationPagePath: string | null;
  creationPath: string | null;
  payloadType: string | null;
  responseInspection: WafResponseCodes | null;
}

export interface WafRuleGroup {
  /** For example AWSManagedRulesCommonRuleSet. */
  name: string;
  atpConfig: WafLoginSettings | null;
  acfpConfig: WafSignUpSettings | null;
  /** COMMON or TARGETED. */
  botControlConfig: { inspectionLevel: string | null } | null;
}

export interface DistributionWaf {
  isEnabled: boolean;
  /** The rule groups that are on. */
  ruleGroups: WafRuleGroup[];
}

export interface DistributionSummary {
  name: string;
  arn: string | null;
  createdAt: string | null;
  location: LightsailLocation;
  /** InProgress while a change deploys, then Deployed. */
  status: string;
  isEnabled: boolean;
  domainName: string | null;
  bundleId: string | null;
  ableToUpdateBundle: boolean;
  origin: DistributionOrigin | null;
  originPublicDns: string | null;
  defaultCacheBehavior: { behavior: CacheBehavior } | null;
  cacheBehaviorSettings: DistributionCacheSettings | null;
  cacheBehaviors: CacheBehaviorPerPath[];
  certificateName: string | null;
  alternativeDomainNames: string[];
  ipAddressType: string | null;
  webAddress: DistributionWebAddress | null;
  errorResponses: DistributionErrorResponse[];
  waf: DistributionWaf;
  tags: LightsailTag[];
}

export interface DistributionCacheReset {
  /** InProgress, then Completed. */
  status: string;
  createdAt: string | null;
}

export interface OriginInput {
  name: string;
  regionName?: string;
  protocolPolicy?: OriginProtocolPolicy;
  ipAddressType?: OriginIpAddressType;
}

/** The settings as the API takes them. A create sends every field. */
export interface CacheSettingsInput {
  defaultTTL: number;
  minimumTTL: number;
  maximumTTL: number;
  allowedHTTPMethods: string;
  cachedHTTPMethods: string;
  forwardedCookies: { option: ForwardOption; cookiesAllowList: string[] };
  forwardedHeaders: { option: ForwardOption; headersAllowList: string[] };
  forwardedQueryStrings: { option: boolean; queryStringsAllowList: string[] };
}

export interface CachingInput {
  defaultCacheBehavior: { behavior: CacheBehavior };
  cacheBehaviorSettings?: CacheSettingsInput;
  cacheBehaviors: CacheBehaviorPerPath[];
}

export interface CreateDistributionInput extends CachingInput {
  distributionName: string;
  origin: OriginInput;
  bundleId: string;
  ipAddressType: IpAddressType;
  /** A new web address to attach to the distribution. */
  webAddressName?: string;
  isWafEnabled?: boolean;
  tags: LightsailTagInput[];
}

/** The stored caching settings that a save replaces as a whole. */
export type StoredCaching = Pick<
  DistributionSummary,
  'defaultCacheBehavior' | 'cacheBehaviorSettings' | 'cacheBehaviors'
>;

export interface DistributionPlanChange {
  name: string;
  bundleId: string;
  /** The protection that the new plan does not include: all of WAF, or some rule groups. */
  wafToTurnOff?: 'all' | string[];
  /** WAF as the page showed it. */
  loaded: { isWafEnabled: boolean; ruleGroups: string[] };
}

export interface UpdateDistributionInput {
  origin?: OriginInput;
  /** Sent with an origin that isn't a bucket when private origin access is on. */
  isPrivateAccessEnabled?: false;
  defaultCacheBehavior?: { behavior: CacheBehavior };
  /** Only the settings to change. */
  cacheBehaviorSettings?: Partial<CacheSettingsInput>;
  cacheBehaviors?: CacheBehaviorPerPath[];
  isEnabled?: boolean;
  /** What the form was opened with, for the parts that a save replaces as a whole. */
  loaded?: Partial<StoredCaching & Pick<DistributionSummary, 'origin'>>;
}
