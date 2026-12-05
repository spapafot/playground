import { describe, expect, it } from 'vitest';

import { filteredListPath, filterQueryFromSearchParams } from './url-filter-query';

const PROPERTIES = [
  { key: 'state', propertyLabel: 'Instance state', groupValuesLabel: 'Instance state values' },
  { key: 'instanceType', propertyLabel: 'Instance type', groupValuesLabel: 'Instance type values' },
];

describe('filterQueryFromSearchParams', () => {
  it('should turn each parameter named like a property into an equals token', () => {
    // Arrange
    const searchParams = new URLSearchParams('state=running&instanceType=t3.micro');

    // Act
    const query = filterQueryFromSearchParams(searchParams, PROPERTIES);

    // Assert
    expect(query).toEqual({
      operation: 'and',
      tokens: [
        { propertyKey: 'state', operator: '=', value: 'running' },
        { propertyKey: 'instanceType', operator: '=', value: 't3.micro' },
      ],
    });
  });

  it('should ignore parameters that are not properties and empty values', () => {
    // Arrange
    const searchParams = new URLSearchParams('tab=zones&state=');

    // Act
    const query = filterQueryFromSearchParams(searchParams, PROPERTIES);

    // Assert
    expect(query).toEqual({ operation: 'and', tokens: [] });
  });
});

describe('filteredListPath', () => {
  it('should add the filters as query parameters', () => {
    expect(filteredListPath('/ec2/instances', { state: 'running' })).toBe(
      '/ec2/instances?state=running',
    );
  });

  it('should leave the path alone without filters', () => {
    expect(filteredListPath('/ec2/instances', {})).toBe('/ec2/instances');
  });
});
