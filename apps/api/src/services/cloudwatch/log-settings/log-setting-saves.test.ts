import {
  CloudWatchClient,
  DescribeInsightRulesCommand,
  PutInsightRuleCommand,
} from '@aws-sdk/client-cloudwatch';
import {
  CloudWatchLogsClient,
  DescribeIndexPoliciesCommand,
  DescribeLogGroupsCommand,
  DescribeMetricFiltersCommand,
  DescribeSubscriptionFiltersCommand,
  GetDataProtectionPolicyCommand,
  GetLogAnomalyDetectorCommand,
  GetTransformerCommand,
  PutDataProtectionPolicyCommand,
  PutIndexPolicyCommand,
  PutMetricFilterCommand,
  PutSubscriptionFilterCommand,
  PutTransformerCommand,
  UpdateLogAnomalyDetectorCommand,
} from '@aws-sdk/client-cloudwatch-logs';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createAnomalyDetectorsService } from './anomaly-detectors-service.js';
import {
  type ContributorInsightsRuleSettings,
  createContributorInsightsService,
} from './contributor-insights-service.js';
import { createDataProtectionService } from './data-protection-service.js';
import { createFieldIndexesService } from './field-indexes-service.js';
import { createMetricFiltersService } from './metric-filters-service.js';
import { createSubscriptionFiltersService } from './subscription-filters-service.js';
import { GROUP_NAME, createTestClients, describedGroup } from './test-clients.js';
import { createTransformerService } from './transformer-service.js';

const CHANGED = { name: 'ChangedSinceOpened' };
const MANAGED = 'arn:aws:dataprotection::aws:data-identifier/';
const STREAM_ARN = 'arn:aws:kinesis:us-east-1:000000000000:stream/orders';
const ROLE_ARN = 'arn:aws:iam::000000000000:role/ship';

const logsMock = mockClient(CloudWatchLogsClient);
const cloudwatchMock = mockClient(CloudWatchClient);
const clients = createTestClients();

beforeEach(() => {
  logsMock.reset();
  cloudwatchMock.reset();
  logsMock.on(DescribeLogGroupsCommand).resolves({ logGroups: [describedGroup()] });
});

describe('data protection policy edit', () => {
  const service = createDataProtectionService(clients);

  function policyDocument(identifiers: string[], destination: object): string {
    return JSON.stringify({
      Name: 'my-policy',
      Description: 'Kept',
      Version: '2021-06-01',
      Configuration: { CustomDataIdentifier: [{ Name: 'EmployeeId', Regex: 'EID-[0-9]{9}' }] },
      Statement: [
        {
          Sid: 'audit',
          DataIdentifier: identifiers,
          Operation: { Audit: { FindingsDestination: destination } },
        },
        {
          Sid: 'redact',
          DataIdentifier: identifiers,
          Operation: { Deidentify: { MaskConfig: {} } },
        },
      ],
    });
  }
  const stored = policyDocument([`${MANAGED}EmailAddress`, `${MANAGED}Address`, 'EmployeeId'], {
    CloudWatchLogs: { LogGroup: '/audit' },
    S3: { Bucket: 'findings' },
    Firehose: { DeliveryStream: 'findings' },
  });

  beforeEach(() => {
    logsMock.on(GetDataProtectionPolicyCommand).resolves({ policyDocument: stored });
    logsMock.on(PutDataProtectionPolicyCommand).resolves({});
  });

  it('should keep the identifiers, destinations and texts that the form does not have', async () => {
    // Act
    await service.putPolicy(
      GROUP_NAME,
      { dataIdentifiers: ['IpAddress'], auditLogGroupName: null },
      stored,
    );

    // Assert
    const [put] = logsMock.commandCalls(PutDataProtectionPolicyCommand);
    expect(JSON.parse(put?.args[0].input.policyDocument ?? '')).toEqual(
      JSON.parse(
        policyDocument([`${MANAGED}Address`, 'EmployeeId', `${MANAGED}IpAddress`], {
          S3: { Bucket: 'findings' },
          Firehose: { DeliveryStream: 'findings' },
        }),
      ),
    );
  });

  it.each([
    ['changed', policyDocument(['EmployeeId'], {})],
    ['created', null],
  ])('should refuse a save when the policy was %s elsewhere', async (_change, loaded) => {
    const save = service.putPolicy(
      GROUP_NAME,
      { dataIdentifiers: ['IpAddress'], auditLogGroupName: null },
      loaded,
    );

    await expect(save).rejects.toMatchObject(CHANGED);
    expect(logsMock.commandCalls(PutDataProtectionPolicyCommand)).toHaveLength(0);
  });
});

