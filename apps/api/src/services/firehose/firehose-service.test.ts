import { FirehoseClient, ListDeliveryStreamsCommand } from '@aws-sdk/client-firehose';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createFirehoseService } from './firehose-service.js';

const firehoseMock = mockClient(FirehoseClient);
const service = createFirehoseService(() => new FirehoseClient({}));

beforeEach(() => {
  firehoseMock.reset();
});

describe('listFirehoseStreams', () => {
  it('should go on after the last name of each page', async () => {
    // Arrange
    firehoseMock
      .on(ListDeliveryStreamsCommand, { ExclusiveStartDeliveryStreamName: undefined })
      .resolves({ DeliveryStreamNames: ['clicks'], HasMoreDeliveryStreams: true })
      .on(ListDeliveryStreamsCommand, { ExclusiveStartDeliveryStreamName: 'clicks' })
      .resolves({ DeliveryStreamNames: ['orders'], HasMoreDeliveryStreams: false });

    // Act
    const streams = await service.listFirehoseStreams();

    // Assert
    expect(streams).toEqual([{ name: 'clicks' }, { name: 'orders' }]);
  });
});
