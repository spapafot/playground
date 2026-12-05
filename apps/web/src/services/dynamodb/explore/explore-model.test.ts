import { describe, expect, it } from 'vitest';

import {
  buildOperation,
  createDefaultFormValues,
  createFilterRow,
  hasExploreErrors,
  validateExploreForm,
  withLimit,
  type ExploreFormValues,
  type FilterRow,
} from './explore-model';
import type { KeySchema } from './item-keys';

const PAGE_SIZE = 50;
const KEY_SCHEMA: KeySchema = {
  partitionKey: { name: 'pk', type: 'S' },
  sortKey: { name: 'sk', type: 'N' },
};

function filterRow(changes: Partial<FilterRow>): FilterRow {
  return { ...createFilterRow(), ...changes };
}

function formValues(changes: Partial<ExploreFormValues>): ExploreFormValues {
  return { ...createDefaultFormValues(), ...changes };
}

describe('explore model', () => {
  describe('buildOperation', () => {
    it('should build a plain scan from the defaults and skip the blank filter row', () => {
      // Act
      const operation = buildOperation(createDefaultFormValues(), PAGE_SIZE);

      // Assert
      expect(operation).toEqual({ kind: 'scan', input: { filters: [], limit: PAGE_SIZE } });
    });

    it('should map filter rows, the index and the projection into the scan input', () => {
      // Arrange
      const values = formValues({
        indexName: 'by-color',
        projection: 'specific',
        attributeNames: 'pk, color , ',
        filters: [
          filterRow({
            attributeName: 'age',
            condition: 'BETWEEN',
            type: 'N',
            value: '1',
            value2: '9',
          }),
          filterRow({ attributeName: ' color ', condition: 'EXISTS', value: 'ignored' }),
          filterRow({ attributeName: 'active', condition: 'EQ', type: 'BOOL', value: 'TRUE' }),
          filterRow({ attributeName: 'gone', condition: 'NE', type: 'NULL' }),
        ],
      });

      // Act
      const operation = buildOperation(values, PAGE_SIZE);

      // Assert
      expect(operation).toEqual({
        kind: 'scan',
        input: {
          indexName: 'by-color',
          projection: ['pk', 'color'],
          limit: PAGE_SIZE,
          filters: [
            { attributeName: 'age', condition: 'BETWEEN', type: 'N', value: '1', value2: '9' },
            { attributeName: 'color', condition: 'EXISTS', type: 'S' },
            { attributeName: 'active', condition: 'EQ', type: 'BOOL', value: 'true' },
            { attributeName: 'gone', condition: 'NE', type: 'NULL' },
          ],
        },
      });
    });

    it('should build a query with the sort key condition and the sort order', () => {
      // Arrange
      const values = formValues({
        operation: 'query',
        partitionKeyValue: 'user#1',
        sortKeyCondition: 'BETWEEN',
        sortKeyValue: '2',
        sortKeyValue2: '4',
        sortDescending: true,
      });

      // Act
      const operation = buildOperation(values, PAGE_SIZE);

      // Assert
      expect(operation).toEqual({
        kind: 'query',
        input: {
          filters: [],
          limit: PAGE_SIZE,
          partitionKeyValue: 'user#1',
          sortKey: { condition: 'BETWEEN', value: '2', value2: '4' },
          scanIndexForward: false,
        },
      });
    });

    it('should leave out the sort key condition while its value is empty', () => {
      // Arrange
      const values = formValues({ operation: 'query', partitionKeyValue: 'user#1' });

      // Act
      const operation = buildOperation(values, PAGE_SIZE);

      // Assert
      expect(operation.kind === 'query' && operation.input.sortKey).toBeUndefined();
    });
  });

  describe('validateExploreForm', () => {
    it('should accept the defaults', () => {
      // Act
      const errors = validateExploreForm(createDefaultFormValues(), KEY_SCHEMA);

      // Assert
      expect(hasExploreErrors(errors)).toBe(false);
    });

    it('should require a partition key value and a numeric sort key for a query', () => {
      // Arrange
      const values = formValues({ operation: 'query', sortKeyValue: 'abc' });

      // Act
      const errors = validateExploreForm(values, KEY_SCHEMA);

      // Assert
      expect(errors.partitionKeyValue).toBe('Enter a value for pk.');
      expect(errors.sortKeyValue).toBe('Enter a number.');
      expect(hasExploreErrors(errors)).toBe(true);
    });

    it('should check filter values against their type and condition', () => {
      // Arrange
      const numberRow = filterRow({ attributeName: 'age', type: 'N', value: 'old' });
      const booleanRow = filterRow({ attributeName: 'ok', type: 'BOOL', value: 'yes' });
      const orderedBooleanRow = filterRow({ attributeName: 'ok', condition: 'GT', type: 'BOOL' });
      const unnamedRow = filterRow({ value: 'x' });
      const values = formValues({
        filters: [numberRow, booleanRow, orderedBooleanRow, unnamedRow],
      });

      // Act
      const errors = validateExploreForm(values, KEY_SCHEMA);

      // Assert
      expect(errors.filters[numberRow.id]?.value).toBe('Enter a number.');
      expect(errors.filters[booleanRow.id]?.value).toBe('Enter true or false.');
      expect(errors.filters[orderedBooleanRow.id]?.value).toBe(
        'This condition needs a String, Number or Binary value.',
      );
      expect(errors.filters[unnamedRow.id]?.attributeName).toBe('Enter an attribute name.');
    });

    it('should require attribute names for the specific projection', () => {
      // Arrange
      const values = formValues({ projection: 'specific', attributeNames: ' , ' });

      // Act
      const errors = validateExploreForm(values, KEY_SCHEMA);

      // Assert
      expect(errors.attributeNames).toBe('Enter at least one attribute name.');
    });
  });

  describe('withLimit', () => {
    it('should keep the operation and change only the page size', () => {
      // Arrange
      const operation = buildOperation(formValues({ indexName: 'by-color' }), PAGE_SIZE);

      // Act
      const resized = withLimit(operation, 100);

      // Assert
      expect(resized).toEqual({
        kind: 'scan',
        input: { indexName: 'by-color', filters: [], limit: 100 },
      });
    });
  });
});
