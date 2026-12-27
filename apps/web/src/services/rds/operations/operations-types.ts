/**
 * The shapes the operations area's routes answer (apps/api/src/services/rds/operations).
 * Dates are ISO strings; a missing value is null.
 */

export interface AccountQuota {
  /** The API's name, for example "DBInstances". */
  name: string;
  used: number | null;
  max: number | null;
}

export interface DashboardSummary {
  dbClusters: number;
  dbInstances: number;
  /** DB snapshots and DB cluster snapshots. */
  snapshots: number;
  /** Events of the last 24 hours. */
  recentEvents: number;
  quotas: AccountQuota[];
}

export interface OperationsEvent {
  date: string | null;
  message: string;
  categories: string[];
  sourceId: string | null;
  sourceType: string | null;
  /** Whether the source still exists; a deleted database keeps its events. */
  sourceExists: boolean;
}

/** The event source types Playground offers, in the subscription form's order. */
export const SUBSCRIPTION_SOURCE_TYPES = [
  'db-instance',
  'db-cluster',
  'db-snapshot',
  'db-cluster-snapshot',
  'db-parameter-group',
  'db-proxy',
  'zero-etl',
] as const;
export type SubscriptionSourceType = (typeof SUBSCRIPTION_SOURCE_TYPES)[number];

export interface EventSubscription {
  name: string;
  arn: string;
  snsTopicArn: string;
  status: string;
  /** Null for a subscription to every source type. */
  sourceType: string | null;
  /** Empty for every source of the type. */
  sourceIds: string[];
  /** Empty for every category. */
  eventCategories: string[];
  enabled: boolean;
  createdTime: string | null;
}

/** What the create and edit forms send; empty lists mean "all". */
export interface EventSubscriptionInput {
  snsTopicArn: string;
  sourceType: SubscriptionSourceType;
  sourceIds: string[];
  eventCategories: string[];
  enabled: boolean;
}

/** Only the changed settings; another source type goes with its sources and categories. */
export interface ModifyEventSubscriptionInput extends Partial<EventSubscriptionInput> {
  /** What the form was opened with. The API refuses to mix it with a newer selection. */
  loaded: Pick<EventSubscription, 'sourceType' | 'sourceIds' | 'eventCategories'>;
}

export interface NewEventSubscriptionInput extends EventSubscriptionInput {
  name: string;
}

export interface SnsTopic {
  arn: string;
  name: string;
}

export interface SourceTypeCategories {
  sourceType: SubscriptionSourceType;
  categories: string[];
}

export interface RecommendedAction {
  title: string | null;
  description: string | null;
  operation: string | null;
}

export interface AccountRecommendation {
  id: string;
  typeId: string | null;
  /** high, medium, low or informational. */
  severity: string | null;
  /** active, dismissed, pending or resolved. */
  status: string | null;
  category: string | null;
  source: string | null;
  typeDetection: string | null;
  typeRecommendation: string | null;
  detection: string | null;
  recommendation: string | null;
  reason: string | null;
  description: string | null;
  impact: string | null;
  resourceArn: string | null;
  resource: { kind: 'instance' | 'cluster'; id: string } | null;
  createdTime: string | null;
  updatedTime: string | null;
  recommendedActions: RecommendedAction[];
}

export interface CertificateAuthority {
  id: string;
  arn: string;
  type: string | null;
  thumbprint: string | null;
  validFrom: string | null;
  validTill: string | null;
  /** Whether ModifyCertificates made this CA the default for new DB instances. */
  customerOverride: boolean;
  customerOverrideValidTill: string | null;
  isDefaultForNewLaunches: boolean;
}
