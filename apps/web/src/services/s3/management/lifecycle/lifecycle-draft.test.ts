import { describe, expect, it } from 'vitest';

import { createLifecycleRule } from '../management-test-data';
import {
  getLifecycleErrors,
  hasLifecycleErrors,
  toLifecycleDraft,
  toLifecycleRule,
} from './lifecycle-draft';
import {
  describeCurrentActions,
  describeLifecycleFilter,
  describeNoncurrentActions,
  getNoncurrentVersionTimeline,
} from './lifecycle-summary';

describe('lifecycle rule drafts', () => {
  it('should send an unchanged rule back as it was', () => {
    const { usesDates, ...rule } = createLifecycleRule({
      filter: { prefix: 'a/', tags: { k: 'v' }, minObjectSize: 2048, maxObjectSize: 5_000_001 },
      noncurrentTransitions: [{ days: 10, storageClass: 'GLACIER', newerVersions: 2 }],
      noncurrentExpiration: { days: 100, newerVersions: null },
    });

    const draft = toLifecycleDraft({ ...rule, usesDates });

    expect(toLifecycleRule(draft)).toEqual(rule);
    expect(hasLifecycleErrors(getLifecycleErrors(draft, []))).toBe(false);
  });

  it('should drop the settings of actions that were turned off', () => {
    const draft = toLifecycleDraft(createLifecycleRule());

    const rule = toLifecycleRule({
      ...draft,
      actions: { ...draft.actions, transitionCurrent: false },
    });

    expect(rule.transitions).toEqual([]);
    expect(rule.expirationDays).toBe(365);
  });

  it('should ask to acknowledge a rule for the whole bucket', () => {
    const draft = toLifecycleDraft(createLifecycleRule());

    const errors = getLifecycleErrors(
      { ...draft, filter: { ...draft.filter, appliesToAll: true } },
      [],
    );

    expect(errors.acknowledgement).toBeDefined();
  });

  it('should refuse clean-up actions on a rule that filters by size', () => {
    const draft = toLifecycleDraft(createLifecycleRule({ abortIncompleteUploadsDays: 7 }));

    const errors = getLifecycleErrors({ ...draft, minObjectSize: { value: '5', unit: 'MB' } }, []);

    expect(errors.cleanUp).toContain('not supported');
  });

  it('should refuse days that are not a whole number', () => {
    const draft = toLifecycleDraft(createLifecycleRule());

    const errors = getLifecycleErrors(
      { ...draft, expirationDays: '0', transitions: [{ ...draft.transitions[0]!, days: '1.5' }] },
      [],
    );

    expect(errors.expirationDays).toBeDefined();
    expect(errors.transitions[0]?.days).toBeDefined();
  });
});

describe('lifecycle rule summaries', () => {
  it('should put the actions on versions into words', () => {
    const rule = createLifecycleRule({
      transitions: [
        { days: 30, storageClass: 'STANDARD_IA' },
        { days: 90, storageClass: 'DEEP_ARCHIVE' },
      ],
      noncurrentExpiration: { days: 100, newerVersions: 3 },
    });

    expect(describeCurrentActions(rule)).toBe(
      'Transition to Standard-IA, then Glacier Deep Archive, then expire',
    );
    expect(describeNoncurrentActions(rule)).toBe('Permanently delete');
    expect(getNoncurrentVersionTimeline(rule)[1]).toEqual({
      day: 100,
      text:
        '3 newest noncurrent versions are retained. All other noncurrent versions are ' +
        'permanently deleted',
    });
  });

  it('should not call a size filter the entire bucket', () => {
    const filter = { prefix: '', tags: {}, minObjectSize: 131_072, maxObjectSize: null };

    expect(describeLifecycleFilter(filter)).toEqual(['Larger than 128 KB']);
    expect(describeLifecycleFilter({ ...filter, minObjectSize: 1 })).toEqual([
      'Larger than 1 byte',
    ]);
  });
});
