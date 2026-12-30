import type { MetricSeries } from '../../components/MetricChart';

/** "CLOUDFRONT" for distributions and Amplify apps, "REGIONAL" for everything else. */
export type Scope = 'REGIONAL' | 'CLOUDFRONT';

/** What WAF needs to find one web ACL, rule group, IP set or regex pattern set. */
export interface WafKey {
  scope: Scope;
  name: string;
  id: string;
}

export interface WafResource extends WafKey {
  arn: string;
  description: string | null;
}

export interface WebAclRow extends WafResource {
  ruleCount: number;
  isLoggingEnabled: boolean;
}

export interface RuleGroupRow extends WafResource {
  ruleCount: number;
  capacity: number;
}

/** Part of a rule or web ACL in the JSON form of AWS. It can have members that no page knows. */
export type WafJson = Record<string, unknown>;

export interface VisibilityConfig {
  SampledRequestsEnabled: boolean;
  CloudWatchMetricsEnabled: boolean;
  MetricName: string;
}

export interface ImmunityConfig {
  ImmunityTimeProperty?: { ImmunityTime: number };
}

/** A rule in the JSON form of AWS, with all its members. */
export interface RuleJson extends WafJson {
  Name: string;
  Priority?: number;
  Statement: WafJson;
  /** For a rule: one of "Block", "Allow", "Count", "Captcha" and "Challenge" with its options. */
  Action?: WafJson;
  /** For a rule group instead of an action: "None", or "Count" for all of its rules. */
  OverrideAction?: WafJson;
  RuleLabels?: { Name: string }[];
  VisibilityConfig?: VisibilityConfig;
  CaptchaConfig?: ImmunityConfig;
  ChallengeConfig?: ImmunityConfig;
}

export type ResponseContentType = 'TEXT_PLAIN' | 'TEXT_HTML' | 'APPLICATION_JSON';

export interface ResponseBody {
  ContentType: ResponseContentType;
  Content: string;
}

export type BodySizeLimit = 'KB_8' | 'KB_16' | 'KB_32' | 'KB_48' | 'KB_64';

/** What a web ACL and a rule group have in common. */
export interface RuleHolderDocument extends WafJson {
  Capacity?: number;
  Rules?: RuleJson[];
  CustomResponseBodies?: Record<string, ResponseBody>;
  VisibilityConfig?: VisibilityConfig;
  LabelNamespace?: string;
}

/** The whole web ACL as WAF stores it. */
export interface WebAclDocument extends RuleHolderDocument {
  DefaultAction?: WafJson;
  CaptchaConfig?: ImmunityConfig;
  ChallengeConfig?: ImmunityConfig;
  TokenDomains?: string[];
  AssociationConfig?: {
    RequestBody?: Record<string, { DefaultSizeInspectionLimit?: BodySizeLimit }>;
  };
}

export interface WebAclDetail extends WafResource {
  tags: Record<string, string>;
  document: WebAclDocument;
}

export interface RuleGroupDetail extends WafResource {
  document: RuleHolderDocument;
}

/** The settings of a web ACL that forms edit, as the API takes them. */
export interface WebAclSettings extends Partial<VisibilitySettings> {
  description?: string | null;
  defaultAction?: WafJson;
  /** In seconds; null for the 300 seconds that WAF uses without a setting. */
  captchaImmunityTime?: number | null;
  challengeImmunityTime?: number | null;
  tokenDomains?: string[];
  /** By resource type; null for the default. */
  bodySizeLimits?: Record<string, BodySizeLimit | null>;
  /** The settings of the requests that get the default action, and of rules by their names. */
  ruleVisibility?: Record<string, Partial<VisibilitySettings>>;
}

/** What WAF keeps of the requests that a rule matches, and under which name. */
export interface VisibilitySettings {
  sampledRequests: boolean;
  cloudWatchMetrics: boolean;
  metricName: string;
}

export interface SettingsEdit {
  settings: WebAclSettings;
  /** The same settings as the form was opened with. */
  loaded: WebAclSettings;
}

export type ProtectableType =
  'APPLICATION_LOAD_BALANCER' | 'API_GATEWAY' | 'COGNITO_USER_POOL' | 'CLOUDFRONT' | 'AMPLIFY';

