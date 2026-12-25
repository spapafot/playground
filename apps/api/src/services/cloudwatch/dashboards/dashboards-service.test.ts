import {
  CloudWatchClient,
  DeleteDashboardsCommand,
  GetDashboardCommand,
  ListDashboardsCommand,
  ListTagsForResourceCommand,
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

  it('should start a dashboard saved as another with the given body', async () => {
    // Arrange
    const body = '{"widgets":[{"type":"text","properties":{"markdown":"x"}}]}';
    cloudwatchMock.on(ListDashboardsCommand).resolves({ DashboardEntries: [] });
    cloudwatchMock.on(PutDashboardCommand).resolves({});
    cloudwatchMock
      .on(GetDashboardCommand)
      .resolves({ DashboardName: 'copy', DashboardArn: 'arn-copy', DashboardBody: body });

    // Act
    const dashboard = await service.createDashboard({ name: 'copy', body });

    // Assert
    expect(cloudwatchMock.commandCalls(PutDashboardCommand)[0]?.args[0].input).toEqual({
      DashboardName: 'copy',
      DashboardBody: body,
    });
    expect(cloudwatchMock.commandCalls(TagResourceCommand)).toHaveLength(0);
    expect(dashboard.body).toBe(body);
  });

  describe('renameDashboard', () => {
    it('should put the body and tags under the new name, then delete the old dashboard', async () => {
      // Arrange
      const body = '{"widgets":[]}';
      cloudwatchMock.on(ListDashboardsCommand).resolves({ DashboardEntries: [] });
      cloudwatchMock
        .on(GetDashboardCommand, { DashboardName: DASHBOARD_NAME })
        .resolves({
          DashboardName: DASHBOARD_NAME,
          DashboardArn: DASHBOARD_ARN,
          DashboardBody: body,
        })
        .on(GetDashboardCommand, { DashboardName: 'renamed' })
        .resolves({ DashboardName: 'renamed', DashboardArn: 'arn-renamed', DashboardBody: body });
      cloudwatchMock
        .on(ListTagsForResourceCommand)
        .resolves({ Tags: [{ Key: 'team', Value: 'orders' }] });
      cloudwatchMock.on(PutDashboardCommand).resolves({});
      cloudwatchMock.on(TagResourceCommand).resolves({});
      cloudwatchMock.on(DeleteDashboardsCommand).resolves({});

      // Act
      const renamed = await service.renameDashboard(DASHBOARD_NAME, 'renamed');

      // Assert
      expect(renamed.name).toBe('renamed');
      expect(cloudwatchMock.commandCalls(PutDashboardCommand)[0]?.args[0].input).toEqual({
        DashboardName: 'renamed',
        DashboardBody: body,
      });
      expect(cloudwatchMock.commandCalls(TagResourceCommand)[0]?.args[0].input).toEqual({
        ResourceARN: 'arn-renamed',
        Tags: [{ Key: 'team', Value: 'orders' }],
      });
      expect(cloudwatchMock.commandCalls(DeleteDashboardsCommand)[0]?.args[0].input).toEqual({
        DashboardNames: [DASHBOARD_NAME],
      });
    });

    it('should answer 409 and change nothing when the new name is taken', async () => {
      // Arrange
      cloudwatchMock.on(GetDashboardCommand).resolves({
        DashboardName: DASHBOARD_NAME,
        DashboardArn: DASHBOARD_ARN,
        DashboardBody: '{}',
      });
      cloudwatchMock
        .on(ListDashboardsCommand)
        .resolves({ DashboardEntries: [{ DashboardName: 'taken' }] });

      // Act
      const rename = service.renameDashboard(DASHBOARD_NAME, 'taken');

      // Assert
      await expect(rename).rejects.toMatchObject({ $metadata: { httpStatusCode: 409 } });
      expect(cloudwatchMock.commandCalls(PutDashboardCommand)).toHaveLength(0);
      expect(cloudwatchMock.commandCalls(DeleteDashboardsCommand)).toHaveLength(0);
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

  it('should refuse to replace a body that changed since the page loaded it', async () => {
    // Arrange
    cloudwatchMock.on(GetDashboardCommand).resolves({ DashboardBody: '{"widgets":[{"x":1}]}' });
    cloudwatchMock.on(PutDashboardCommand).resolves({});

    // Act
    const save = service.saveDashboard(DASHBOARD_NAME, '{"widgets":[]}', '{"widgets":[{"x":0}]}');

    // Assert
    await expect(save).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
    expect(cloudwatchMock.commandCalls(PutDashboardCommand)).toHaveLength(0);
  });

  it('should save when the stored body is the loaded one written differently', async () => {
    // Arrange
    cloudwatchMock.on(GetDashboardCommand).resolves({ DashboardBody: '{ "widgets": [] }' });
    cloudwatchMock.on(PutDashboardCommand).resolves({});
    const body = '{"widgets":[{"x":1}]}';

    // Act
    await service.saveDashboard(DASHBOARD_NAME, body, '{"widgets":[]}');

    // Assert
    expect(cloudwatchMock.commandCalls(PutDashboardCommand)[0]?.args[0].input).toEqual({
      DashboardName: DASHBOARD_NAME,
      DashboardBody: body,
    });
  });

  it('should delete one dashboard', async () => {
    cloudwatchMock.on(DeleteDashboardsCommand).resolves({});

    await service.deleteDashboard(DASHBOARD_NAME);

    expect(cloudwatchMock.commandCalls(DeleteDashboardsCommand)[0]?.args[0].input).toEqual({
      DashboardNames: [DASHBOARD_NAME],
    });
  });
});
