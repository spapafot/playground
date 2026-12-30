export interface Distribution {
  id: string;
  arn: string;
  /** The value of the tag "Name". */
  name: string | null;
  /** The emulator answers at "127.0.0.1:<port>", not at a cloudfront.net name. */
  domainName: string;
  description: string | null;
  /** "InProgress" or "Deployed". */
  status: string;
  isEnabled: boolean;
  aliases: string[];
  originDomainNames: string[];
  lastModifiedAt: string | null;
}

export interface DistributionSettings {
  description: string;
  aliases: string[];
  /** The ARN of an ACM certificate or the ID of one of IAM. Null for CloudFront's own. */
  certificateArn: string | null;
  minimumProtocolVersion: string | null;
  httpVersion: string;
  defaultRootObject: string;
  priceClass: string;
  isIpv6Enabled: boolean;
}

export interface CustomHeader {
  name: string;
  value: string;
}

export interface Origin {
  id: string;
  /** "vpc" is one that another client made. */
  kind: 's3' | 'custom' | 'vpc';
  domainName: string;
  path: string;
  originAccessControlId: string | null;
  originAccessIdentity: string | null;
  customHeaders: CustomHeader[];
  /** Null when Origin Shield is off. */
  shieldRegion: string | null;
  connectionAttempts: number;
  connectionTimeout: number;
  responseTimeout: number;
  responseCompletionTimeout: number | null;
  // Only a custom origin has these
  protocolPolicy: string | null;
  httpPort: number | null;
  httpsPort: number | null;
  sslProtocols: string[];
  keepAliveTimeout: number | null;
  ipAddressType: string | null;
  httpVersion: string | null;
}

export interface OriginGroup {
  id: string;
  /** The primary origin, then the secondary one. */
  originIds: string[];
  statusCodes: number[];
}

export interface LegacyCacheSettings {
  /** ["*"] for all headers. */
  headers: string[];
  queryStrings: 'none' | 'all' | 'some';
  queryStringNames: string[];
  cookies: string;
  cookieNames: string[];
  minTtl: number;
  defaultTtl: number;
  maxTtl: number;
}

export interface Behavior {
  /** Null for the default behavior. */
  pathPattern: string | null;
  /** The ID of an origin or of an origin group. */
  targetOriginId: string;
  isCompressed: boolean;
  viewerProtocolPolicy: string;
  allowedMethods: string[];
  cachedMethods: string[];
  cachePolicyId: string | null;
  originRequestPolicyId: string | null;
  responseHeadersPolicyId: string | null;
  /** Null when a cache policy decides. */
  legacyCache: LegacyCacheSettings | null;
  isSmoothStreaming: boolean;
}

export interface ErrorResponse {
  errorCode: number;
  minTtl: number;
  /** Null when the error of the origin goes to the viewer. */
  pagePath: string | null;
  responseCode: string | null;
}

export type Tags = Record<string, string>;

export interface DistributionDetail {
  id: string;
  arn: string;
  name: string | null;
  domainName: string;
  status: string;
  isEnabled: boolean;
  lastModifiedAt: string | null;
  settings: DistributionSettings;
  origins: Origin[];
  originGroups: OriginGroup[];
  /** In order of precedence, the default behavior last. */
  behaviors: Behavior[];
  errorResponses: ErrorResponse[];
  tags: Tags;
}

export interface CreateDistributionInput {
  name: string | null;
  description: string;
  tags: Tags;
  origin: Origin;
  behavior: Behavior;
  /** Makes an origin access control, and lets the distribution read the bucket if it is one. */
  grantsOriginAccess: boolean;
}

/** The settings to save, and those that the form was opened with. */
export type Edit<Settings> = Settings & { loaded: Settings };

export interface BucketAccess {
  bucketName: string;
  /** The policy that the bucket needs, to copy. */
  policy: string;
  /** "unclear": for a part of the objects, or by a rule that Playground can't judge. */
  access: 'granted' | 'missing' | 'denied' | 'unclear';
  /** Whether one more statement in the policy would help. */
  canGrant: boolean;
}

export interface InvalidationSummary {
  id: string;
  /** "InProgress" or "Completed". */
  status: string;
  createdAt: string | null;
}

export interface Invalidation extends InvalidationSummary {
  paths: string[];
}

export interface OriginAccessControlSettings {
  name: string;
  description: string;
  originType: string;
  signingBehavior: string;
  signingProtocol: string;
}

export interface OriginAccessControl extends OriginAccessControlSettings {
  id: string;
}

export interface OriginAccessControlDetail extends OriginAccessControl {
  usedBy: { distributionId: string; originId: string }[];
}

export interface PolicyOption {
  id: string;
  name: string;
  description: string | null;
  isManaged: boolean;
}

export interface PolicyOptions {
  cachePolicies: PolicyOption[];
  originRequestPolicies: PolicyOption[];
  responseHeadersPolicies: PolicyOption[];
}

export type OriginOptionKind = 's3' | 'load-balancer' | 'api-gateway' | 'lambda-function-url';

export interface OriginOption {
  name: string;
  domainName: string;
  websiteDomainName: string | null;
}
