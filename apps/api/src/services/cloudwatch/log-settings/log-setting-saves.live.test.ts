import {
  CloudWatchClient,
  DeleteInsightRulesCommand,
  DescribeInsightRulesCommand,
  PutInsightRuleCommand,
} from '@aws-sdk/client-cloudwatch';
import {
  CloudWatchLogsClient,
  CreateLogAnomalyDetectorCommand,
  CreateLogGroupCommand,
  DeleteLogAnomalyDetectorCommand,
  DeleteLogGroupCommand,
  DescribeIndexPoliciesCommand,
  DescribeMetricFiltersCommand,
  DescribeSubscriptionFiltersCommand,
  GetDataProtectionPolicyCommand,
  GetLogAnomalyDetectorCommand,
  PutDataProtectionPolicyCommand,
  PutIndexPolicyCommand,
  PutMetricFilterCommand,
  PutSubscriptionFilterCommand,
  PutTransformerCommand,
} from '@aws-sdk/client-cloudwatch-logs';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import { createLiveLambdaHelpers, LAMBDA_LIVE_TEST_TIMEOUT_MS } from '../../../test/live-lambda.js';

const HTTP_CONFLICT = 409;
const MANAGED = 'arn:aws:dataprotection::aws:data-identifier/';
const ACCOUNT = '000000000000';

const app = liveApp();
const lambda = createLiveLambdaHelpers(app);
const config = loadConfig();
const clients = new ClientFactory(config, new EmulatorConnection(config));
const logs = clients.provider('log-setting-saves', (base) => new CloudWatchLogsClient(base));
const cloudwatch = clients.provider('log-setting-saves-cw', (base) => new CloudWatchClient(base));

const group = `/lc-eve/${uniqueName('saves')}`;
const groupPath = `/log-groups/${encodeURIComponent(group)}`;
const ruleName = uniqueName('lc-eve-rule');
const ruleNames = [ruleName];