export interface ResourceCandidate {
  arn: string;
  name: string;
  type: ProtectableType;
  /** The web ACL that it has now. */
  webAcl: { arn: string; name: string } | null;
}

export interface ProtectedResource {
  arn: string;
  /** Null for a resource that no longer exists. */
  name: string | null;
  type: ProtectableType;
}

/** A resource to protect, with the web ACL that it had when the page showed it. */
export interface ResourceChoice {
  arn: string;
  webAclArn: string | null;
}

export interface CreateWebAclInput {
  name: string;
  scope: Scope;
  description: string | null;
  defaultAction: WafJson;
  cloudWatchMetrics: boolean;
  sampledRequests: boolean;
  metricName: string;
  rules: RuleJson[];
  resources: ResourceChoice[];
}

/** The two resources that hold rules, by their place in the API. */
export type RuleHolderKind = 'web-acls' | 'rule-groups';

export type AddressVersion = 'IPV4' | 'IPV6';

export interface NewRule {
  rule: RuleJson;
  /** An IP set for the addresses that were typed into the rule form. */
  newIpSet?: { name: string; addressVersion: AddressVersion; addresses: string[] };
}

export interface RuleEdit {
  rule: RuleJson;
  loaded: RuleJson;
}

export interface OrderEdit {
  names: string[];
  loaded: string[];
}

export interface ResponseBodyEdit {
  name: string;
  body: ResponseBody;
  /** Null for a new one. */
  loaded: ResponseBody | null;
}

export interface ManagedRuleGroup {
  vendorName: string;
  name: string;
  description: string | null;
  isVersioned: boolean;
  capacity: number;
}

export interface ManagedRuleGroupDetail {
  vendorName: string;
  name: string;
  capacity: number;
  rules: { name: string; action: string | null }[];
  labels: string[];
  defaultVersion: string | null;
  versions: string[];
}

export interface IpSetContent {
  description: string | null;
  addresses: string[];
}

export interface IpSet extends WafResource, IpSetContent {
  addressVersion: AddressVersion;
  lockToken: string;
}

export interface CreateIpSetInput extends IpSetContent {
  name: string;
  scope: Scope;
  addressVersion: AddressVersion;
}

export interface RegexPatternSetContent {
  description: string | null;
  patterns: string[];
}

export interface RegexPatternSet extends WafResource, RegexPatternSetContent {
  lockToken: string;
}

export interface CreateRegexPatternSetInput extends RegexPatternSetContent {
  name: string;
  scope: Scope;
}

export interface CreateRuleGroupInput {
  name: string;
  scope: Scope;
  description: string | null;
  capacity: number;
  metricName: string;
  rules: RuleJson[];
}

export interface RuleGroupSettings {
  description: string | null;
  metricName: string;
}

/** Where the logs of a web ACL go and what is in them, in the JSON form of AWS. */
export interface Logging {
  /** A log group, a bucket or a Firehose stream. */
  destinationArn: string;
  redactedFields: WafJson[];
  /** Null when every request is logged. */
  filter: WafJson | null;
}

export interface LoggingState {
  /** Null when logging is off. */
  logging: Logging | null;
}

export interface LoggingEdit {
  settings: Partial<Logging>;
  /** What the form was opened with. */
  loaded: Logging | null;
}

export interface FirehoseDestination {
  name: string;
  arn: string;
  /** As Firehose names it: CREATING, CREATING_FAILED, ACTIVE, DELETING or DELETING_FAILED. */
  status: string | null;
}

export interface Traffic {
  /** The requests by what WAF did with them. */
  actions: MetricSeries[];
  /** What each rule did, by its metric name. The default action has that of the web ACL. */
  rules: MetricSeries[];
}

export interface SampledRequest {
  metricName: string;
  timestamp: string;
  action: string;
  clientIp: string;
  country: string | null;
  method: string;
  uri: string;
  httpVersion: string;
  headers: { name: string; value: string }[];
  labels: string[];
  ruleWithinRuleGroup: string | null;
  responseCode: number | null;
}
