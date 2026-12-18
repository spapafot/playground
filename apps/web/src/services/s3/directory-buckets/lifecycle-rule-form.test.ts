import { describe, expect, it } from 'vitest';

import { EMPTY_RULE_DRAFT, ruleDraftErrors, toRule } from './lifecycle-rule-form';

const DRAFT = { ...EMPTY_RULE_DRAFT, id: 'logs', expiresObjects: true, expirationDays: '7' };

describe('lifecycle rule form', () => {
  it('should drop the filters when the rule applies to all objects', () => {
    const rule = toRule({
      ...DRAFT,
      isFiltered: false,
      prefix: 'logs/',
      hasMinimumSize: true,
      minimumSize: '10',
    });

    expect(rule).toMatchObject({ prefix: '', objectSizeGreaterThan: null, expirationDays: 7 });
  });

  it('should ask for a filter when the scope is limited without one', () => {
    expect(ruleDraftErrors(DRAFT, []).prefix).toContain('Enter a prefix or an object size');
  });

  it('should refuse a maximum size that is not larger than the minimum', () => {
    const errors = ruleDraftErrors(
      {
        ...DRAFT,
        hasMinimumSize: true,
        minimumSize: '10',
        hasMaximumSize: true,
        maximumSize: '10',
      },
      [],
    );

    expect(errors.maximumSize).toBe('The maximum object size must be larger than the minimum.');
  });

  it('should refuse to delete incomplete uploads by object size', () => {
    const errors = ruleDraftErrors(
      { ...DRAFT, hasMinimumSize: true, minimumSize: '1', abortsUploads: true, abortDays: '2' },
      [],
    );

    expect(errors.abortDays).toBe('Incomplete multipart uploads can only be filtered by prefix.');
  });
});
