import { EventBridgeClient, ListEventBusesCommand } from '@aws-sdk/client-eventbridge';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestContext } from '../eventbridge-test-context.js';
import { listEventBuses } from './bus-service.js';

const eventBridgeMock = mockClient(EventBridgeClient);
const context = createTestContext();

describe('EventBridge bus service', () => {
  beforeEach(() => {
    eventBridgeMock.reset();
  });

  it('should list event buses from every page', async () => {
    // Arrange
    eventBridgeMock
      .on(ListEventBusesCommand)
      .resolvesOnce({ EventBuses: [{ Name: 'default', Arn: 'arn:default' }], NextToken: 'next' })
      .resolvesOnce({
        EventBuses: [
          { Name: 'orders-bus', Arn: 'arn:orders', CreationTime: new Date('2026-11-14T08:00:00Z') },
        ],
      });

    // Act
    const eventBuses = await listEventBuses(context);

    // Assert
    expect(eventBuses).toEqual([
      { name: 'default', arn: 'arn:default', description: null, createdAt: null, isDefault: true },
      {
        name: 'orders-bus',
        arn: 'arn:orders',
        description: null,
        createdAt: '2026-11-14T08:00:00.000Z',
        isDefault: false,
      },
    ]);
    expect(eventBridgeMock.commandCalls(ListEventBusesCommand)[1]?.args[0].input.NextToken).toBe(
      'next',
    );
  });
});
