import {
  CloudWatchClient,
  DescribeInsightRulesCommand,
  GetMetricDataCommand,
} from '@aws-sdk/client-cloudwatch';
import {
  CloudWatchLogsClient,
  DescribeLogGroupsCommand,
  DescribeSubscriptionFiltersCommand,
  ListLogAnomalyDetectorsCommand,
} from '@aws-sdk/client-cloudwatch-logs';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildRuleBody, createContributorInsightsService } from './contributor-insights-service.js';
import { createSettingsSummaryService } from './settings-summary-service.js';
import { GROUP_ARN, GROUP_NAME, createTestClients, describedGroup } from './test-clients.js';

const OTHER_GROUP = '/lc-cw/other';
const logsMock = mockClient(CloudWatchLogsClient);
const cloudwatchMock = mockClient(CloudWatchClient);
const clients = createTestClients();
const service = createSettingsSummaryService(clients, createContributorInsightsService(clients));

describe('log group settings summaries', () => {
  beforeEach(() => {
    logsMock.reset();
    cloudwatchMock.reset();
    logsMock.on(DescribeLogGroupsCommand).resolves({
      logGroups: [
        { ...describedGroup(), dataProtectionStatus: 'ACTIVATED', retentionPolicyName: 'keep' },
        describedGroup(OTHER_GROUP),
      ],
    });
    logsMock
      .on(ListLogAnomalyDetectorsCommand)
      .resolves({ anomalyDetectors: [{ logGroupArnList: [GROUP_ARN] }] });
    cloudwatchMock.on(DescribeInsightRulesCommand).resolves({
      InsightRules: [
        {
          Name: 'top',
          State: 'ENABLED',
          Schema: 'CloudWatchLogRule/1',
          ManagedRule: false,
          Definition: buildRuleBody({
            name: 'top',
            logGroupNames: [OTHER_GROUP],
            logFormat: 'JSON',
            keys: ['$.user'],
            aggregateOn: 'Count',
            filters: [],
            enabled: true,
          }),
        },
      ],
    });
    cloudwatchMock.on(GetMetricDataCommand).resolves({
      MetricDataResults: [{ Id: 'g0', Values: [2, 3] }],
    });
  });

  it('should count each group’s detectors, rules, subscription filters and findings', async () => {
    // Arrange
    logsMock
      .on(DescribeSubscriptionFiltersCommand, { logGroupName: GROUP_NAME })
      .resolves({ subscriptionFilters: [{ filterName: 'a' }, { filterName: 'b' }] })
      .on(DescribeSubscriptionFiltersCommand, { logGroupName: OTHER_GROUP })
      .resolves({ subscriptionFilters: [] });

    // Act
    const summaries = await service.listAllSummaries();

    // Assert
    expect(summaries).toEqual([
      {
        name: GROUP_NAME,
        dataProtectionStatus: 'ACTIVATED',
        bearerTokenAuthentication: false,
        accountRetentionPolicy: 'keep',
        subscriptionFilterCount: 2,
        anomalyDetectorCount: 1,
        contributorInsightsRuleCount: 0,
        sensitiveDataCount: 5,
      },
      {
        name: OTHER_GROUP,
        dataProtectionStatus: null,
        bearerTokenAuthentication: false,
        accountRetentionPolicy: null,
        subscriptionFilterCount: 0,
        anomalyDetectorCount: 0,
        contributorInsightsRuleCount: 1,
        sensitiveDataCount: 0,
      },
    ]);
  });

  it('should show unknown counts instead of failing when a group cannot be read', async () => {
    // Arrange
    logsMock.on(DescribeSubscriptionFiltersCommand).rejects(new Error('gone'));
    cloudwatchMock.on(GetMetricDataCommand).rejects(new Error('unavailable'));

    // Act
    const summaries = await service.listAllSummaries();

    // Assert
    expect(summaries[0]).toMatchObject({ subscriptionFilterCount: null, sensitiveDataCount: null });
  });
});
