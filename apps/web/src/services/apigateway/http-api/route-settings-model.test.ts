import { describe, expect, it } from 'vitest';

import type { HttpRouteSettingsEntry } from '../apigateway-types';
import {
  buildRouteSettingsTree,
  formatLimit,
  throttlingChanges,
  validateThrottling,
} from './route-settings-model';

function entry(routeKey: string): HttpRouteSettingsEntry {
  return {
    routeKey,
    throttlingBurstLimit: null,
    throttlingRateLimit: null,
    detailedMetricsEnabled: true,
  };
}

describe('buildRouteSettingsTree', () => {
  it('should group the routes by path with one leaf per method', () => {
    // Act
    const tree = buildRouteSettingsTree(
      [entry('POST /orders'), entry('$default'), entry('GET /orders'), entry('GET /items')],
      '',
    );

    // Assert
    expect(tree).toEqual([
      { id: '$default', label: '$default', routeKey: '$default' },
      {
        id: '/items',
        label: '/items',
        children: [{ id: 'GET /items', label: 'GET', routeKey: 'GET /items' }],
      },
      {
        id: '/orders',
        label: '/orders',
        children: [
          { id: 'POST /orders', label: 'POST', routeKey: 'POST /orders' },
          { id: 'GET /orders', label: 'GET', routeKey: 'GET /orders' },
        ],
      },
    ]);
  });

  it('should keep only the routes that match the search', () => {
    expect(
      buildRouteSettingsTree([entry('GET /orders'), entry('GET /items')], 'ORD').map(
        (node) => node.id,
      ),
    ).toEqual(['/orders']);
  });
});

describe('formatLimit', () => {
  it('should say a missing limit is not configured', () => {
    expect(formatLimit(null)).toBe('Not configured');
    expect(formatLimit(0)).toBe('0');
  });
});

const OFF = {
  throttlingBurstLimit: null,
  throttlingRateLimit: null,
  detailedMetricsEnabled: false,
};
const ON = { ...OFF, throttlingBurstLimit: 200, throttlingRateLimit: 100 };
const RATE_ONLY = { ...OFF, throttlingRateLimit: 100 };

function values(burstLimit: string, rateLimit: string, isEnabled = true) {
  return { isEnabled, burstLimit, rateLimit };
}

describe('validateThrottling', () => {
  it('should accept a whole burst limit and a decimal rate limit', () => {
    expect(validateThrottling(OFF, values('5000', '1000.5'))).toEqual({});
  });

  it('should refuse blank, negative and fractional burst limits', () => {
    expect(validateThrottling(OFF, values('', '-1'))).toEqual({
      burstLimit: expect.any(String),
      rateLimit: expect.any(String),
    });
    expect(validateThrottling(OFF, values('1.5', '1')).burstLimit).toBeDefined();
  });

  it('should refuse to empty a stored limit, but not to leave one empty that is not stored', () => {
    expect(validateThrottling(ON, values('', '100')).burstLimit).toBeDefined();
    expect(validateThrottling(RATE_ONLY, values('', '50'))).toEqual({});
  });

  it('should not check the limits while throttling is off', () => {
    expect(validateThrottling(ON, values('', '', false))).toEqual({});
  });
});

describe('throttlingChanges', () => {
  it('should name only the limit that differs', () => {
    expect(throttlingChanges(ON, values('300', '100'))).toEqual({ burstLimit: 300 });
    expect(throttlingChanges(ON, values('200', '50.5'))).toEqual({ rateLimit: 50.5 });
    expect(throttlingChanges(RATE_ONLY, values('', '50'))).toEqual({ rateLimit: 50 });
  });

  it('should turn throttling off and on as one change', () => {
    expect(throttlingChanges(ON, values('200', '100', false))).toBeNull();
    expect(throttlingChanges(OFF, values('200', '100'))).toEqual({
      burstLimit: 200,
      rateLimit: 100,
    });
  });

  it('should answer nothing without a change', () => {
    expect(throttlingChanges(ON, values('200', '100'))).toBeUndefined();
    expect(throttlingChanges(OFF, values('', '', false))).toBeUndefined();
  });
});
