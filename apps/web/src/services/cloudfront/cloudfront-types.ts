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

export type FunctionField =
  | 'viewerRequestFunction'
  | 'viewerResponseFunction'
  | 'originRequestFunction'
  | 'originResponseFunction';

/** A function that a behavior runs at one of the four events of a request. */
export interface EdgeFunction {
  kind: 'cloudfront-function' | 'lambda';
  arn: string;
  includesBody: boolean;
}

export interface Behavior extends Record<FunctionField, EdgeFunction | null> {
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
  /** With one of them, viewers need a signed URL or signed cookies. */
  trustedKeyGroupIds: string[];
  /** Accounts, or "self". The way before key groups. */
  trustedSigners: string[];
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
  /** The ARN of a web ACL, or null for none. */
  webAclArn: string | null;
  geoRestriction: GeoRestriction;
  legacyLogging: LegacyLogging;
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
  webAcl: WebAclChoice;
}

export interface GeoRestriction {
  type: 'none' | 'whitelist' | 'blacklist';
  /** ISO codes such as "GR". */
  countries: string[];
}

/** The logging that is a setting of the distribution, "Amazon S3 (Legacy)" in the console. */
export interface LegacyLogging {
  isEnabled: boolean;
  /** The domain name of the bucket. Empty while the logging is off. */
  bucket: string;
  prefix: string;
  includesCookies: boolean;
}

export type LogOutputFormat = 'json' | 'plain' | 'w3c' | 'raw' | 'parquet';

export interface LogDeliverySettings {
  fields: string[];
  fieldDelimiter: string;
  suffixPath: string;
  isHiveCompatible: boolean;
}

/** A destination of the access logs of a distribution. */
export interface LogDelivery extends LogDeliverySettings {
  id: string;
  /** "S3", "CWL" for a log group or "FH" for a Firehose stream. */
  kind: string;
  /** For a bucket with "/<prefix>" when it has one. */
  destinationArn: string;
  outputFormat: LogOutputFormat | null;
  /** The delivery destination in CloudWatch Logs when it was made elsewhere. */
  foreignDestinationName: string | null;
}

export interface LogDeliveryInput extends LogDeliverySettings {
  bucketName: string;
  prefix: string;
  outputFormat: LogOutputFormat;
}

export type WebAclChoice =
  | { kind: 'none' }
  | { kind: 'existing'; arn: string }
  /** A new web ACL with the rule groups that the console recommends. */
  | { kind: 'recommended'; isMonitoring: boolean };

export interface WebAclOption {
  arn: string;
  name: string;
  description: string | null;
}

/** "counting" is the monitor mode: the rules match, but block nothing. */
export type ProtectionState = 'off' | 'counting' | 'on';

export type ProtectionId = 'core' | 'ddos' | 'rateLimiting' | 'sql';