describe('field index policy edit', () => {
  const service = createFieldIndexesService(clients);

  function storedPolicy(document: object, source: 'LOG_GROUP' | 'ACCOUNT' = 'LOG_GROUP') {
    logsMock
      .on(DescribeIndexPoliciesCommand)
      .resolves({ indexPolicies: [{ source, policyDocument: JSON.stringify(document) }] });
    logsMock.on(PutIndexPolicyCommand).resolves({});
  }
  function savedDocument(): unknown {
    const [put] = logsMock.commandCalls(PutIndexPolicyCommand);
    return JSON.parse(put?.args[0].input.policyDocument ?? '');
  }
  const FieldsV2 = { level: { type: 'FACET' } };

  it('should keep a field added elsewhere and the fields with a type', async () => {
    storedPolicy({ Fields: ['requestId', 'elsewhere'], FieldsV2 });

    await service.putIndexPolicy(GROUP_NAME, ['user'], ['requestId']);

    expect(savedDocument()).toEqual({ Fields: ['elsewhere', 'user'], FieldsV2 });
  });

  it('should leave the list out when only fields with a type remain', async () => {
    storedPolicy({ Fields: ['requestId'], FieldsV2 });

    await service.putIndexPolicy(GROUP_NAME, [], ['requestId']);

    expect(savedDocument()).toEqual({ FieldsV2 });
  });

  it('should refuse to remove the last field when the other one was removed elsewhere', async () => {
    storedPolicy({ Fields: ['requestId'] });

    const save = service.putIndexPolicy(GROUP_NAME, ['level'], ['requestId', 'level']);

    await expect(save).rejects.toMatchObject(CHANGED);
    expect(logsMock.commandCalls(PutIndexPolicyCommand)).toHaveLength(0);
  });

  it('should not copy the policy of the account into the one of the group', async () => {
    storedPolicy({ Fields: ['account'], FieldsV2 }, 'ACCOUNT');

    await service.putIndexPolicy(GROUP_NAME, ['user'], []);

    expect(savedDocument()).toEqual({ Fields: ['user'] });
  });
});

describe('transformer edit', () => {
  const service = createTransformerService(clients);
  const opened = [{ parseJSON: {} }];

  it('should refuse a save when the processors were changed elsewhere', async () => {
    // Arrange
    const changed = [...opened, { trimString: { withKeys: ['user'] } }];
    logsMock.on(GetTransformerCommand).resolves({ transformerConfig: changed });
    logsMock.on(PutTransformerCommand).resolves({});
    const typed = [{ parseJSON: { source: '@message' } }];

    // Act
    const refused = service.putTransformer(GROUP_NAME, typed, opened);

    // Assert
    await expect(refused).rejects.toMatchObject(CHANGED);
    expect(logsMock.commandCalls(PutTransformerCommand)).toHaveLength(0);
    await service.putTransformer(GROUP_NAME, typed, changed);
    expect(logsMock.commandCalls(PutTransformerCommand)).toHaveLength(1);
  });
});

