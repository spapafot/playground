import { describe, expect, it } from 'vitest';

import { catalogModels, claudeSonnet, commandLight, novaMicro } from '../catalog-test-data';
import {
  applyFilters,
  buildFacets,
  hasFilters,
  matchesModelText,
  NO_FILTERS,
} from './model-catalog-filters';

describe('buildFacets', () => {
  it('should count providers by name and modalities in the console order', () => {
    // Act
    const facets = buildFacets(catalogModels);

    // Assert
    expect(facets.providers).toEqual([
      { value: 'Amazon', count: 2 },
      { value: 'Anthropic', count: 1 },
      { value: 'Cohere', count: 1 },
    ]);
    expect(facets.inputModalities).toEqual([
      { value: 'TEXT', count: 4 },
      { value: 'IMAGE', count: 1 },
    ]);
    expect(facets.outputModalities).toEqual([
      { value: 'TEXT', count: 3 },
      { value: 'EMBEDDING', count: 1 },
    ]);
  });
});

describe('applyFilters', () => {
  it('should keep every model when nothing is checked', () => {
    // Act
    const models = applyFilters(catalogModels, NO_FILTERS);

    // Assert
    expect(models).toEqual(catalogModels);
    expect(hasFilters(NO_FILTERS)).toBe(false);
  });

  it('should match any option within a group and every group that has one', () => {
    // Arrange
    const filters = {
      providers: ['Anthropic', 'Cohere'],
      inputModalities: [],
      outputModalities: ['TEXT'],
    };

    // Act
    const models = applyFilters(catalogModels, filters);

    // Assert
    expect(models).toEqual([claudeSonnet, commandLight]);
    expect(hasFilters(filters)).toBe(true);
  });
});

describe('matchesModelText', () => {
  it.each([
    ['nova', true],
    ['AMAZON.NOVA-MICRO', true],
    ['amazon', true],
    ['claude', false],
    ['  ', true],
  ])('should match "%s": %s', (text, expected) => {
    // Act
    const matches = matchesModelText(novaMicro, text);

    // Assert
    expect(matches).toBe(expected);
  });
});