export interface Protections {
  /** Null without a web ACL. */
  webAcl: { arn: string; name: string } | null;
  /** Null when AWS WAF doesn't have the web ACL, or when there is none. */
  states: Record<ProtectionId, ProtectionState> | null;
  ruleCount: number;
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

export type PolicyKind = 'cache' | 'origin-request' | 'response-headers';

export interface PolicySummary extends PolicyOption {
  /** Null for a managed policy. */
  lastModifiedAt: string | null;
  distributionCount: number;
}

/** A distribution with those of its behaviors that use a policy or a key group. */
export interface BehaviorUse {
  distributionId: string;
  description: string | null;
  /** Null is the default behavior. */
  pathPatterns: (string | null)[];
}

export interface PolicyDetail<Settings> {
  id: string;
  isManaged: boolean;
  lastModifiedAt: string | null;
  settings: Settings;
  usedBy: BehaviorUse[];
}

/** Which headers, cookies or query strings a policy takes. */
export interface NameChoice {
  /** As CloudFront names it, such as "none", "whitelist", "allExcept" or "all". */
  behavior: string;
  names: string[];
}

export interface PolicyBase {
  name: string;
  description: string;
}

export interface CachePolicySettings extends PolicyBase {
  minTtl: number;
  defaultTtl: number;
  maxTtl: number;
  headers: NameChoice;
  queryStrings: NameChoice;
  cookies: NameChoice;
  supportsGzip: boolean;
  supportsBrotli: boolean;
}

export interface OriginRequestPolicySettings extends PolicyBase {
  headers: NameChoice;
  queryStrings: NameChoice;
  cookies: NameChoice;
}

/** Whether the header of the policy replaces one that the origin sends. */
interface Override {
  overridesOrigin: boolean;
}

export interface CorsSettings extends Override {
  /** ["*"] for all, as in the two lists of headers below. */
  allowedOrigins: string[];
  allowedHeaders: string[];
  /** ["ALL"] for all. */
  allowedMethods: string[];
  exposedHeaders: string[];
  maxAge: number | null;
  allowsCredentials: boolean;
}

export interface PolicyHeader extends Override {
  name: string;
  value: string;
}

export interface ResponseHeadersPolicySettings extends PolicyBase {
  /** Null, here and below, when the policy doesn't send the header. */
  cors: CorsSettings | null;
  strictTransportSecurity:
    (Override & { maxAge: number; includesSubdomains: boolean; isPreloaded: boolean }) | null;
  contentTypeOptions: Override | null;
  frameOptions: (Override & { option: string }) | null;
  xssProtection:
    (Override & { isEnabled: boolean; blocks: boolean; reportUri: string | null }) | null;
  referrerPolicy: (Override & { policy: string }) | null;
  contentSecurityPolicy: (Override & { policy: string }) | null;
  customHeaders: PolicyHeader[];
  removedHeaders: string[];
  serverTiming: { isEnabled: boolean; samplingRate: number | null };
}

export type OriginOptionKind = 's3' | 'load-balancer' | 'api-gateway' | 'lambda-function-url';

export interface OriginOption {
  name: string;
  domainName: string;
  websiteDomainName: string | null;
}

export interface NewPublicKey {
  name: string;
  description: string;
  /** In PEM format. */
  encodedKey: string;
}

export interface PublicKey extends NewPublicKey {
  id: string;
  createdAt: string | null;
}

export interface PublicKeyDetail extends PublicKey {
  keyGroups: { id: string; name: string }[];
}

export interface KeyGroupSettings {
  name: string;
  description: string;
  publicKeyIds: string[];
}

export interface KeyGroup extends KeyGroupSettings {
  id: string;
  lastModifiedAt: string | null;
}

export interface KeyGroupDetail extends KeyGroup {
  usedBy: BehaviorUse[];
}

export type FunctionRuntime = 'cloudfront-js-1.0' | 'cloudfront-js-2.0';
export type FunctionStage = 'DEVELOPMENT' | 'LIVE';
/** The events that can run a CloudFront function. */
export type ViewerEventField = Extract<
  FunctionField,
  'viewerRequestFunction' | 'viewerResponseFunction'
>;

export interface FunctionSummary {
  name: string;
  arn: string;
  description: string;
  runtime: string;
  status: string;
  lastModifiedAt: string | null;
}

export interface KeyValueStore {
  arn: string;
  /** Null when the store can't be found. */
  name: string | null;
}

export interface StageDetail {
  runtime: string;
  code: string;
  /** Without it, `code` has replacement characters where the stored code has other bytes. */
  isUtf8: boolean;
  lastModifiedAt: string | null;
  keyValueStores: KeyValueStore[];
}

/** One event of one behavior that runs a function. */
export interface AssociationPlace {
  distributionId: string;
  /** Null for the default behavior. */
  pathPattern: string | null;
  event: ViewerEventField;
}

export interface FunctionAssociation extends AssociationPlace {
  description: string | null;
}

export interface FunctionDetail extends Pick<
  FunctionSummary,
  'name' | 'arn' | 'description' | 'status'
> {
  development: StageDetail & { eTag: string };
  /** Null before the first publish. */
  live: StageDetail | null;
  tags: Tags;
  associations: FunctionAssociation[];
}

export interface FunctionSettings {
  description: string;
  runtime: string;
}

export interface NewFunction extends FunctionSettings {
  name: string;
  tags: Tags;
}

export interface FunctionTest {
  stage: FunctionStage;
  /** JSON. */
  event: string;
}

export interface FunctionTestResult {
  /** JSON, or empty after an error. */
  output: string;
  errorMessage: string | null;
  logs: string[];
  computeUtilization: number | null;
}
