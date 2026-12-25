import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { cloudwatchApiUrls } from '../cloudwatch-test-data';
import { createRule, NO_DELIVERY_SETTINGS, telemetryApiUrls } from './telemetry-test-data';
import type { TelemetryRuleDetail } from './telemetry-types';

const CREATE_PATH = '/cloudwatch/ingestion/rules/create';
const KMS_KEY_ARN = 'arn:aws:kms:us-east-1:111122223333:key/1234abcd-12ab-34cd-56ef-1234567890ab';

function createApi() {
  return mockApi({
    [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
    [telemetryApiUrls.rules]: { body: { rules: [] } },
    [`POST ${telemetryApiUrls.rules}`]: { status: 201, body: { rule: createRule('rule') } },
  });
}

async function startRule(
  user: ReturnType<typeof userEvent.setup>,
  resourceType: string,
  telemetryType: string,
) {
  renderApp(CREATE_PATH);
  await user.type(await screen.findByRole('textbox', { name: 'Rule name' }), 'rule');
  await choose(user, 'Resource type', resourceType);
  await choose(user, 'Telemetry type', telemetryType);
}

async function choose(user: ReturnType<typeof userEvent.setup>, label: string, option: string) {
  await user.click(screen.getByRole('button', { name: new RegExp(`^${label}`) }));
  await user.click(await screen.findByRole('option', { name: new RegExp(`^${option}`) }));
}

describe('TelemetryRuleFormPage', () => {
  it('should show plain messages for missing fields and create nothing', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
      [telemetryApiUrls.rules]: { body: { rules: [] } },
    });
    renderApp(CREATE_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Create rule' }));

    // Assert
    expect(screen.getByText('Enter a rule name.')).toBeVisible();
    expect(screen.getByText('Choose a resource type.')).toBeVisible();
    expect(screen.getByText('Choose a telemetry type.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', telemetryApiUrls.rules)).toEqual([]);
  });

  it('should space out each VPC flow log field as its own form row', async () => {
    // Arrange: a fragment in a SpaceBetween is one child under React 19, so its fields lose
    // their gaps; each field needs a spaced row of its own
    const user = userEvent.setup();
    mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
      [telemetryApiUrls.rules]: { body: { rules: [] } },
    });
    renderApp(CREATE_PATH);
    await screen.findByRole('textbox', { name: 'Rule name' });

    // Act
    await choose(user, 'Resource type', 'VPC');
    await choose(user, 'Telemetry type', 'Logs');

    // Assert
    const labels = [
      'Traffic type',
      'Maximum aggregation interval',
      'Log format - optional',
      'Configuration updates',
    ];
    const rows = labels.map((label) =>
      screen.getByText(label).closest('div[class*="awsui_child_"]'),
    );
    expect(rows.every((row) => row !== null)).toBe(true);
    expect(new Set(rows).size).toBe(labels.length);
  });

  it('should create a VPC flow logs rule with its destination', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
      [telemetryApiUrls.rules]: { body: { rules: [] } },
      [`POST ${telemetryApiUrls.rules}`]: { status: 201, body: { rule: createRule('vpc-logs') } },
    });
    renderApp(CREATE_PATH);
    await user.type(await screen.findByRole('textbox', { name: 'Rule name' }), 'vpc-logs');
    await choose(user, 'Resource type', 'VPC');
    await choose(user, 'Telemetry type', 'Logs');
    await user.type(screen.getByRole('textbox', { name: /Log group name/ }), '/aws/vpc');
    await choose(user, 'Retention', '1 week');
    await choose(user, 'Traffic type', 'Reject');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create rule' }));

    // Assert
    expect(await screen.findByText('Enablement rule vpc-logs was created.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', telemetryApiUrls.rules)).toEqual([
      {
        name: 'vpc-logs',
        resourceType: 'AWS::EC2::VPC',
        telemetryType: 'Logs',
        sourceTypes: [],
        destination: {
          logGroupPattern: '/aws/vpc',
          retentionInDays: 7,
          kmsKeyArn: '',
          vpcFlowLogs: {
            trafficType: 'REJECT',
            maxAggregationInterval: 600,
            logFormat: '',
            tagFields: [],
          },
        },
        selectionCriteria: '',
        ...NO_DELIVERY_SETTINGS,
      },
    ]);
  });

  it('should ask for the tag key of each tag field in the log format and check the KMS key', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = createApi();
    await startRule(user, 'VPC', 'Logs');
    await user.type(screen.getByRole('textbox', { name: /KMS key ARN/ }), 'alias/logs');
    fireEvent.change(screen.getByRole('textbox', { name: /Log format/ }), {
      target: { value: '${version} ${instance-tag} ${instance-tag-2}' },
    });
    await user.click(screen.getByRole('button', { name: 'Create rule' }));
    expect(screen.getByText(/Enter the ARN of a KMS key/)).toBeVisible();
    expect(screen.getAllByText('Enter a tag key.')).toHaveLength(2);

    // Act
    await user.clear(screen.getByRole('textbox', { name: /KMS key ARN/ }));
    await user.type(screen.getByRole('textbox', { name: /KMS key ARN/ }), KMS_KEY_ARN);
    await user.type(screen.getByRole('textbox', { name: /^Instance tag key/ }), 'Name');
    await user.type(screen.getByRole('textbox', { name: /^Second instance tag key/ }), 'team');
    await user.click(screen.getByRole('checkbox', { name: /Update flow logs automatically/ }));
    await user.click(screen.getByRole('button', { name: 'Create rule' }));

    // Assert
    expect(await screen.findByText('Enablement rule rule was created.')).toBeVisible();
    const [body] = getRequestBodies(fetchMock, 'POST', telemetryApiUrls.rules);
    expect(body).toMatchObject({
      allowFieldUpdates: true,
      destination: {
        kmsKeyArn: KMS_KEY_ARN,
        vpcFlowLogs: {
          logFormat: '${version} ${instance-tag} ${instance-tag-2}',
          tagFields: [{ resourceType: 'instance', tagKeys: ['Name', 'team'] }],
        },
      },
    });
  });

  it('should create a WAF rule with redacted fields and a filter that has a condition', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = createApi();
    await startRule(user, 'WAF web ACL', 'Logs');
    await user.click(screen.getByRole('checkbox', { name: /^URI path/ }));
    await user.type(screen.getByRole('textbox', { name: /Redacted headers/ }), 'cookie, x-key');
    await user.click(screen.getByRole('button', { name: 'Add filter' }));
    await user.click(screen.getByRole('button', { name: 'Create rule' }));
    expect(screen.getByText('Choose a rule action or enter a label.')).toBeVisible();

    // Act
    await user.type(screen.getByRole('textbox', { name: /Labels$/ }), 'awswaf:bot');
    await choose(user, 'Default behavior', 'Drop logs');
    await user.click(screen.getByRole('button', { name: 'Create rule' }));

    // Assert
    expect(await screen.findByText('Enablement rule rule was created.')).toBeVisible();
    const [body] = getRequestBodies(fetchMock, 'POST', telemetryApiUrls.rules);
    expect(body).toMatchObject({
      resourceType: 'AWS::WAFv2::WebACL',
      wafLogging: {
        redactedFields: {
          uriPath: true,
          queryString: false,
          method: false,
          headers: ['cookie', 'x-key'],
        },
        loggingFilter: {
          defaultBehavior: 'DROP',
          filters: [
            { behavior: 'KEEP', requirement: 'MEETS_ALL', actions: [], labels: ['awswaf:bot'] },
          ],
        },
      },
    });
  });

  it('should send load balancer log types and format, and refuse bad CloudTrail selectors', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = createApi();
    await startRule(user, 'CloudTrail', 'Logs');
    fireEvent.change(screen.getByRole('textbox', { name: 'Advanced event selectors' }), {
      target: { value: '[{ "Name": "x" }]' },
    });
    await user.click(screen.getByRole('button', { name: 'Create rule' }));
    expect(
      screen.getByText('Each event selector needs at least one field selector.'),
    ).toBeVisible();

    // Act
    await choose(user, 'Resource type', 'Elastic Load Balancing');
    await choose(user, 'Log types', 'Health check logs');
    await choose(user, 'Output format', 'Plain text');
    await user.type(screen.getByRole('textbox', { name: /Field delimiter/ }), '|');
    await user.click(screen.getByRole('button', { name: 'Create rule' }));

    // Assert
    expect(await screen.findByText('Enablement rule rule was created.')).toBeVisible();
    const [body] = getRequestBodies(fetchMock, 'POST', telemetryApiUrls.rules);
    expect(body).toMatchObject({
      logTypes: ['ALB_HEALTH_CHECK_LOGS'],
      loadBalancerLogging: { outputFormat: 'plain', fieldDelimiter: '|' },
      cloudTrailEventSelectors: null,
    });
  });

  it('should send the MSK monitoring level for a metrics rule without a destination', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = createApi();
    await startRule(user, 'MSK cluster', 'Metrics');

    // Act
    await choose(user, 'Enhanced monitoring level', 'Per broker');
    await user.click(screen.getByRole('button', { name: 'Create rule' }));

    // Assert
    expect(await screen.findByText('Enablement rule rule was created.')).toBeVisible();
    const [body] = getRequestBodies(fetchMock, 'POST', telemetryApiUrls.rules);
    expect(body).toMatchObject({ destination: null, mskEnhancedMonitoring: 'PER_BROKER' });
  });

  it('should keep the WAF settings of a rule it edits', async () => {
    // Arrange
    const user = userEvent.setup();
    const wafLogging = {
      redactedFields: { uriPath: false, queryString: true, method: false, headers: ['cookie'] },
      loggingFilter: {
        defaultBehavior: 'DROP',
        filters: [{ behavior: 'KEEP', requirement: 'MEETS_ANY', actions: ['BLOCK'], labels: [] }],
      },
    };
    const base = createRule('waf-logs');
    const rule: TelemetryRuleDetail = {
      ...base,
      resourceType: 'AWS::WAFv2::WebACL',
      sourceTypes: [],
      settings: {
        ...base.settings,
        resourceType: 'AWS::WAFv2::WebACL',
        sourceTypes: [],
        destination: {
          logGroupPattern: '',
          retentionInDays: null,
          kmsKeyArn: '',
          vpcFlowLogs: null,
        },
        wafLogging,
      },
    };
    const fetchMock = mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
      [telemetryApiUrls.rules]: { body: { rules: [rule] } },
      [telemetryApiUrls.rule('waf-logs')]: { body: { rule } },
      [`PUT ${telemetryApiUrls.rule('waf-logs')}`]: { body: { rule } },
    });
    renderApp('/cloudwatch/ingestion/rules/waf-logs/edit');
    expect(await screen.findByRole('checkbox', { name: /^Query string/ })).toBeChecked();

    // Act
    await choose(user, 'Retention', '1 month');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Enablement rule waf-logs was updated.')).toBeVisible();
    const [body] = getRequestBodies(fetchMock, 'PUT', telemetryApiUrls.rule('waf-logs'));
    expect(body).toMatchObject({
      wafLogging,
      destination: { retentionInDays: 30 },
      loaded: { wafLogging, destination: { retentionInDays: null } },
    });
  });

  it('should put a taken name on the name field', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
      [telemetryApiUrls.rules]: { body: { rules: [] } },
      [`POST ${telemetryApiUrls.rules}`]: {
        status: 409,
        body: errorBody('ConflictException', 'Telemetry Rule already exists.'),
      },
    });
    renderApp(CREATE_PATH);
    await user.type(await screen.findByRole('textbox', { name: 'Rule name' }), 'taken');
    await choose(user, 'Resource type', 'Lambda function');
    await choose(user, 'Telemetry type', 'Traces');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create rule' }));

    // Assert
    expect(await screen.findByText('A rule with this name already exists.')).toBeVisible();
  });

  it('should load a rule, keep its name and save the changed settings', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
      [telemetryApiUrls.rules]: { body: { rules: [createRule('vpc-logs')] } },
      [telemetryApiUrls.rule('vpc-logs')]: { body: { rule: createRule('vpc-logs') } },
      [`PUT ${telemetryApiUrls.rule('vpc-logs')}`]: { body: { rule: createRule('vpc-logs') } },
    });
    renderApp('/cloudwatch/ingestion/rules/vpc-logs/edit');
    expect(await screen.findByRole('heading', { level: 1, name: 'Edit vpc-logs' })).toBeVisible();
    expect(screen.queryByRole('textbox', { name: 'Rule name' })).toBeNull();

    // Act
    await choose(user, 'Retention', '1 month');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Enablement rule vpc-logs was updated.')).toBeVisible();
    const [body] = getRequestBodies(fetchMock, 'PUT', telemetryApiUrls.rule('vpc-logs'));
    expect(body).toMatchObject({
      resourceType: 'AWS::EC2::VPC',
      sourceTypes: ['VPC_FLOW_LOGS'],
      destination: { retentionInDays: 30, logGroupPattern: '/aws/vpc/<resourceId>' },
      loaded: createRule('vpc-logs').settings,
    });
  });

  it('should keep the typed values when the type was changed elsewhere and save again', async () => {
    // Arrange
    const user = userEvent.setup();
    const url = telemetryApiUrls.rule('vpc-logs');
    const base = createRule('vpc-logs');
    const changed: TelemetryRuleDetail = {
      ...base,
      settings: { ...base.settings, telemetryType: 'Metrics', sourceTypes: [], destination: null },
    };
    const fetchMock = mockApi({
      ...changedElsewhere({
        read: `GET ${url}`,
        save: `PUT ${url}`,
        before: { rule: base },
        after: { rule: changed },
        saved: { status: 200, body: { rule: changed } },
      }),
      [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
      [telemetryApiUrls.rules]: { body: { rules: [base] } },
    });
    renderApp('/cloudwatch/ingestion/rules/vpc-logs/edit');
    const criteria = await screen.findByRole('textbox', { name: /Selection criteria/ });
    await user.type(criteria, "ResourceTags.env = 'prod'");

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(
      await screen.findByText('The enablement rule changed since you opened this page'),
    ).toBeVisible();
    expect(criteria).toHaveValue("ResourceTags.env = 'prod'");
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Enablement rule vpc-logs was updated.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', url)[1]).toMatchObject({
      telemetryType: 'Metrics',
      selectionCriteria: "ResourceTags.env = 'prod'",
      loaded: { telemetryType: 'Metrics', selectionCriteria: '' },
    });
  });

  it('should save another type with the settings that the form shows for it', async () => {
    // Arrange: the user makes it a rule for metrics, somebody else changes the flow logs
    const user = userEvent.setup();
    const url = telemetryApiUrls.rule('vpc-logs');
    const base = createRule('vpc-logs');
    const { destination } = base.settings;
    const changed: TelemetryRuleDetail = {
      ...base,
      settings: {
        ...base.settings,
        selectionCriteria: "ResourceTags.env = 'prod'",
        destination: destination && { ...destination, retentionInDays: 30 },
      },
    };
    const fetchMock = mockApi({
      ...changedElsewhere({
        read: `GET ${url}`,
        save: `PUT ${url}`,
        before: { rule: base },
        after: { rule: changed },
        saved: { status: 200, body: { rule: changed } },
      }),
      [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
      [telemetryApiUrls.rules]: { body: { rules: [base] } },
    });
    renderApp('/cloudwatch/ingestion/rules/vpc-logs/edit');
    await screen.findByRole('textbox', { name: /Selection criteria/ });
    await choose(user, 'Telemetry type', 'Metrics');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Act
    expect(await screen.findByText('Retention: 1 month')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Enablement rule vpc-logs was updated.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', url)[1]).toMatchObject({
      telemetryType: 'Metrics',
      sourceTypes: [],
      destination: null,
      selectionCriteria: "ResourceTags.env = 'prod'",
      loaded: changed.settings,
    });
  });

  it('should save another setting next to a stored tag field without a key', async () => {
    // Arrange: a rule made elsewhere can name a tag field and no key for it
    const user = userEvent.setup();
    const url = telemetryApiUrls.rule('vpc-logs');
    const base = createRule('vpc-logs');
    const { destination } = base.settings;
    const settings: TelemetryRuleDetail['settings'] = {
      ...base.settings,
      destination: destination && {
        ...destination,
        vpcFlowLogs: {
          trafficType: 'ALL',
          maxAggregationInterval: 600,
          logFormat: '${srcaddr} ${interface-tag}',
          tagFields: [],
        },
      },
    };
    const fetchMock = mockApi({
      [`GET ${url}`]: { body: { rule: { ...base, settings } } },
      [`PUT ${url}`]: { body: { rule: base } },
      [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
      [telemetryApiUrls.rules]: { body: { rules: [base] } },
    });
    renderApp('/cloudwatch/ingestion/rules/vpc-logs/edit');

    // Act
    await user.type(
      await screen.findByRole('textbox', { name: /Selection criteria/ }),
      "ResourceTags.env = 'prod'",
    );
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert: the rest goes back as it is stored
    expect(await screen.findByText('Enablement rule vpc-logs was updated.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', url)).toEqual([
      { ...settings, selectionCriteria: "ResourceTags.env = 'prod'", loaded: settings },
    ]);
  });

  it('should show a not-found state for a missing rule', async () => {
    // Arrange
    mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
      [telemetryApiUrls.rule('gone')]: {
        status: 404,
        body: errorBody('ResourceNotFoundException', 'Rule not found.'),
      },
    });

    // Act
    renderApp('/cloudwatch/ingestion/rules/gone/edit');

    // Assert
    expect(await screen.findByText('Enablement rule not found')).toBeVisible();
    expect(
      within(screen.getByRole('main')).getByRole('link', { name: 'View enablement rules' }),
    ).toBeVisible();
  });
});
