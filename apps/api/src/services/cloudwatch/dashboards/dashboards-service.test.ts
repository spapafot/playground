import {
  CloudWatchClient,
  DeleteDashboardsCommand,
  GetDashboardCommand,
  ListDashboardsCommand,
  PutDashboardCommand,
  TagResourceCommand,
} from '@aws-sdk/client-cloudwatch';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createDashboardsService, toDashboardSummary } from './dashboards-service.js';

const DASHBOARD_NAME = 'orders';
const DASHBOARD_ARN = `arn:aws:cloudwatch::000000000000:dashboard/${DASHBOARD_NAME}`;
const MODIFIED = new Date('2026-11-15T08:00:00.000Z');

const cloudwatchMock = mockClient(CloudWatchClient);
const service = createDashboardsService(() => new CloudWatchClient({ region: 'us-east-1' }));

describe('dashboards service', () => {
  beforeEach(() => {
    cloudwatchMock.reset();
  });

  it('should map a list entry', () => {
    expect(
      toDashboardSummary({
        DashboardName: DASHBOARD_NAME,
        DashboardArn: DASHBOARD_ARN,
        LastModified: MODIFIED,
        Size: 14,
      }),
    ).toEqual({
      name: DASHBOARD_NAME,
      arn: DASHBOARD_ARN,
      lastModified: MODIFIED.toISOString(),
      size: 14,
    });
  });

  describe('createDashboard', () => {
    it('should save an empty body, then tag the new dashboard', async () => {
      // Arrange
      cloudwatchMock.on(ListDashboardsCommand).resolves({
        DashboardEntries: [{ DashboardName: `${DASHBOARD_NAME}-old` }],
      });
      cloudwatchMock.on(PutDashboardCommand).resolves({ DashboardValidationMessages: [] });
      cloudwatchMock.on(GetDashboardCommand).resolves({
        DashboardName: DASHBOARD_NAME,
        DashboardArn: DASHBOARD_ARN,
        DashboardBody: '{"widgets":[]}',
      });
      cloudwatchMock.on(TagResourceCommand).resolves({});

      // Act
      const dashboard = await service.createDashboard({
        name: DASHBOARD_NAME,
        tags: { team: 'orders' },
      });

      // Assert
      expect(dashboard).toEqual({
        name: DASHBOARD_NAME,
        arn: DASHBOARD_ARN,
        body: '{"widgets":[]}',
      });
      expect(cloudwatchMock.commandCalls(PutDashboardCommand)[0]?.args[0].input).toEqual({
        DashboardName: DASHBOARD_NAME,
        DashboardBody: '{"widgets":[]}',
      });
      expect(cloudwatchMock.commandCalls(TagResourceCommand)[0]?.args[0].input).toEqual({
        ResourceARN: DASHBOARD_ARN,
        Tags: [{ Key: 'team', Value: 'orders' }],
      });
    });

    it('should delete the new dashboard and rethrow when tagging fails', async () => {
      // Arrange
      const tagFailure = Object.assign(new Error('Too many tags'), {
        name: 'LimitExceededFault',
        $metadata: { httpStatusCode: 400 },
      });
      cloudwatchMock.on(ListDashboardsCommand).resolves({ DashboardEntries: [] });
      cloudwatchMock.on(PutDashboardCommand).resolves({ DashboardValidationMessages: [] });
      cloudwatchMock.on(GetDashboardCommand).resolves({
        DashboardName: DASHBOARD_NAME,
        DashboardArn: DASHBOARD_ARN,
        DashboardBody: '{"widgets":[]}',
      });
      cloudwatchMock.on(TagResourceCommand).rejects(tagFailure);
      cloudwatchMock.on(DeleteDashboardsCommand).resolves({});

      // Act
      const creating = service.createDashboard({ name: DASHBOARD_NAME, tags: { team: 'orders' } });

      // Assert
      await expect(creating).rejects.toBe(tagFailure);
      expect(cloudwatchMock.commandCalls(DeleteDashboardsCommand)[0]?.args[0].input).toEqual({
        DashboardNames: [DASHBOARD_NAME],
      });
    });

    it('should answer 409 instead of overwriting a dashboard of the same name', async () => {
      // Arrange
      cloudwatchMock.on(ListDashboardsCommand).resolves({
        DashboardEntries: [{ DashboardName: DASHBOARD_NAME }],
      });

      // Act
      const creating = service.createDashboard({ name: DASHBOARD_NAME });

      // Assert
      await expect(creating).rejects.toMatchObject({ $metadata: { httpStatusCode: 409 } });
      expect(cloudwatchMock.commandCalls(PutDashboardCommand)).toHaveLength(0);
    });
  });

  it('should save a body and answer its validation messages', async () => {
    // Arrange
    cloudwatchMock.on(PutDashboardCommand).resolves({
      DashboardValidationMessages: [{ DataPath: '/widgets/0', Message: 'Unknown widget' }],
    });

    // Act
    const messages = await service.saveDashboard(DASHBOARD_NAME, '{"widgets":[]}');

    // Assert
    expect(messages).toEqual([{ dataPath: '/widgets/0', message: 'Unknown widget' }]);
  });

  it('should delete one dashboard', async () => {
    cloudwatchMock.on(DeleteDashboardsCommand).resolves({});

    await service.deleteDashboard(DASHBOARD_NAME);

    expect(cloudwatchMock.commandCalls(DeleteDashboardsCommand)[0]?.args[0].input).toEqual({
      DashboardNames: [DASHBOARD_NAME],
    });
  });
});