describe('subscription filter edit', () => {
  const service = createSubscriptionFiltersService(clients);
  const loaded = {
    filterPattern: 'ERROR',
    destinationArn: STREAM_ARN,
    roleArn: ROLE_ARN,
    distribution: 'ByLogStream',
  };
  const stored = {
    filterName: 'ship',
    logGroupName: GROUP_NAME,
    filterPattern: 'ERROR',
    destinationArn: `${STREAM_ARN}-elsewhere`,
    roleArn: `${ROLE_ARN}-elsewhere`,
    distribution: 'Random' as const,
    applyOnTransformedLogs: true,
    fieldSelectionCriteria: '@aws.region = "us-east-1"',
    emitSystemFields: ['@aws.account'],
  };

  it('should save only the changed pattern', async () => {
    // Arrange
    logsMock
      .on(DescribeSubscriptionFiltersCommand)
      .resolves({ subscriptionFilters: [{ ...stored, creationTime: 1 }] });
    logsMock.on(PutSubscriptionFilterCommand).resolves({});

    // Act
    await service.updateSubscriptionFilter(
      GROUP_NAME,
      'ship',
      {
        filterPattern: 'WARN',
        destination: { type: 'kinesis', streamArn: STREAM_ARN, role: { roleArn: ROLE_ARN } },
        distribution: 'ByLogStream',
      },
      loaded,
    );

    // Assert
    const [put] = logsMock.commandCalls(PutSubscriptionFilterCommand);
    expect(put?.args[0].input).toEqual({ ...stored, filterPattern: 'WARN' });
  });

  it('should refuse another role when the stream was changed elsewhere', async () => {
    // Arrange
    logsMock.on(DescribeSubscriptionFiltersCommand).resolves({
      subscriptionFilters: [{ ...stored, roleArn: ROLE_ARN }],
    });

    // Act
    const save = service.updateSubscriptionFilter(
      GROUP_NAME,
      'ship',
      {
        filterPattern: 'ERROR',
        destination: {
          type: 'kinesis',
          streamArn: STREAM_ARN,
          role: { roleArn: `${ROLE_ARN}-mine` },
        },
      },
      loaded,
    );

    // Assert
    await expect(save).rejects.toMatchObject(CHANGED);
    expect(logsMock.commandCalls(PutSubscriptionFilterCommand)).toHaveLength(0);
  });
});

describe('metric filter edit', () => {
  const service = createMetricFiltersService(clients);
  const opened = {
    filterPattern: 'ERROR',
    metricNamespace: 'Orders',
    metricName: 'Errors',
    metricValue: '1',
    defaultValue: null,
    unit: null,
    dimensions: {},
  };

  function storedFilter(transformation: object = {}) {
    const filter = {
      filterName: 'errors',
      logGroupName: GROUP_NAME,
      filterPattern: 'ERROR',
      applyOnTransformedLogs: true,
      fieldSelectionCriteria: '@aws.region = "us-east-1"',
      emitSystemFieldDimensions: ['@aws.account'],
      metricTransformations: [
        { metricNamespace: 'Orders', metricName: 'Errors', metricValue: '1', ...transformation },
      ],
    };
    logsMock
      .on(DescribeMetricFiltersCommand)
      .resolves({ metricFilters: [{ ...filter, creationTime: 1 }] });
    logsMock.on(PutMetricFilterCommand).resolves({});
    return filter;
  }

  it('should save only the changed pattern', async () => {
    // Arrange
    const stored = storedFilter({ metricNamespace: 'Elsewhere', metricName: 'Failures' });

    // Act
    await service.updateMetricFilter(
      GROUP_NAME,
      'errors',
      { ...opened, filterPattern: 'WARN' },
      opened,
    );

    // Assert
    const [put] = logsMock.commandCalls(PutMetricFilterCommand);
    expect(put?.args[0].input).toEqual({ ...stored, filterPattern: 'WARN' });
  });

  it.each([
    {
      field: 'metric name',
      elsewhere: { metricNamespace: 'Shop' },
      edit: { metricName: 'Failures' },
    },
    {
      field: 'dimension',
      elsewhere: { dimensions: { Service: '$.service' } },
      edit: { dimensions: { Region: '$.region' } },
    },
    {
      field: 'pattern',
      elsewhere: { metricValue: '$.elsewhere' },
      edit: { filterPattern: '{ $.level = "ERROR" }' },
    },
  ])(
    'should refuse a $field that would take back the change made elsewhere',
    async ({ elsewhere, edit }) => {
      storedFilter(elsewhere);

      const save = service.updateMetricFilter(GROUP_NAME, 'errors', { ...opened, ...edit }, opened);

      await expect(save).rejects.toMatchObject(CHANGED);
      expect(logsMock.commandCalls(PutMetricFilterCommand)).toHaveLength(0);
    },
  );

  it('should refuse a default value when a dimension was added elsewhere', async () => {
    storedFilter({ dimensions: { Service: '$.service' } });

    const save = service.updateMetricFilter(
      GROUP_NAME,
      'errors',
      { ...opened, defaultValue: 0 },
      opened,
    );

    await expect(save).rejects.toMatchObject(CHANGED);
    expect(logsMock.commandCalls(PutMetricFilterCommand)).toHaveLength(0);
  });
});

