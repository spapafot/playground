import {
  AddSourceIdentifierToSubscriptionCommand,
  CreateEventSubscriptionCommand,
  DeleteEventSubscriptionCommand,
  DescribeAccountAttributesCommand,
  DescribeCertificatesCommand,
  DescribeDBClustersCommand,
  DescribeDBClusterSnapshotsCommand,
  DescribeDBInstancesCommand,
  DescribeDBParameterGroupsCommand,
  DescribeDBRecommendationsCommand,
  DescribeDBSnapshotsCommand,
  DescribeEventCategoriesCommand,
  DescribeEventsCommand,
  DescribeEventSubscriptionsCommand,
  type EventSubscription,
  ModifyCertificatesCommand,
  ModifyDBInstanceCommand,
  ModifyEventSubscriptionCommand,
  RDSClient,
  RemoveSourceIdentifierFromSubscriptionCommand,
} from '@aws-sdk/client-rds';
import { ListTopicsCommand, SNSClient } from '@aws-sdk/client-sns';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestRdsContext, rdsFault, withApiErrors } from '../rds-test-context.js';
import { createOperationsRoutes } from './routes.js';

const rdsMock = mockClient(RDSClient);
const snsMock = mockClient(SNSClient);
const ACCOUNT = '000000000000';
const TOPIC_ARN = `arn:aws:sns:us-east-1:${ACCOUNT}:lc-rds-operations-topic`;
const SUBSCRIPTION_NAME = 'lc-rds-operations-sub';

function routes() {
  return withApiErrors(createOperationsRoutes(createTestRdsContext()));
}

function subscription(overrides: Partial<EventSubscription> = {}): EventSubscription {
  return {
    CustSubscriptionId: SUBSCRIPTION_NAME,
    EventSubscriptionArn: `arn:aws:rds:us-east-1:${ACCOUNT}:es:${SUBSCRIPTION_NAME}`,
    SnsTopicArn: TOPIC_ARN,
    Status: 'active',
    SubscriptionCreationTime: '2026-11-21 07:30:28.074',
    SourceType: 'db-instance',
    SourceIdsList: [],
    EventCategoriesList: [],
    Enabled: true,
    ...overrides,
  };
}

const validInput = {
  snsTopicArn: TOPIC_ARN,
  sourceType: 'db-instance',
  sourceIds: [],
  eventCategories: [],
  enabled: true,
};

