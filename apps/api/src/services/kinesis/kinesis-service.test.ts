import { KinesisClient, ListStreamsCommand } from '@aws-sdk/client-kinesis';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createKinesisService } from './kinesis-service.js';

const kinesisMock = mockClient(KinesisClient);
const service = createKinesisService(() => new KinesisClient({}));

beforeEach(() => {
  kinesisMock.reset();
});

describe('listDataStreams', () => {
  it('should read every page', async () => {
    // Arrange
    kinesisMock
      .on(ListStreamsCommand, { NextToken: undefined })
      .resolves({
        StreamNames: ['orders'],
        StreamSummaries: [
          {
            StreamName: 'orders',
            StreamARN: 'arn:orders',
            StreamStatus: 'ACTIVE',
            StreamModeDetails: { StreamMode: 'ON_DEMAND' },
          },
        ],
        HasMoreStreams: true,
        NextToken: 'more',
      })
      .on(ListStreamsCommand, { NextToken: 'more' })
      .resolves({
        StreamNames: ['clicks'],
        StreamSummaries: [
          { StreamName: 'clicks', StreamARN: 'arn:clicks', StreamStatus: 'CREATING' },
        ],
        HasMoreStreams: false,
      });

    // Act
    const streams = await service.listDataStreams();

    // Assert
    expect(streams).toEqual([
      { name: 'orders', arn: 'arn:orders', status: 'ACTIVE', capacityMode: 'ON_DEMAND' },
      { name: 'clicks', arn: 'arn:clicks', status: 'CREATING', capacityMode: null },
    ]);
  });
});
