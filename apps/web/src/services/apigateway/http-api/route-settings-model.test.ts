import { describe, expect, it } from 'vitest';

import type { HttpRouteSettingsEntry } from '../apigateway-types';
import { buildRouteSettingsTree, formatLimit, validateThrottling } from './route-settings-model';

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

describe('validateThrottling', () => {
  it('should accept a whole burst limit and a decimal rate limit', () => {
    expect(validateThrottling('5000', '1000.5')).toEqual({});
  });

  it('should refuse blank, negative and fractional burst limits', () => {
    expect(validateThrottling('', '-1')).toEqual({
      burstLimit: expect.any(String),
      rateLimit: expect.any(String),
    });
    expect(validateThrottling('1.5', '1').burstLimit).toBeDefined();
  });
});
