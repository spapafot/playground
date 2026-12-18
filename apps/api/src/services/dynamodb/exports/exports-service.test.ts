import {
  DescribeExportCommand,
  DescribeTableCommand,
  DynamoDBClient,
  ExportTableToPointInTimeCommand,
  ListExportsCommand,
} from '@aws-sdk/client-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestContext, onDemandTable, TABLE_ARN } from '../dynamodb-test-fixtures.js';
import { createExportsService } from './exports-service.js';

const dynamodbMock = mockClient(DynamoDBClient);
const service = createExportsService(createTestContext());

describe('Exports service', () => {
  beforeEach(() => {
    dynamodbMock.reset();
  });

  it('should describe each listed export and name its table', async () => {
    // Arrange
    dynamodbMock.on(ListExportsCommand).resolves({ ExportSummaries: [{ ExportArn: 'e1' }] });
    dynamodbMock.on(DescribeExportCommand).resolves({
      ExportDescription: {
        ExportArn: 'e1',
        ExportStatus: 'COMPLETED',
        TableArn: TABLE_ARN,
        S3Bucket: 'bucket',
        ExportType: 'FULL_EXPORT',
        ItemCount: 3,
      },
    });

    // Act
    const exports = await service.listExports();

    // Assert
    expect(exports).toEqual([
      expect.objectContaining({
        arn: 'e1',
        status: 'COMPLETED',
        tableName: 'orders',
        s3Bucket: 'bucket',
        itemCount: 3,
        incremental: null,
      }),
    ]);
  });

  it('should export an incremental period by the table ARN, without an export time', async () => {
    // Arrange
    dynamodbMock.on(DescribeTableCommand).resolves({ Table: onDemandTable() });
    dynamodbMock
      .on(ExportTableToPointInTimeCommand)
      .resolves({ ExportDescription: { ExportArn: 'e2', TableArn: TABLE_ARN } });

    // Act
    await service.exportTable({
      tableName: 'orders',
      s3Bucket: 'bucket',
      format: 'ION',
      type: 'INCREMENTAL_EXPORT',
      exportTime: '2026-12-18T08:00:00.000Z',
      incremental: {
        fromTime: '2026-12-18T09:00:00.000Z',
        toTime: '2026-12-18T10:00:00.000Z',
        viewType: 'NEW_IMAGE',
      },
      sseAlgorithm: 'AES256',
    });

    // Assert
    const input = dynamodbMock.commandCalls(ExportTableToPointInTimeCommand)[0]?.args[0].input;
    expect(input).toMatchObject({
      TableArn: TABLE_ARN,
      ExportType: 'INCREMENTAL_EXPORT',
      IncrementalExportSpecification: {
        ExportFromTime: new Date('2026-12-18T09:00:00.000Z'),
        ExportToTime: new Date('2026-12-18T10:00:00.000Z'),
        ExportViewType: 'NEW_IMAGE',
      },
    });
    expect(input?.ExportTime).toBeUndefined();
  });
});
