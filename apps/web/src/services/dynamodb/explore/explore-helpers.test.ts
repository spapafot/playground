import { describe, expect, it } from 'vitest';

import type { Item, VectorIndex } from '../dynamodb-types';
import type { ItemColumn } from './item-display';
import { itemsToCsv } from './items-csv';
import { formatScore, parseVector, validateVectorSearch } from './vector-search-form';

const VECTOR_INDEX: VectorIndex = {
  name: 'by-embedding',
  status: 'ACTIVE',
  vectorAttribute: 'embedding',
  dimensions: 3,
  distanceFunction: 'COSINE',
  projectionType: 'ALL',
  nonKeyAttributes: [],
  sizeBytes: 0,
  itemCount: 0,
};

describe('itemsToCsv', () => {
  it('should write a header row and one row per item, quoting values that need it', () => {
    // Arrange
    const columns: ItemColumn[] = ['pk', 'note', 'tags'].map((attributeName) => ({
      attributeName,
      keyAttribute: null,
    }));
    const items: Item[] = [
      { pk: { S: 'a' }, note: { S: 'says "hi", twice' }, tags: { SS: ['x'] } },
      { pk: { S: 'b' } },
    ];

    // Act
    const csv = itemsToCsv(items, columns);

    // Assert
    expect(csv).toBe(
      ['pk,note,tags', 'a,"says ""hi"", twice","{""SS"":[""x""]}"', 'b,,'].join('\r\n'),
    );
  });

  it('should keep cells that start like a formula from running in a spreadsheet', () => {
    // Arrange
    const columns: ItemColumn[] = ['pk', 'amount'].map((attributeName) => ({
      attributeName,
      keyAttribute: null,
    }));
    const items: Item[] = [
      { pk: { S: '=HYPERLINK("http://example.com")' }, amount: { N: '-5' } },
      { pk: { S: '+1+cmd' }, amount: { N: '1e-3' } },
      { pk: { S: '-2+3' }, amount: { S: '@SUM(A1:A2)' } },
    ];

    // Act
    const csv = itemsToCsv(items, columns);

    // Assert
    expect(csv).toBe(
      [
        'pk,amount',
        '"\'=HYPERLINK(""http://example.com"")",-5',
        "'+1+cmd,1e-3",
        "'-2+3,'@SUM(A1:A2)",
      ].join('\r\n'),
    );
  });
});

describe('parseVector', () => {
  it('should return the numbers of a vector with the index dimensions', () => {
    // Act
    const vector = parseVector('[0.1, 0.2, 0.3]', 3);

    // Assert
    expect(vector).toEqual([0.1, 0.2, 0.3]);
  });

  it('should explain a vector with the wrong number of dimensions', () => {
    // Act
    const vector = parseVector('[0.1, 0.2]', 3);

    // Assert
    expect(vector).toBe('The index has 3 dimensions. The vector has 2 numbers.');
  });

  it('should refuse text that is not an array of numbers', () => {
    // Act
    const vector = parseVector('["a"]', 1);

    // Assert
    expect(vector).toBe('Enter the vector as a JSON array of numbers, such as [0.1, 0.2, 0.3].');
  });
});

describe('formatScore', () => {
  it('should round a score to four significant digits', () => {
    // Act
    const scores = [formatScore(0.14142136361300808), formatScore(12.3456789), formatScore(1)];

    // Assert
    expect(scores).toEqual(['0.1414', '12.35', '1']);
  });

  it('should show "-" without a score', () => {
    // Act
    const score = formatScore(null);

    // Assert
    expect(score).toBe('-');
  });
});

describe('validateVectorSearch', () => {
  it('should refuse more than 100 results', () => {
    // Act
    const errors = validateVectorSearch(
      { indexName: 'by-embedding', vector: '[1, 2, 3]', topK: '101' },
      VECTOR_INDEX,
    );

    // Assert
    expect(errors).toEqual({ vector: undefined, topK: 'Enter a whole number from 1 to 100.' });
  });
});