describe('RDS operations routes', () => {
  beforeEach(() => {
    rdsMock.reset();
    snsMock.reset();
  });

  describe('GET /dashboard', () => {
    it('should count databases, both kinds of snapshot and the last day of events', async () => {
      // Arrange
      rdsMock.on(DescribeDBInstancesCommand).resolves({
        DBInstances: [{ DBInstanceIdentifier: 'lc-one' }, { DBInstanceIdentifier: 'lc-two' }],
      });
      rdsMock.on(DescribeDBClustersCommand).resolves({
        DBClusters: [{ DBClusterIdentifier: 'lc-cluster' }],
      });
      rdsMock.on(DescribeDBSnapshotsCommand).resolves({
        DBSnapshots: [{ DBSnapshotIdentifier: 'lc-snap' }],
      });
      rdsMock.on(DescribeDBClusterSnapshotsCommand).resolves({
        DBClusterSnapshots: [{ DBClusterSnapshotIdentifier: 'lc-cluster-snap' }],
      });
      rdsMock.on(DescribeEventsCommand).resolves({
        Events: [{ Message: 'DB instance created' }, { Message: 'DB cluster created' }],
      });
      rdsMock.on(DescribeAccountAttributesCommand).resolves({
        AccountQuotas: [{ AccountQuotaName: 'DBInstances', Used: 2, Max: 40 }],
      });

      // Act
      const response = await callRoute(routes(), '/dashboard');

      // Assert
      expect(response.status).toBe(200);
      expect(response.body?.dashboard).toEqual({
        dbClusters: 1,
        dbInstances: 2,
        snapshots: 2,
        recentEvents: 2,
        quotas: [{ name: 'DBInstances', used: 2, max: 40 }],
      });
      expect(rdsMock.commandCalls(DescribeEventsCommand)[0]?.args[0].input).toMatchObject({
        Duration: 1440,
      });
    });
  });

  describe('GET /events', () => {
    it('should list the newest first and tell which sources still exist', async () => {
      // Arrange
      rdsMock.on(DescribeEventsCommand).resolves({
        Events: [
          {
            SourceIdentifier: 'lc-gone',
            SourceType: 'db-instance',
            Message: 'DB instance deleted',
            EventCategories: ['deletion'],
            Date: new Date('2026-11-21T07:00:00Z'),
          },
          {
            SourceIdentifier: 'lc-live',
            SourceType: 'db-instance',
            Message: 'DB instance created',
            EventCategories: ['creation'],
            Date: new Date('2026-11-21T08:00:00Z'),
          },
        ],
      });
      rdsMock.on(DescribeDBInstancesCommand).resolves({
        DBInstances: [{ DBInstanceIdentifier: 'lc-live' }],
      });

      // Act
      const response = await callRoute(routes(), '/events');

      // Assert
      expect(response.body?.events).toEqual([
        {
          date: '2026-11-21T08:00:00.000Z',
          message: 'DB instance created',
          categories: ['creation'],
          sourceId: 'lc-live',
          sourceType: 'db-instance',
          sourceExists: true,
        },
        expect.objectContaining({ sourceId: 'lc-gone', sourceExists: false }),
      ]);
    });
  });

  describe('event subscriptions', () => {
    it('should list subscriptions with the creation time as an ISO date', async () => {
      rdsMock
        .on(DescribeEventSubscriptionsCommand)
        .resolves({ EventSubscriptionsList: [subscription()] });

      const response = await callRoute(routes(), '/event-subscriptions');

      expect(response.body?.subscriptions).toEqual([
        {
          name: SUBSCRIPTION_NAME,
          arn: `arn:aws:rds:us-east-1:${ACCOUNT}:es:${SUBSCRIPTION_NAME}`,
          snsTopicArn: TOPIC_ARN,
          status: 'active',
          sourceType: 'db-instance',
          sourceIds: [],
          eventCategories: [],
          enabled: true,
          createdTime: '2026-11-21T07:30:28.074Z',
        },
      ]);
    });

    it('should answer 404 for a missing subscription', async () => {
      rdsMock
        .on(DescribeEventSubscriptionsCommand)
        .rejects(rdsFault('SubscriptionNotFoundFault', 404, 'Event Subscription nope not found.'));

      const response = await callRoute(routes(), '/event-subscriptions/nope');

      expect(response.status).toBe(404);
    });

    it('should create a subscription to every source and category without empty lists', async () => {
      // Arrange
      rdsMock.on(CreateEventSubscriptionCommand).resolves({ EventSubscription: subscription() });

      // Act
      const response = await callRoute(routes(), '/event-subscriptions', 'POST', {
        ...validInput,
        name: SUBSCRIPTION_NAME,
      });

      // Assert
      expect(response.status).toBe(201);
      expect(rdsMock.commandCalls(CreateEventSubscriptionCommand)[0]?.args[0].input).toEqual({
        SubscriptionName: SUBSCRIPTION_NAME,
        SnsTopicArn: TOPIC_ARN,
        SourceType: 'db-instance',
        SourceIds: undefined,
        EventCategories: undefined,
        Enabled: true,
      });
    });

    it('should refuse a name with spaces and a source the emulator cannot name', async () => {
      const badName = await callRoute(routes(), '/event-subscriptions', 'POST', {
        ...validInput,
        name: 'has spaces',
      });
      const badSource = await callRoute(routes(), '/event-subscriptions', 'POST', {
        ...validInput,
        name: SUBSCRIPTION_NAME,
        sourceType: 'db-parameter-group',
        sourceIds: ['default.postgres16'],
      });

      expect(badName.status).toBe(400);
      expect(badSource.status).toBe(400);
      expect(rdsMock.commandCalls(CreateEventSubscriptionCommand)).toHaveLength(0);
    });

    describe('PATCH /event-subscriptions/:name', () => {
      const path = `/event-subscriptions/${SUBSCRIPTION_NAME}`;

      /** A stand-in for RDS: the calls change the subscription that the next read answers. */
      function mockStoredSubscription(overrides: Partial<EventSubscription>): EventSubscription {
        const stored = subscription(overrides);
        rdsMock
          .on(DescribeEventSubscriptionsCommand)
          .callsFake(() => ({ EventSubscriptionsList: [{ ...stored }] }));
        rdsMock.on(ModifyEventSubscriptionCommand).callsFake((input) => {
          stored.SnsTopicArn = input.SnsTopicArn;
          stored.SourceType = input.SourceType;
          stored.EventCategoriesList = input.EventCategories;
          stored.Enabled = input.Enabled;
          return {};
        });
        rdsMock.on(RemoveSourceIdentifierFromSubscriptionCommand).callsFake((input) => {
          stored.SourceIdsList = stored.SourceIdsList?.filter(
            (sourceId) => sourceId !== input.SourceIdentifier,
          );
          return {};
        });
        rdsMock.on(AddSourceIdentifierToSubscriptionCommand).callsFake((input) => {
          stored.SourceIdsList = [...(stored.SourceIdsList ?? []), input.SourceIdentifier];
          return {};
        });
        return stored;
      }

      it('should keep what changed elsewhere and send the source type every time', async () => {
        // Arrange: the topic and one source changed after the form was opened
        const stored = mockStoredSubscription({
          SnsTopicArn: `${TOPIC_ARN}-new`,
          SourceIdsList: ['lc-a', 'lc-b', 'lc-elsewhere'],
          EventCategoriesList: ['backup'],
        });

        // Act
        const response = await callRoute(routes(), path, 'PATCH', {
          sourceIds: ['lc-b', 'lc-c'],
          enabled: false,
          loaded: {
            sourceType: 'db-instance',
            sourceIds: ['lc-a', 'lc-b'],
            eventCategories: ['backup'],
          },
        });

        // Assert
        expect(response.status).toBe(200);
        expect(rdsMock.commandCalls(ModifyEventSubscriptionCommand)[0]?.args[0].input).toEqual({
          SubscriptionName: SUBSCRIPTION_NAME,
          SnsTopicArn: `${TOPIC_ARN}-new`,
          SourceType: 'db-instance',
          EventCategories: ['backup'],
          Enabled: false,
        });
        expect(stored.SourceIdsList).toEqual(['lc-b', 'lc-elsewhere', 'lc-c']);
      });

      it('should replace every source id when the source type changes', async () => {
        const stored = mockStoredSubscription({ SourceIdsList: ['lc-same'] });

        await callRoute(routes(), path, 'PATCH', {
          sourceType: 'db-cluster',
          sourceIds: ['lc-same'],
          eventCategories: [],
          loaded: { sourceType: 'db-instance', sourceIds: ['lc-same'], eventCategories: [] },
        });

        expect(rdsMock.commandCalls(RemoveSourceIdentifierFromSubscriptionCommand)).toHaveLength(1);
        expect(rdsMock.commandCalls(AddSourceIdentifierToSubscriptionCommand)).toHaveLength(1);
        expect(stored).toMatchObject({ SourceType: 'db-cluster', SourceIdsList: ['lc-same'] });
      });

      it.each([
        {
          change: 'another source type',
          stored: { SourceType: 'db-cluster', SourceIdsList: ['lc-apg'] },
          edit: { sourceIds: ['lc-a', 'lc-b'] },
        },
        {
          change: 'all sources',
          stored: { SourceIdsList: [] },
          edit: { sourceIds: ['lc-a', 'lc-b'] },
        },
        {
          change: 'other sources, and the user chose all of them',
          stored: { SourceIdsList: ['lc-a', 'lc-c'] },
          edit: { sourceIds: [] },
        },
        {
          change: 'other categories, and the user chose another source type',
          stored: { SourceIdsList: ['lc-a'], EventCategoriesList: ['backup'] },
          edit: { sourceType: 'db-cluster', sourceIds: [], eventCategories: [] },
        },
      ])('should answer 409 when it changed to $change', async ({ stored, edit }) => {
        mockStoredSubscription(stored);

        const response = await callRoute(routes(), path, 'PATCH', {
          ...edit,
          loaded: { sourceType: 'db-instance', sourceIds: ['lc-a'], eventCategories: [] },
        });

        expect(response.status).toBe(409);
        expect(response.body?.error).toMatchObject({ code: 'ChangedSinceOpened' });
        expect(rdsMock.commandCalls(ModifyEventSubscriptionCommand)).toHaveLength(0);
      });

      it('should put the subscription back when a source cannot be added', async () => {
        const stored = mockStoredSubscription({ SourceIdsList: ['lc-a'] });
        rdsMock
          .on(AddSourceIdentifierToSubscriptionCommand, { SourceIdentifier: 'lc-gone' })
          .rejects(rdsFault('SourceNotFoundFault', 404, 'Source lc-gone not found.'));

        const response = await callRoute(routes(), path, 'PATCH', {
          sourceIds: ['lc-gone'],
          enabled: false,
          loaded: { sourceType: 'db-instance', sourceIds: ['lc-a'], eventCategories: [] },
        });

        expect(response.status).toBe(404);
        expect(stored).toMatchObject({ Enabled: true, SourceIdsList: ['lc-a'] });
      });

      it('should change the topic of a subscription without a source type', async () => {
        mockStoredSubscription({ SourceType: undefined });

        const response = await callRoute(routes(), path, 'PATCH', { enabled: false });

        expect(response.status).toBe(200);
        expect(
          rdsMock.commandCalls(ModifyEventSubscriptionCommand)[0]?.args[0].input,
        ).toMatchObject({ SourceType: undefined, EventCategories: undefined, Enabled: false });
      });
    });

    it('should delete a subscription', async () => {
      rdsMock.on(DeleteEventSubscriptionCommand).resolves({});

      const response = await callRoute(
        routes(),
        `/event-subscriptions/${SUBSCRIPTION_NAME}`,
        'DELETE',
      );

      expect(response.status).toBe(204);
      expect(
        rdsMock.commandCalls(DeleteEventSubscriptionCommand)[0]?.args[0].input.SubscriptionName,
      ).toBe(SUBSCRIPTION_NAME);
    });
  });

  describe('event subscription options', () => {
    it('should list the SNS topics by name', async () => {
      snsMock.on(ListTopicsCommand).resolves({
        Topics: [
          { TopicArn: `arn:aws:sns:us-east-1:${ACCOUNT}:zeta` },
          { TopicArn: `arn:aws:sns:us-east-1:${ACCOUNT}:alpha` },
        ],
      });

      const response = await callRoute(routes(), '/event-subscriptions/options/sns-topics');

      expect(response.body?.topics).toEqual([
        { arn: `arn:aws:sns:us-east-1:${ACCOUNT}:alpha`, name: 'alpha' },
        { arn: `arn:aws:sns:us-east-1:${ACCOUNT}:zeta`, name: 'zeta' },
      ]);
    });

    it('should offer only the source types Playground has pages for, in form order', async () => {
      rdsMock.on(DescribeEventCategoriesCommand).resolves({
        EventCategoriesMapList: [
          { SourceType: 'db-snapshot', EventCategories: ['creation'] },
          { SourceType: 'db-security-group', EventCategories: ['failure'] },
          { SourceType: 'db-instance', EventCategories: ['availability', 'backup'] },
        ],
      });

      const response = await callRoute(routes(), '/event-subscriptions/options/source-types');

      expect(response.body?.sourceTypes).toEqual([
        { sourceType: 'db-instance', categories: ['availability', 'backup'] },
        { sourceType: 'db-snapshot', categories: ['creation'] },
      ]);
    });

    it('should leave out sources whose names the emulator refuses', async () => {
      rdsMock.on(DescribeDBParameterGroupsCommand).resolves({
        DBParameterGroups: [
          { DBParameterGroupName: 'lc-custom' },
          { DBParameterGroupName: 'default.postgres16' },
        ],
      });

      const response = await callRoute(
        routes(),
        '/event-subscriptions/options/sources?sourceType=db-parameter-group',
      );

      expect(response.body?.sources).toEqual(['lc-custom']);
    });

    it('should refuse a source type Playground does not offer', async () => {
      const response = await callRoute(
        routes(),
        '/event-subscriptions/options/sources?sourceType=db-security-group',
      );

      expect(response.status).toBe(400);
    });
  });

  describe('GET /recommendations', () => {
    it('should name the instance or cluster each recommendation is about', async () => {
      rdsMock.on(DescribeDBRecommendationsCommand).resolves({
        DBRecommendations: [
          {
            RecommendationId: 'rec-1',
            TypeId: 'deletion-protection-turned-off',
            Severity: 'low',
            ResourceArn: `arn:aws:rds:us-east-1:${ACCOUNT}:cluster:lc-cluster`,
            Detection: 'Deletion protection is turned off. DeletionProtection is false on ...',
            TypeDetection: 'Deletion protection is turned off.',
            RecommendedActions: [{ Title: 'Turn on deletion protection', Operation: 'X' }],
          },
          { RecommendationId: 'rec-2', ResourceArn: `arn:aws:rds:us-east-1:${ACCOUNT}:db:lc-db` },
        ],
      });

      const response = await callRoute(routes(), '/recommendations');

      const [cluster, instance] = response.body?.recommendations as Record<string, unknown>[];
      expect(cluster).toMatchObject({
        typeDetection: 'Deletion protection is turned off.',
        resource: { kind: 'cluster', id: 'lc-cluster' },
        recommendedActions: [
          { title: 'Turn on deletion protection', description: null, operation: 'X' },
        ],
      });
      expect(instance).toMatchObject({ resource: { kind: 'instance', id: 'lc-db' } });
    });
  });

  describe('certificates', () => {
    it('should mark the default certificate authority for new DB instances', async () => {
      rdsMock.on(DescribeCertificatesCommand).resolves({
        DefaultCertificateForNewLaunches: 'rds-ca-rsa2048-g1',
        Certificates: [
          {
            CertificateIdentifier: 'rds-ca-rsa2048-g1',
            ValidTill: new Date('2061-05-24T22:59:00Z'),
          },
          { CertificateIdentifier: 'rds-ca-ecc384-g1', CustomerOverride: false },
        ],
      });

      const response = await callRoute(routes(), '/certificates');

      expect(response.body?.certificates).toEqual([
        expect.objectContaining({
          id: 'rds-ca-rsa2048-g1',
          validTill: '2061-05-24T22:59:00.000Z',
          isDefaultForNewLaunches: true,
        }),
        expect.objectContaining({ id: 'rds-ca-ecc384-g1', isDefaultForNewLaunches: false }),
      ]);
    });

    it('should override and restore the default for new DB instances', async () => {
      rdsMock.on(ModifyCertificatesCommand).resolves({});

      const set = await callRoute(routes(), '/certificates/default', 'PUT', {
        certificateId: 'rds-ca-ecc384-g1',
      });
      const removed = await callRoute(routes(), '/certificates/default', 'DELETE');

      expect([set.status, removed.status]).toEqual([204, 204]);
      expect(
        rdsMock.commandCalls(ModifyCertificatesCommand).map((call) => call.args[0].input),
      ).toEqual([{ CertificateIdentifier: 'rds-ca-ecc384-g1' }, { RemoveCustomerOverride: true }]);
    });

    it('should rotate a DB instance certificate at the next maintenance window', async () => {
      rdsMock.on(ModifyDBInstanceCommand).resolves({});

      const response = await callRoute(routes(), '/certificates/db-instances/lc-db', 'POST', {
        certificateId: 'rds-ca-rsa4096-g1',
        applyImmediately: false,
      });

      expect(response.status).toBe(204);
      expect(rdsMock.commandCalls(ModifyDBInstanceCommand)[0]?.args[0].input).toEqual({
        DBInstanceIdentifier: 'lc-db',
        CACertificateIdentifier: 'rds-ca-rsa4096-g1',
        ApplyImmediately: false,
      });
    });

    it('should answer 404 for a missing DB instance', async () => {
      rdsMock
        .on(ModifyDBInstanceCommand)
        .rejects(rdsFault('DBInstanceNotFoundFault', 404, 'DBInstance lc-nope not found.'));

      const response = await callRoute(routes(), '/certificates/db-instances/lc-nope', 'POST', {
        certificateId: 'rds-ca-rsa4096-g1',
        applyImmediately: true,
      });

      expect(response.status).toBe(404);
    });
  });
});
