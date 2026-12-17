import { EventBridgeClient, TestEventPatternCommand } from '@aws-sdk/client-eventbridge';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { ACCOUNT_ID, createTestContext, REGION } from '../eventbridge-test-context.js';
import { buildSampleEvent, testEventPattern } from './event-service.js';

const eventBridgeMock = mockClient(EventBridgeClient);
const context = createTestContext();

describe('buildSampleEvent', () => {
  it('should fill in the envelope fields the sample leaves out', () => {
    // Act
    const event = buildSampleEvent(
      { source: 'orders', detail: { id: 1 } },
      { id: 'event-1', account: ACCOUNT_ID, region: REGION, time: '2026-11-14T08:00:00Z' },
    );

    // Assert
    expect(event).toEqual({
      version: '0',
      id: 'event-1',
      'detail-type': 'MyDetailType',
      source: 'orders',
      account: ACCOUNT_ID,
      time: '2026-11-14T08:00:00Z',
      region: REGION,
      resources: [],
      detail: { id: 1 },
    });
  });
});

describe('EventBridge event service', () => {
  beforeEach(() => {
    eventBridgeMock.reset();
  });

  it('should test a pattern against a sample event with the full envelope', async () => {
    // Arrange
    eventBridgeMock.on(TestEventPatternCommand).resolves({ Result: true });

    // Act
    const matches = await testEventPattern(context, '{"source":["orders"]}', { source: 'orders' });

    // Assert
    expect(matches).toBe(true);
    const event = JSON.parse(
      eventBridgeMock.commandCalls(TestEventPatternCommand)[0]?.args[0].input.Event ?? '',
    );
    expect(event).toMatchObject({
      source: 'orders',
      account: ACCOUNT_ID,
      region: REGION,
      'detail-type': 'MyDetailType',
      resources: [],
      detail: {},
    });
    expect(typeof event.id).toBe('string');
    expect(typeof event.time).toBe('string');
  });
});