describe('subscription filter distribution', () => {
  it('should refuse another distribution when the stream was changed elsewhere', async () => {
    // Arrange
    const loaded = {
      filterPattern: 'ERROR',
      destinationArn: STREAM_ARN,
      roleArn: ROLE_ARN,
      distribution: 'ByLogStream',
    };
    logsMock.on(DescribeSubscriptionFiltersCommand).resolves({
      subscriptionFilters: [
        {
          filterName: 'ship',
          logGroupName: GROUP_NAME,
          filterPattern: 'ERROR',
          destinationArn: `${STREAM_ARN}-elsewhere`,
          roleArn: ROLE_ARN,
          distribution: 'ByLogStream',
        },
      ],
    });

    // Act
    const save = createSubscriptionFiltersService(clients).updateSubscriptionFilter(
      GROUP_NAME,
      'ship',
      {
        filterPattern: 'ERROR',
        destination: { type: 'kinesis', streamArn: STREAM_ARN, role: { roleArn: ROLE_ARN } },
        distribution: 'Random',
      },
      loaded,
    );

    // Assert
    await expect(save).rejects.toMatchObject(CHANGED);
    expect(logsMock.commandCalls(PutSubscriptionFilterCommand)).toHaveLength(0);
  });
});

describe('anomaly detector edit', () => {
  const service = createAnomalyDetectorsService(clients);

  it('should say that the detector does not exist when it was deleted elsewhere', async () => {
    logsMock.on(GetLogAnomalyDetectorCommand).rejects(
      Object.assign(new Error('Anomaly detector arn:aws:logs:... was not found'), {
        name: 'ResourceNotFoundException',
      }),
    );

    const save = service.updateDetector('arn', { enabled: false }, { enabled: true });

    await expect(save).rejects.toMatchObject({ message: 'The anomaly detector does not exist.' });
    expect(logsMock.commandCalls(UpdateLogAnomalyDetectorCommand)).toHaveLength(0);
  });

  it('should save only the changed frequency and leave a paused detector paused', async () => {
    // Arrange
    logsMock.on(GetLogAnomalyDetectorCommand).resolves({
      anomalyDetectorStatus: 'PAUSED',
      evaluationFrequency: 'FIVE_MIN',
      filterPattern: 'elsewhere',
      anomalyVisibilityTime: 30,
    });
    logsMock.on(UpdateLogAnomalyDetectorCommand).resolves({});
    const opened = {
      enabled: true,
      evaluationFrequency: 'FIVE_MIN' as const,
      filterPattern: '',
      anomalyVisibilityTime: 7,
    };

    // Act
    await service.updateDetector('arn', { ...opened, evaluationFrequency: 'ONE_HOUR' }, opened);

    // Assert
    const [update] = logsMock.commandCalls(UpdateLogAnomalyDetectorCommand);
    expect(update?.args[0].input).toEqual({
      anomalyDetectorArn: 'arn',
      enabled: false,
      evaluationFrequency: 'ONE_HOUR',
      filterPattern: 'elsewhere',
      anomalyVisibilityTime: 30,
    });
  });
});

