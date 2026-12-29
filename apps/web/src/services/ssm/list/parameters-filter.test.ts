import { describe, expect, it } from 'vitest';

import { parameterFolders, toFilters } from './parameters-filter';

describe('toFilters', () => {
  it('should write each token in the format of Parameter Store', () => {
    // Act
    const filters = toFilters({
      operation: 'and',
      tokens: [
        { propertyKey: 'Name', operator: '^', value: '/app' },
        { operator: ':', value: ' url ' },
        { propertyKey: 'OneLevel', operator: '=', value: 'app/prod' },
        { propertyKey: 'Recursive', operator: '=', value: '/app/' },
        { propertyKey: 'TagKey', operator: '=', value: 'team' },
        { propertyKey: 'Type', operator: '=', value: 'SecureString' },
        { propertyKey: 'Type', operator: '=', value: '' },
      ],
    });

    // Assert
    expect(filters).toEqual([
      { key: 'Name', option: 'BeginsWith', values: ['/app'] },
      { key: 'Name', option: 'Contains', values: ['url'] },
      { key: 'Path', option: 'OneLevel', values: ['/app/prod'] },
      { key: 'Path', option: 'Recursive', values: ['/app/'] },
      { key: 'tag:team' },
      { key: 'Type', option: 'Equals', values: ['SecureString'] },
    ]);
  });
});

describe('parameterFolders', () => {
  it('should list every level once and nothing for a name without levels', () => {
    expect(parameterFolders(['/app/prod/url', '/app/prod/port', '/app/name', 'key'])).toEqual([
      '/app/',
      '/app/prod/',
    ]);
  });
});
