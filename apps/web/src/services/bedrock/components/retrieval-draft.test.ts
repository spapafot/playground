import { describe, expect, it } from 'vitest';

import {
  DEFAULT_RETRIEVAL_DRAFT,
  hasRetrievalErrors,
  type RetrievalDraft,
  toRetrievalSettings,
  validateRetrievalDraft,
} from './retrieval-draft';

function filterDraft(filterOperator: string, filterValue: string): RetrievalDraft {
  return { ...DEFAULT_RETRIEVAL_DRAFT, filterKey: 'year', filterOperator, filterValue };
}

describe('toRetrievalSettings', () => {
  it('should leave everything to Bedrock when nothing was changed', () => {
    // Assert
    expect(toRetrievalSettings(DEFAULT_RETRIEVAL_DRAFT)).toEqual({});
    expect(hasRetrievalErrors(DEFAULT_RETRIEVAL_DRAFT)).toBe(false);
  });

  it.each([
    ['equals', '2026', 2026],
    ['equals', 'true', true],
    ['equals', '"2026"', '2026'],
    ['notEquals', 'draft', 'draft'],
    ['greaterThan', '-1.5', -1.5],
    ['startsWith', '2026', '2026'],
    ['startsWith', '"2026"', '2026'],
    ['in', 'a, b,,c ', ['a', 'b', 'c']],
    ['in', 'rail, 1901,"5",true', ['rail', 1901, '5', true]],
    ['notIn', '"Athens, Greece" , "a" b, 5" pipe', ['Athens, Greece', '"a" b', '5" pipe']],
  ])('should send the value of %s %s with its type', (operator, text, value) => {
    // Assert
    expect(toRetrievalSettings(filterDraft(operator, text)).filter).toEqual({
      key: 'year',
      operator,
      value,
    });
  });

  it('should send the search type only while the default is overridden', () => {
    // Arrange
    const draft: RetrievalDraft = {
      ...DEFAULT_RETRIEVAL_DRAFT,
      searchType: 'SEMANTIC',
      numberOfResults: '7',
    };

    // Assert
    expect(toRetrievalSettings(draft)).toEqual({ numberOfResults: 7 });
    expect(toRetrievalSettings({ ...draft, overridesSearch: true })).toEqual({
      numberOfResults: 7,
      searchType: 'SEMANTIC',
    });
  });
});

describe('validateRetrievalDraft', () => {
  it.each(['0', '101', '2.5'])('should refuse %s source chunks', (numberOfResults) => {
    // Assert
    expect(
      validateRetrievalDraft({ ...DEFAULT_RETRIEVAL_DRAFT, numberOfResults }).numberOfResults,
    ).toBeDefined();
  });

  it('should ask for the parts that a filter lacks', () => {
    // Assert
    expect(validateRetrievalDraft({ ...DEFAULT_RETRIEVAL_DRAFT, filterKey: 'year' })).toMatchObject(
      { filterOperator: 'Select an operator.', filterValue: 'Enter a value.' },
    );
  });

  it('should refuse text for an operator that compares numbers', () => {
    // Assert
    expect(validateRetrievalDraft(filterDraft('lessThan', 'old')).filterValue).toBeDefined();
    expect(validateRetrievalDraft(filterDraft('in', ' , ')).filterValue).toBeDefined();
  });

  it.each([
    ['equals', '""'],
    ['in', 'a, ""'],
  ])('should refuse an empty text in quotes for %s', (operator, value) => {
    // Assert
    expect(validateRetrievalDraft(filterDraft(operator, value)).filterValue).toBeDefined();
  });
});
