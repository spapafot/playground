import { describe, expect, it } from 'vitest';
import { buildExpressions, type FilterCondition, type ItemFilter } from './dynamodb-expressions.js';

function filter(changes: Partial<ItemFilter>): ItemFilter {
  return { attributeName: 'color', condition: 'EQ', type: 'S', value: 'red', ...changes };
}

describe('buildExpressions', () => {
  it('should return no expressions when there are no filters, keys or projection', () => {
    // Act
    const expressions = buildExpressions({ filters: [] });

    // Assert
    expect(expressions).toEqual({});
  });

  it.each<[FilterCondition, string]>([
    ['EQ', '#n0 = :v0'],
    ['NE', '#n0 <> :v0'],
    ['LT', '#n0 < :v0'],
    ['LE', '#n0 <= :v0'],
    ['GT', '#n0 > :v0'],
    ['GE', '#n0 >= :v0'],
    ['CONTAINS', 'contains(#n0, :v0)'],
    ['NOT_CONTAINS', 'NOT contains(#n0, :v0)'],
    ['BEGINS_WITH', 'begins_with(#n0, :v0)'],
  ])('should write the %s condition as "%s"', (condition, expected) => {
    // Act
    const expressions = buildExpressions({ filters: [filter({ condition })] });

    // Assert
    expect(expressions).toEqual({
      FilterExpression: expected,
      ExpressionAttributeNames: { '#n0': 'color' },
      ExpressionAttributeValues: { ':v0': { S: 'red' } },
    });
  });

  it('should write BETWEEN with two values', () => {
    // Act
    const expressions = buildExpressions({
      filters: [
        filter({ attributeName: 'age', condition: 'BETWEEN', type: 'N', value: '1', value2: '9' }),
      ],
    });

    // Assert
    expect(expressions.FilterExpression).toBe('#n0 BETWEEN :v0 AND :v1');
    expect(expressions.ExpressionAttributeValues).toEqual({ ':v0': { N: '1' }, ':v1': { N: '9' } });
  });

  it('should add no value for EXISTS and NOT_EXISTS, since DynamoDB rejects unused values', () => {
    // Act
    const expressions = buildExpressions({
      filters: [
        filter({ condition: 'EXISTS', value: 'ignored' }),
        filter({ attributeName: 'size', condition: 'NOT_EXISTS' }),
      ],
    });

    // Assert
    expect(expressions).toEqual({
      FilterExpression: 'attribute_exists(#n0) AND attribute_not_exists(#n1)',
      ExpressionAttributeNames: { '#n0': 'color', '#n1': 'size' },
    });
  });

  it('should type filter values as number, binary, boolean and null', () => {
    // Act
    const expressions = buildExpressions({
      filters: [
        filter({ attributeName: 'count', type: 'N', value: ' 42 ' }),
        filter({ attributeName: 'data', type: 'B', value: 'AAE=' }),
        filter({ attributeName: 'active', type: 'BOOL', value: 'True' }),
        filter({ attributeName: 'gone', type: 'NULL', value: undefined }),
      ],
    });

    // Assert
    expect(expressions.ExpressionAttributeValues).toEqual({
      ':v0': { N: '42' },
      ':v1': { B: new Uint8Array([0, 1]) },
      ':v2': { BOOL: true },
      ':v3': { NULL: true },
    });
  });

  it('should reuse one name placeholder for an attribute used twice', () => {
    // Act
    const expressions = buildExpressions({
      filters: [filter({ condition: 'BEGINS_WITH' }), filter({ condition: 'NE', value: 'redish' })],
      projection: ['color', 'size'],
    });

    // Assert
    expect(expressions.FilterExpression).toBe('begins_with(#n0, :v0) AND #n0 <> :v1');
    expect(expressions.ProjectionExpression).toBe('#n0, #n1');
    expect(expressions.ExpressionAttributeNames).toEqual({ '#n0': 'color', '#n1': 'size' });
  });

  it('should build a key condition typed by the key schema with a sort key BETWEEN', () => {
    // Act
    const expressions = buildExpressions({
      keyCondition: {
        partitionKey: { name: 'pk', type: 'S' },
        partitionKeyValue: 'user#1',
        sortKey: { name: 'sk', type: 'N' },
        sortKeyCondition: { condition: 'BETWEEN', value: '2', value2: '4' },
      },
    });

    // Assert
    expect(expressions).toEqual({
      KeyConditionExpression: '#n0 = :v0 AND #n1 BETWEEN :v1 AND :v2',
      ExpressionAttributeNames: { '#n0': 'pk', '#n1': 'sk' },
      ExpressionAttributeValues: { ':v0': { S: 'user#1' }, ':v1': { N: '2' }, ':v2': { N: '4' } },
    });
  });

  it('should share placeholders between the key condition and the filters', () => {
    // Act
    const expressions = buildExpressions({
      keyCondition: { partitionKey: { name: 'pk', type: 'N' }, partitionKeyValue: '7' },
      filters: [filter({})],
    });

    // Assert
    expect(expressions.KeyConditionExpression).toBe('#n0 = :v0');
    expect(expressions.FilterExpression).toBe('#n1 = :v1');
    expect(expressions.ExpressionAttributeValues).toEqual({
      ':v0': { N: '7' },
      ':v1': { S: 'red' },
    });
  });

  it.each([
    ['a number filter with text', filter({ type: 'N', value: 'many' }), /is not a number/],
    ['a boolean filter with text', filter({ type: 'BOOL', value: 'yes' }), /use true or false/],
    ['a binary filter that is not base64', filter({ type: 'B', value: '***' }), /is not base64/],
    ['a comparison without a value', filter({ value: undefined }), /enter a value/],
    ['BETWEEN without an upper bound', filter({ condition: 'BETWEEN' }), /upper bound/],
  ])('should reject %s with a 400 validation error', (_description, invalidFilter, message) => {
    // Act
    const build = () => buildExpressions({ filters: [invalidFilter] });

    // Assert
    expect(build).toThrow(message);
    expect(build).toThrow(expect.objectContaining({ $metadata: { httpStatusCode: 400 } }));
  });

  it('should reject a sort key condition when the table has no sort key', () => {
    // Act
    const build = () =>
      buildExpressions({
        keyCondition: {
          partitionKey: { name: 'pk', type: 'S' },
          partitionKeyValue: 'a',
          sortKeyCondition: { condition: 'EQ', value: '1' },
        },
      });

    // Assert
    expect(build).toThrow('This table or index has no sort key.');
  });
});
