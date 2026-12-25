/** The shapes of the /api/cloudwatch log group settings routes. */

export interface MetricFilter {
  name: string;
  logGroupName: string;
  filterPattern: string;
  metricNamespace: string;
  metricName: string;
  metricValue: string;
  defaultValue: number | null;
  unit: string | null;
  dimensions: Record<string, string>;
  applyOnTransformedLogs: boolean;
  creationTime: string | null;
}

export interface MetricFilterInput {
  filterPattern: string;
  metricNamespace: string;
  metricName: string;
  metricValue: string;
  defaultValue?: number | null;
  unit?: string | null;
  dimensions?: Record<string, string>;
}

/** Only what differs from `loaded`, what the form was opened with, is saved. */
export interface MetricFilterEdit extends MetricFilterInput {
  loaded: MetricFilterInput;
}

export interface MetricFilterTestMatch {
  eventNumber: number;
  message: string;
  extractedValues: Record<string, string>;
}

export type DestinationType = 'Lambda' | 'Kinesis' | 'Firehose' | 'Other';

export interface SubscriptionFilter {
  name: string;
  logGroupName: string;
  filterPattern: string;
  destinationArn: string;
  destinationType: DestinationType;
  roleArn: string | null;
  distribution: string;
  applyOnTransformedLogs: boolean;
  creationTime: string | null;
}

export type RoleChoiceInput = { roleArn: string } | { newRoleName: string };

export type SubscriptionDestinationInput =
  | { type: 'lambda'; functionArn: string }
  | { type: 'kinesis' | 'firehose'; streamArn: string; role: RoleChoiceInput };

export interface CreateSubscriptionFilterInput {
  name: string;
  filterPattern: string;
  destination: SubscriptionDestinationInput;
  distribution?: 'ByLogStream' | 'Random';
}

/** Only what differs from `loaded`, what the dialog was opened with, is saved. */
export interface SubscriptionFilterEdit extends Omit<CreateSubscriptionFilterInput, 'name'> {
  loaded: Pick<SubscriptionFilter, 'filterPattern' | 'destinationArn' | 'roleArn' | 'distribution'>;
}

export const MANAGED_DATA_IDENTIFIERS = ['EmailAddress', 'IpAddress', 'CreditCardNumber'] as const;
export type ManagedDataIdentifier = (typeof MANAGED_DATA_IDENTIFIERS)[number];

export interface DataProtectionPolicy {
  dataIdentifiers: string[];
  auditLogGroupName: string | null;
  lastUpdatedTime: string | null;
  document: string;
}

export interface DataProtectionPolicyInput {
  dataIdentifiers: ManagedDataIdentifier[];
  auditLogGroupName: string | null;
}

/** `loaded` is what the dialog was opened with. */
export interface DataProtectionPolicyEdit {
  policy: DataProtectionPolicyInput;
  /** The document, null for no policy. */
  loaded: string | null;
}

export interface IndexPolicyEdit {
  fields: string[];
  loaded: string[];
}

export interface TransformerEdit {
  processors: TransformerProcessor[];
  loaded: TransformerProcessor[] | null;
}

export interface IndexPolicy {
  fields: string[];
  /** Fields with a type, such as facets. */
  typedFields: string[];
  source: string;
  lastUpdateTime: string | null;
}

export interface FieldIndex {
  name: string;
  type: string;
  category: string;
  firstEventTime: string | null;
  lastEventTime: string | null;
  lastScanTime: string | null;
}

export interface FieldIndexSettings {
  indexPolicy: IndexPolicy | null;
  fieldIndexes: FieldIndex[];
}

/** One processor: its name with its settings, as PutTransformer takes it. */
export type TransformerProcessor = Record<string, unknown>;

export interface Transformer {
  processors: TransformerProcessor[];
  creationTime: string | null;
  lastModifiedTime: string | null;
}

export interface TransformedEvent {
  eventNumber: number;
  message: string;
  transformedMessage: string;
}

export const EVALUATION_FREQUENCIES = [
  'ONE_MIN',
  'FIVE_MIN',
  'TEN_MIN',
  'FIFTEEN_MIN',
  'THIRTY_MIN',
  'ONE_HOUR',
] as const;
export type EvaluationFrequency = (typeof EVALUATION_FREQUENCIES)[number];

export interface AnomalyDetector {
  arn: string;
  name: string;
  logGroupNames: string[];
  evaluationFrequency: string | null;
  filterPattern: string;
  status: string;
  anomalyVisibilityTime: number | null;
  creationTime: string | null;
  lastModifiedTime: string | null;
}

export interface CreateAnomalyDetectorInput {
  name: string;
  logGroupName: string;
  evaluationFrequency: EvaluationFrequency;
  filterPattern?: string;
  anomalyVisibilityTime?: number;
}

export interface UpdateAnomalyDetectorInput {
  enabled: boolean;
  evaluationFrequency: EvaluationFrequency;
  filterPattern?: string;
  anomalyVisibilityTime?: number;
}

/** Only what differs from `loaded`, what the dialog was opened with, is saved. */
export interface AnomalyDetectorEdit extends UpdateAnomalyDetectorInput {
  loaded: UpdateAnomalyDetectorInput;
}

export interface Anomaly {
  id: string;
  detectorArn: string;
  pattern: string;
  priority: string | null;
  description: string;
  active: boolean;
  state: string;
  firstSeen: string | null;
  lastSeen: string | null;
  logGroupNames: string[];
}

export const RULE_FILTER_OPERATORS = [
  'In',
  'NotIn',
  'StartsWith',
  'GreaterThan',
  'LessThan',
  'EqualTo',
  'NotEqualTo',
  'IsPresent',
] as const;
export type RuleFilterOperator = (typeof RULE_FILTER_OPERATORS)[number];

export interface RuleFilter {
  match: string;
  operator: RuleFilterOperator;
  values: Array<string | number> | boolean;
}

export interface ContributorInsightsRuleInput {
  name: string;
  logGroupNames: string[];
  logFormat: 'JSON' | 'CLF';
  keys: string[];
  aggregateOn: 'Count' | 'Sum';
  valueField?: string;
  filters: RuleFilter[];
  enabled: boolean;
}

export type ContributorInsightsRuleSettings = Omit<ContributorInsightsRuleInput, 'name'>;

/** Only what differs from `loaded`, what the dialog was opened with, is saved. */
export interface ContributorInsightsRuleEdit extends ContributorInsightsRuleSettings {
  loaded: ContributorInsightsRuleSettings;
}

export interface ContributorInsightsRule extends Omit<ContributorInsightsRuleInput, 'valueField'> {
  valueField: string | null;
  definition: string;
}

export interface ContributorReport {
  keyLabels: string[];
  aggregateValue: number;
  uniqueContributors: number;
  /** Each contributor's value per report period, for the periods it has data in. */
  contributors: Array<{
    keys: string[];
    value: number;
    points: Array<{ timestamp: string; value: number }>;
  }>;
}

export interface LogGroupSettingsSummary {
  name: string;
  dataProtectionStatus: string | null;
  bearerTokenAuthentication: boolean;
  accountRetentionPolicy: string | null;
  subscriptionFilterCount: number | null;
  anomalyDetectorCount: number;
  contributorInsightsRuleCount: number;
  sensitiveDataCount: number | null;
}

export interface LogGroupSettingsDetail extends LogGroupSettingsSummary {
  hasTransformer: boolean;
  customFieldIndexCount: number;
  syslogIngestion: boolean;
}

export interface DataSourceSummary {
  name: string;
  type: string;
  format: string | null;
  logGroupCount: number;
}