describe('Contributor Insights rule edit', () => {
  const service = createContributorInsightsService(clients);
  const opened: ContributorInsightsRuleSettings = {
    logGroupNames: [GROUP_NAME],
    logFormat: 'CLF',
    keys: ['Ip'],
    aggregateOn: 'Sum',
    valueField: 'Bytes',
    filters: [{ match: 'Ip', operator: 'StartsWith', values: ['1.'] }],
    enabled: true,
  };
  const stored = {
    Schema: { Name: 'CloudWatchLogRule', Version: 1 },
    LogGroupNames: [GROUP_NAME, '/elsewhere'],
    LogGroupARNs: ['arn:aws:logs:us-east-1:111122223333:log-group:/other'],
    LogFormat: 'CLF',
    Fields: { 4: 'Ip', 6: 'Bytes' },
    Contribution: {
      Keys: ['Ip'],
      ValueOf: 'Bytes',
      Filters: [
        { Match: 'Ip', StartsWith: ['1.'] },
        { Match: 'Ip', FutureOperator: ['x'] },
      ],
    },
    AggregateOn: 'Sum',
  };

  beforeEach(() => {
    cloudwatchMock.on(DescribeInsightRulesCommand).resolves({
      InsightRules: [
        {
          Name: 'top',
          State: 'DISABLED',
          Schema: 'CloudWatchLogRule/1',
          Definition: JSON.stringify(stored),
          ApplyOnTransformedLogs: true,
        },
      ],
    });
    cloudwatchMock.on(PutInsightRuleCommand).resolves({});
  });

  async function save(changes: Partial<ContributorInsightsRuleSettings>) {
    await service.updateRule('top', { ...opened, ...changes }, opened);
    const input = cloudwatchMock.commandCalls(PutInsightRuleCommand)[0]?.args[0].input;
    return { ...input, RuleDefinition: JSON.parse(input?.RuleDefinition ?? '') as unknown };
  }

  it('should save only the added key and leave a disabled rule disabled', async () => {
    expect(await save({ keys: ['Ip', 'User'] })).toEqual({
      RuleName: 'top',
      RuleState: 'DISABLED',
      ApplyOnTransformedLogs: true,
      RuleDefinition: {
        ...stored,
        Contribution: { ...stored.Contribution, Keys: ['Ip', 'User'] },
      },
    });
  });

  it('should keep a filter that it cannot read when the user replaces another one', async () => {
    const { RuleDefinition } = await save({
      filters: [{ match: 'Bytes', operator: 'GreaterThan', values: [1] }],
    });

    expect(RuleDefinition).toEqual({
      ...stored,
      Contribution: {
        ...stored.Contribution,
        Filters: [
          { Match: 'Ip', FutureOperator: ['x'] },
          { Match: 'Bytes', GreaterThan: 1 },
        ],
      },
    });
  });

  it.each<[string, Partial<ContributorInsightsRuleSettings>]>([
    ['the same filter', { filters: [{ match: 'Ip', operator: 'StartsWith', values: ['3.'] }] }],
    ['a key', { keys: ['Ip', 'User'] }],
  ])('should refuse %s when the filters were changed elsewhere', async (_label, changes) => {
    const loaded: ContributorInsightsRuleSettings = {
      ...opened,
      filters: [{ match: 'Ip', operator: 'StartsWith', values: ['2.'] }],
    };

    const update = service.updateRule('top', { ...loaded, ...changes }, loaded);

    await expect(update).rejects.toMatchObject(CHANGED);
    expect(cloudwatchMock.commandCalls(PutInsightRuleCommand)).toHaveLength(0);
  });

  it('should drop the summed field when the rule now counts', async () => {
    const { RuleDefinition } = await save({ aggregateOn: 'Count', valueField: undefined });

    expect(RuleDefinition).toEqual({
      ...stored,
      Contribution: { Keys: ['Ip'], Filters: stored.Contribution.Filters },
      AggregateOn: 'Count',
    });
  });

  it('should refuse to count when the summed field was changed elsewhere', async () => {
    const loaded = { ...opened, valueField: 'Size' };

    const update = service.updateRule(
      'top',
      { ...loaded, aggregateOn: 'Count', valueField: undefined },
      loaded,
    );

    await expect(update).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
    expect(cloudwatchMock.commandCalls(PutInsightRuleCommand)).toHaveLength(0);
  });
});