async function call(path: string, method = 'GET', body?: unknown) {
  const response = await app.request(`/api/cloudwatch${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, body: (text ? JSON.parse(text) : null) as never };
}

async function saved(path: string, body: unknown): Promise<void> {
  const response = await call(path, 'PUT', body);
  expect(response.status, JSON.stringify(response.body)).toBeLessThan(300);
}

describeLive('Log setting saves against the emulator', () => {
  let detectorArn: string | undefined;
  let functionName: string | undefined;

  beforeAll(async () => {
    await logs().send(new CreateLogGroupCommand({ logGroupName: group }));
  });

  afterAll(async () => {
    if (detectorArn) {
      await logs().send(new DeleteLogAnomalyDetectorCommand({ anomalyDetectorArn: detectorArn }));
    }
    await cloudwatch().send(new DeleteInsightRulesCommand({ RuleNames: ruleNames }));
    await logs().send(new DeleteLogGroupCommand({ logGroupName: group }));
    if (functionName) await lambda.deleteLoggingFunction(functionName);
  }, LAMBDA_LIVE_TEST_TIMEOUT_MS);

  it('should keep the parts of a data protection policy that the form does not have', async () => {
    // Arrange
    const policy = {
      Name: 'my-policy',
      Description: 'Kept',
      Version: '2021-06-01',
      Configuration: { CustomDataIdentifier: [{ Name: 'EmployeeId', Regex: 'EID-[0-9]{9}' }] },
      Statement: [
        {
          Sid: 'audit',
          DataIdentifier: [`${MANAGED}EmailAddress`, 'EmployeeId'],
          Operation: { Audit: { FindingsDestination: { S3: { Bucket: 'lc-eve-findings' } } } },
        },
        {
          Sid: 'redact',
          DataIdentifier: [`${MANAGED}EmailAddress`, 'EmployeeId'],
          Operation: { Deidentify: { MaskConfig: {} } },
        },
      ],
    };
    await logs().send(
      new PutDataProtectionPolicyCommand({
        logGroupIdentifier: group,
        policyDocument: JSON.stringify(policy),
      }),
    );
    const path = `${groupPath}/data-protection-policy`;
    const edit = { dataIdentifiers: ['EmailAddress', 'IpAddress'], loaded: JSON.stringify(policy) };

    // Act
    await saved(path, edit);
    const outdated = await call(path, 'PUT', edit);

    // Assert
    const stored = await logs().send(
      new GetDataProtectionPolicyCommand({ logGroupIdentifier: group }),
    );
    const DataIdentifier = [`${MANAGED}EmailAddress`, 'EmployeeId', `${MANAGED}IpAddress`];
    expect(JSON.parse(stored.policyDocument ?? '')).toEqual({
      ...policy,
      Statement: policy.Statement.map((statement) => ({ ...statement, DataIdentifier })),
    });
    expect(outdated.status).toBe(HTTP_CONFLICT);
  });

  it('should keep the index fields added elsewhere and the ones with a type', async () => {
    // Arrange
    const FieldsV2 = { level: { type: 'FACET' } };
    await logs().send(
      new PutIndexPolicyCommand({
        logGroupIdentifier: group,
        policyDocument: JSON.stringify({ Fields: ['requestId', 'elsewhere'], FieldsV2 }),
      }),
    );

    // Act
    await saved(`${groupPath}/index-policy`, {
      fields: ['requestId', 'user'],
      loaded: ['requestId'],
    });

    // Assert
    const { indexPolicies } = await logs().send(
      new DescribeIndexPoliciesCommand({ logGroupIdentifiers: [group] }),
    );
    expect(JSON.parse(indexPolicies?.[0]?.policyDocument ?? '')).toEqual({
      Fields: ['requestId', 'elsewhere', 'user'],
      FieldsV2,
    });
  });

  it('should refuse to replace processors that changed since the form was opened', async () => {
    // Arrange
    const transformerConfig = [{ parseJSON: {} }, { trimString: { withKeys: ['user'] } }];
    await logs().send(new PutTransformerCommand({ logGroupIdentifier: group, transformerConfig }));
    const path = `${groupPath}/transformer`;
    const { transformer } = (await call(path)).body as { transformer: { processors: unknown } };
    const edit = { processors: [{ parseJSON: {} }], loaded: [{ parseJSON: {} }] };

    // Act
    const outdated = await call(path, 'PUT', edit);
    await saved(path, { ...edit, loaded: transformer.processors });

    // Assert
    expect(outdated.status).toBe(HTTP_CONFLICT);
    expect((await call(path)).body).toMatchObject({ transformer: { processors: edit.processors } });
  });

  it('should change only the pattern of a metric filter', async () => {
    // Arrange
    await logs().send(
      new PutMetricFilterCommand({
        logGroupName: group,
        filterName: 'errors',
        filterPattern: 'ERROR',
        applyOnTransformedLogs: true,
        fieldSelectionCriteria: '@aws.region = "us-east-1"',
        emitSystemFieldDimensions: ['@aws.account'],
        metricTransformations: [
          { metricNamespace: 'LcEve', metricName: 'Errors', metricValue: '1', unit: 'Count' },
        ],
      }),
    );
    const read = async () =>
      (await logs().send(new DescribeMetricFiltersCommand({ logGroupName: group })))
        .metricFilters?.[0];
    const before = await read();
    const loaded = {
      filterPattern: 'ERROR',
      metricNamespace: 'LcEve',
      metricName: 'Opened',
      metricValue: '1',
      defaultValue: null,
      unit: 'Count',
      dimensions: {},
    };

    // Act: the page was opened before the metric got its name
    await saved(`${groupPath}/metric-filters/errors`, { ...loaded, filterPattern: 'WARN', loaded });

    // Assert
    expect(await read()).toEqual({ ...before, filterPattern: 'WARN' });
  });

  it('should change only the frequency of an anomaly detector', async () => {
    // Arrange
    const created = await logs().send(
      new CreateLogAnomalyDetectorCommand({
        detectorName: uniqueName('lc-eve-detector'),
        logGroupArnList: [`arn:aws:logs:us-east-1:${ACCOUNT}:log-group:${group}`],
        evaluationFrequency: 'TEN_MIN',
        filterPattern: 'ERROR',
        anomalyVisibilityTime: 30,
      }),
    );
    detectorArn = created.anomalyDetectorArn ?? '';
    const loaded = {
      enabled: true,
      evaluationFrequency: 'TEN_MIN',
      filterPattern: '',
      anomalyVisibilityTime: 7,
    };

    // Act
    await saved(`/anomaly-detectors/${encodeURIComponent(detectorArn)}`, {
      ...loaded,
      evaluationFrequency: 'ONE_HOUR',
      loaded,
    });

    // Assert
    expect(
      await logs().send(new GetLogAnomalyDetectorCommand({ anomalyDetectorArn: detectorArn })),
    ).toMatchObject({
      evaluationFrequency: 'ONE_HOUR',
      filterPattern: 'ERROR',
      anomalyVisibilityTime: 30,
    });
  });

  it('should change only the keys of a Contributor Insights rule', async () => {
    // Arrange
    const definition = {
      Schema: { Name: 'CloudWatchLogRule', Version: 1 },
      LogGroupNames: [group],
      LogFormat: 'CLF',
      Fields: { 4: 'Ip', 6: 'Bytes' },
      Contribution: {
        Keys: ['Ip'],
        ValueOf: 'Bytes',
        Filters: [{ Match: 'Ip', StartsWith: ['1.'] }],
      },
      AggregateOn: 'Sum',
    };
    await cloudwatch().send(
      new PutInsightRuleCommand({
        RuleName: ruleName,
        RuleState: 'DISABLED',
        RuleDefinition: JSON.stringify(definition),
        ApplyOnTransformedLogs: true,
      }),
    );
    const read = async () =>
      (await cloudwatch().send(new DescribeInsightRulesCommand({}))).InsightRules?.find(
        (rule) => rule.Name === ruleName,
      );
    const before = await read();
    const loaded = {
      logGroupNames: [group],
      logFormat: 'CLF',
      keys: ['Ip'],
      aggregateOn: 'Sum',
      valueField: 'Bytes',
      filters: [{ match: 'Ip', operator: 'StartsWith', values: ['1.'] }],
      enabled: true,
    };

    // Act: the page was opened before the rule was turned off
    await saved(`/contributor-insights-rules/${ruleName}`, {
      ...loaded,
      keys: ['Ip', 'Bytes'],
      loaded,
    });

    // Assert
    const after = await read();
    expect({ ...after, Definition: JSON.parse(after?.Definition ?? '') }).toEqual({
      ...before,
      Definition: {
        ...definition,
        Contribution: { ...definition.Contribution, Keys: ['Ip', 'Bytes'] },
      },
    });
  });

  it('should refuse another sum when it changed elsewhere, and save it over the new one', async () => {
    // Arrange
    const name = uniqueName('lc-eve-sum');
    ruleNames.push(name);
    const path = `/contributor-insights-rules/${name}`;
    const rule = {
      logGroupNames: [group],
      logFormat: 'JSON',
      keys: ['$.user'],
      aggregateOn: 'Sum',
      filters: [],
      enabled: true,
    };
    const loaded = { ...rule, valueField: '$.bytes' };
    await call('/contributor-insights-rules', 'POST', { ...loaded, name });
    await saved(path, { ...loaded, valueField: '$.elsewhere', loaded });
    const edited = { ...rule, aggregateOn: 'Count' };

    // Act
    const refused = await call(path, 'PUT', { ...edited, loaded });
    const { rule: stored } = (await call(path)).body as { rule: Record<string, unknown> };
    await saved(path, { ...edited, loaded: { ...loaded, valueField: stored.valueField } });

    // Assert
    expect(refused.status).toBe(HTTP_CONFLICT);
    expect(stored).toMatchObject({ aggregateOn: 'Sum', valueField: '$.elsewhere' });
    expect((await call(path)).body).toMatchObject({
      rule: { aggregateOn: 'Count', valueField: null },
    });
  });

  it('should refuse the filter of a rule that changed on both sides', async () => {
    // Arrange
    const name = uniqueName('lc-eve-filter');
    ruleNames.push(name);
    const path = `/contributor-insights-rules/${name}`;
    const filtersOf = (status: string) => [{ match: '$.status', operator: 'In', values: [status] }];
    const loaded = {
      logGroupNames: [group],
      logFormat: 'JSON',
      keys: ['$.user'],
      aggregateOn: 'Count',
      filters: filtersOf('200'),
      enabled: true,
    };
    await call('/contributor-insights-rules', 'POST', { ...loaded, name });
    await saved(path, { ...loaded, filters: filtersOf('404'), loaded });
    const edited = { ...loaded, filters: filtersOf('500') };

    // Act
    const refused = await call(path, 'PUT', { ...edited, loaded });
    const afterRefusal = await call(path);
    await saved(path, { ...edited, loaded: { ...loaded, filters: filtersOf('404') } });

    // Assert
    expect(refused.status).toBe(HTTP_CONFLICT);
    expect(afterRefusal.body).toMatchObject({ rule: { filters: filtersOf('404') } });
    const { rule } = (await call(path)).body as { rule: { filters: unknown } };
    expect(rule.filters).toEqual(filtersOf('500'));
  });

  it(
    'should change only the pattern of a subscription filter',
    async () => {
      // Arrange
      functionName = uniqueName('lc-eve-fn');
      await lambda.createLoggingFunction(functionName);
      const functionArn = `arn:aws:lambda:us-east-1:${ACCOUNT}:function:${functionName}`;
      const path = `${groupPath}/subscription-filters`;
      const destination = { type: 'lambda', functionArn };
      const created = await call(path, 'POST', { name: 'ship', filterPattern: '', destination });
      expect(created.status).toBe(201);
      await logs().send(
        new PutSubscriptionFilterCommand({
          logGroupName: group,
          filterName: 'ship',
          filterPattern: '',
          destinationArn: functionArn,
          applyOnTransformedLogs: true,
          fieldSelectionCriteria: '@aws.region = "us-east-1"',
          emitSystemFields: ['@aws.account'],
        }),
      );
      const read = async () =>
        (await logs().send(new DescribeSubscriptionFiltersCommand({ logGroupName: group })))
          .subscriptionFilters?.[0];
      const before = await read();

      // Act
      await saved(`${path}/ship`, {
        filterPattern: 'WARN',
        destination,
        loaded: {
          filterPattern: '',
          destinationArn: functionArn,
          roleArn: null,
          distribution: 'ByLogStream',
        },
      });

      // Assert
      expect(before).toMatchObject({ applyOnTransformedLogs: true });
      expect(await read()).toEqual({ ...before, filterPattern: 'WARN' });
    },
    LAMBDA_LIVE_TEST_TIMEOUT_MS,
  );
});
