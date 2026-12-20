import { describe, expect, it } from 'vitest';

import {
  MATH_TEMPLATES,
  argumentError,
  insightsQueryFor,
  lambdaExpression,
  searchExpression,
} from './graph-expressions';
import { BROWSE_ROOT } from './metrics-model';

const NAMESPACE = 'Playground/orders';
const metrics = [
  { namespace: NAMESPACE, metricName: 'Latency', dimensions: [{ name: 'Api', value: 'a' }] },
  { namespace: NAMESPACE, metricName: 'Latency', dimensions: [{ name: 'Api', value: 'b' }] },
  { namespace: NAMESPACE, metricName: 'Errors', dimensions: [] },
];

describe('graph expressions', () => {
  describe('searchExpression', () => {
    it('should search a dimension set as a schema with the search text', () => {
      const location = { namespace: NAMESPACE, dimensionSetKey: 'Api' };

      expect(searchExpression(location, 'Latency')).toBe(
        `SEARCH('{"${NAMESPACE}","Api"} Latency', 'Average', 300)`,
      );
    });

    it('should search every dimension set of a namespace by its name', () => {
      const location = { namespace: NAMESPACE, dimensionSetKey: null };

      expect(searchExpression(location, '')).toBe(
        `SEARCH('Namespace="${NAMESPACE}"', 'Average', 300)`,
      );
    });

    it('should search only metrics without dimensions for that dimension set', () => {
      const location = { namespace: NAMESPACE, dimensionSetKey: '' };

      expect(searchExpression(location, '')).toBe(`SEARCH('{"${NAMESPACE}"}', 'Average', 300)`);
    });

    it('should answer null without a namespace or text, or with a single quote', () => {
      expect(searchExpression(BROWSE_ROOT, '  ')).toBeNull();
      expect(searchExpression(BROWSE_ROOT, "o'rders")).toBeNull();
      expect(searchExpression(BROWSE_ROOT, 'orders')).toBe("SEARCH('orders', 'Average', 300)");
    });
  });

  describe('insightsQueryFor', () => {
    it('should fill in the namespace, the only metric name and the dimension set', () => {
      // Act
      const query = insightsQueryFor(metrics, { namespace: NAMESPACE, dimensionSetKey: 'Api' }, '');

      // Assert
      expect(query).toMatchObject({
        namespace: NAMESPACE,
        metricName: 'Latency',
        groupBy: ['Api'],
      });
    });

    it('should leave the metric to choose when the view has several names', () => {
      const query = insightsQueryFor(metrics, { namespace: NAMESPACE, dimensionSetKey: null }, '');

      expect(query).toMatchObject({ namespace: NAMESPACE, metricName: '', groupBy: [] });
    });
  });

  describe('lambdaExpression', () => {
    it('should quote strings and keep numbers and booleans bare', () => {
      // Act
      const expression = lambdaExpression(' orders-source ', [
        { type: 'string', value: 'orders' },
        { type: 'number', value: ' 2.5 ' },
        { type: 'boolean', value: 'false' },
      ]);

      // Assert
      expect(expression).toBe("LAMBDA('orders-source', 'orders', 2.5, false)");
    });

    it('should refuse numbers that are not numbers and strings with a single quote', () => {
      expect(argumentError({ type: 'number', value: 'five' })).toBe(
        'Enter a number, such as 5 or 2.5.',
      );
      expect(argumentError({ type: 'string', value: "o'rders" })).toBe(
        'Arguments cannot hold a single quote.',
      );
      expect(argumentError({ type: 'string', value: 'orders' })).toBeUndefined();
    });
  });

  describe('MATH_TEMPLATES', () => {
    it('should fill in the graphed metric ids', () => {
      const byId = Object.fromEntries(
        MATH_TEMPLATES.map((template) => [template.id, template.expression(['m2', 'm3'])]),
      );

      expect(byId).toMatchObject({
        sum: 'SUM(METRICS())',
        rate: 'RATE(m2)',
        percentage: 'm2 * 100 / (m2 + m3)',
      });
    });
  });
});
