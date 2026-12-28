import { describe, expect, it } from 'vitest';

import {
  formatImageStatus,
  formatLifecycleAction,
  formatLifecycleCount,
  lifecycleRulesOf,
  newLifecycleRuleValues,
  toLifecyclePolicyText,
  toLifecycleRule,
  toLifecycleRuleValues,
  validateLifecycleRule,
  type LifecycleRule,
  type LifecycleRuleValues,
} from './lifecycle-model';

const ANY_RULE: LifecycleRule = {
  rulePriority: 5,
  selection: { tagStatus: 'any', countType: 'imageCountMoreThan', countNumber: 10 },
  action: { type: 'expire' },
};
const PREFIX_RULE: LifecycleRule = {
  rulePriority: 1,
  description: 'Old builds',
  selection: {
    tagStatus: 'tagged',
    tagPrefixList: ['dev', 'test'],
    countType: 'sinceImagePushed',
    countUnit: 'days',
    countNumber: 1,
  },
  action: { type: 'expire' },
};
const VALUES: LifecycleRuleValues = {
  priority: '2',
  description: '',
  imageStatus: 'untagged',
  tags: '',
  countType: 'sinceImagePushed',
  count: '14',
  action: 'expire',
};

describe('lifecycle policy model', () => {
  it('should turn the form into a rule and back without losing a field', () => {
    expect(toLifecycleRule(toLifecycleRuleValues(PREFIX_RULE))).toEqual(PREFIX_RULE);
    expect(toLifecycleRule(toLifecycleRuleValues(ANY_RULE))).toEqual(ANY_RULE);
    const archiveRule: LifecycleRule = {
      ...ANY_RULE,
      action: { type: 'transition', targetStorageClass: 'archive' },
    };
    expect(toLifecycleRule(toLifecycleRuleValues(archiveRule))).toEqual(archiveRule);
  });

  it('should keep the storage class that another client stored in an edited rule', () => {
    const stored: LifecycleRule = {
      ...ANY_RULE,
      selection: { ...ANY_RULE.selection, storageClass: 'standard' },
    };

    const edited = toLifecycleRule({ ...toLifecycleRuleValues(stored), count: '5' }, stored);

    expect(edited.selection).toEqual({ ...stored.selection, countNumber: 5 });
  });

  it('should write tag patterns for wildcard matching', () => {
    // Act
    const rule = toLifecycleRule({ ...VALUES, imageStatus: 'pattern', tags: ' dev-* ,*-test, ' });

    // Assert
    expect(rule.selection).toMatchObject({
      tagStatus: 'tagged',
      tagPatternList: ['dev-*', '*-test'],
    });
    expect(rule.selection).not.toHaveProperty('tagPrefixList');
  });

  it('should store the rules by priority and start a new one after them', () => {
    // Act
    const text = toLifecyclePolicyText([ANY_RULE, PREFIX_RULE]);

    // Assert
    expect(lifecycleRulesOf(text)).toEqual([PREFIX_RULE, ANY_RULE]);
    expect(newLifecycleRuleValues([ANY_RULE, PREFIX_RULE]).priority).toBe('6');
  });

  it.each([null, undefined, 'not json', '{"rules":1}'])('should read no rules from %s', (text) => {
    expect(lifecycleRulesOf(text)).toEqual([]);
  });

  it.each<[Partial<LifecycleRuleValues>, Record<string, string>]>([
    [{ priority: '0' }, { priority: 'Enter a whole number of 1 or more.' }],
    [{ priority: '1.5' }, { priority: 'Enter a whole number of 1 or more.' }],
    [{ priority: '1' }, { priority: 'Another rule already has this priority.' }],
    [{ priority: '6' }, { priority: 'Enter a number below 5, the rule for images of any status.' }],
    [{ imageStatus: 'any' }, { priority: 'Rule 5 already selects images of any status.' }],
    [{ imageStatus: 'prefix' }, { tags: 'Enter a tag prefix.' }],
    [{ imageStatus: 'pattern', tags: ' , ' }, { tags: 'Enter a tag pattern.' }],
    [
      { imageStatus: 'prefix', tags: 'dev-*' },
      { tags: 'Tag prefixes use letters, numbers and _.-, up to 128 characters each.' },
    ],
    [
      { imageStatus: 'pattern', tags: '*a*b*c*d*' },
      { tags: 'A tag pattern has at most 4 wildcards.' },
    ],
    [{ count: '' }, { count: 'Enter a whole number of 1 or more.' }],
  ])('should refuse %j', (changes, expected) => {
    const errors = validateLifecycleRule({ ...VALUES, ...changes }, [PREFIX_RULE, ANY_RULE]);
    expect(errors).toMatchObject(expected);
  });

  it('should accept a valid rule and ask that a rule for any image comes last', () => {
    // Arrange
    const anyValues = toLifecycleRuleValues({ ...ANY_RULE, rulePriority: 2 });

    // Assert
    expect(Object.values(validateLifecycleRule(VALUES, [PREFIX_RULE])).some(Boolean)).toBe(false);
    expect(validateLifecycleRule(anyValues, [{ ...PREFIX_RULE, rulePriority: 3 }]).priority).toBe(
      'A rule for images of any status must have the highest number.',
    );
  });

  it('should describe what a rule selects', () => {
    expect(formatImageStatus(PREFIX_RULE)).toBe('Tagged (prefix matching): dev, test');
    expect(formatImageStatus(ANY_RULE)).toBe('Any');
    expect(formatLifecycleCount(PREFIX_RULE)).toBe('1 day since pushed');
    expect(formatLifecycleCount(ANY_RULE)).toBe('More than 10');
    expect(formatLifecycleAction('EXPIRE')).toBe('Expire');
    expect(formatLifecycleAction('transition')).toBe('Archive');
  });
});
