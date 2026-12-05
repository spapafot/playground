import type {
  AccountRecommendation,
  CertificateAuthority,
  DashboardSummary,
  EventSubscription,
  OperationsEvent,
  SnsTopic,
  SourceTypeCategories,
} from './operations-types';

const ACCOUNT = '000000000000';

export const API = {
  dashboard: '/api/rds/dashboard',
  events: '/api/rds/events',
  subscriptions: '/api/rds/event-subscriptions',
  snsTopics: '/api/rds/event-subscriptions/options/sns-topics',
  sourceTypes: '/api/rds/event-subscriptions/options/source-types',
  sources: (sourceType: string) =>
    `/api/rds/event-subscriptions/options/sources?sourceType=${sourceType}`,
  recommendations: '/api/rds/recommendations',
  certificates: '/api/rds/certificates',
  dbInstances: '/api/rds/db-instances',
};

export const TOPIC: SnsTopic = {
  arn: `arn:aws:sns:us-east-1:${ACCOUNT}:lc-rds-operations-topic`,
  name: 'lc-rds-operations-topic',
};

export const SOURCE_TYPES: SourceTypeCategories[] = [
  { sourceType: 'db-instance', categories: ['availability', 'backup', 'notification'] },
  { sourceType: 'db-cluster', categories: ['creation', 'failover'] },
];

export const DASHBOARD: DashboardSummary = {
  dbClusters: 1,
  dbInstances: 2,
  snapshots: 3,
  recentEvents: 4,
  quotas: [
    { name: 'DBInstances', used: 2, max: 40 },
    { name: 'EventSubscriptions', used: 0, max: 20 },
  ],
};

export function createSubscription(
  name: string,
  overrides: Partial<EventSubscription> = {},
): EventSubscription {
  return {
    name,
    arn: `arn:aws:rds:us-east-1:${ACCOUNT}:es:${name}`,
    snsTopicArn: TOPIC.arn,
    status: 'active',
    sourceType: 'db-instance',
    sourceIds: [],
    eventCategories: [],
    enabled: true,
    createdTime: '2026-11-21T07:30:28.074Z',
    ...overrides,
  };
}

export function createEvent(
  sourceId: string,
  message: string,
  date: string,
  overrides: Partial<OperationsEvent> = {},
): OperationsEvent {
  return {
    date,
    message,
    categories: [],
    sourceId,
    sourceType: 'db-instance',
    sourceExists: true,
    ...overrides,
  };
}

export function createAccountRecommendation(
  id: string,
  overrides: Partial<AccountRecommendation> = {},
): AccountRecommendation {
  return {
    id,
    typeId: 'deletion-protection-turned-off',
    severity: 'low',
    status: 'active',
    category: 'reliability',
    source: 'RDS',
    typeDetection: 'Deletion protection is turned off.',
    typeRecommendation: 'Turn on deletion protection.',
    detection: 'Deletion protection is turned off. DeletionProtection is false on <arn>.',
    recommendation: 'Turn on deletion protection.',
    reason: 'DeletionProtection is false on <arn>.',
    description: 'A resource with deletion protection turned on cannot be deleted.',
    impact: 'One delete call removes the resource.',
    resourceArn: `arn:aws:rds:us-east-1:${ACCOUNT}:db:lc-db`,
    resource: { kind: 'instance', id: 'lc-db' },
    createdTime: new Date().toISOString(),
    updatedTime: new Date().toISOString(),
    recommendedActions: [
      {
        title: 'Turn on deletion protection',
        description: 'Modify the resource with deletion protection turned on.',
        operation: 'ModifyDBInstance',
      },
    ],
    ...overrides,
  };
}

export const CERTIFICATES: CertificateAuthority[] = [
  {
    id: 'rds-ca-ecc384-g1',
    arn: 'arn:aws:rds:us-east-1::cert:rds-ca-ecc384-g1',
    type: 'CA',
    thumbprint: null,
    validFrom: '2021-05-24T22:06:59.000Z',
    validTill: '2121-05-24T23:06:59.000Z',
    customerOverride: false,
    customerOverrideValidTill: null,
    isDefaultForNewLaunches: false,
  },
  {
    id: 'rds-ca-rsa2048-g1',
    arn: 'arn:aws:rds:us-east-1::cert:rds-ca-rsa2048-g1',
    type: 'CA',
    thumbprint: null,
    validFrom: '2021-05-24T21:59:00.000Z',
    validTill: '2061-05-24T22:59:00.000Z',
    customerOverride: false,
    customerOverrideValidTill: null,
    isDefaultForNewLaunches: true,
  },
  {
    id: 'rds-ca-rsa4096-g1',
    arn: 'arn:aws:rds:us-east-1::cert:rds-ca-rsa4096-g1',
    type: 'CA',
    thumbprint: null,
    validFrom: '2021-05-24T22:03:20.000Z',
    validTill: '2121-05-24T23:03:20.000Z',
    customerOverride: false,
    customerOverrideValidTill: null,
    isDefaultForNewLaunches: false,
  },
];
