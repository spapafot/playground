import { describe, expect, it } from 'vitest';

import {
  EMPTY_SUBSCRIPTION_FORM,
  toSubscriptionInput,
  updateForm,
  validateSubscriptionForm,
} from './event-subscription-form';
import { formatSourceType, severityRank, sourcePath, toStatusFilter } from './operations-format';
import { isInRange, isValidRange, relativeRangeStart } from './recommendations-filter';

const NOW = new Date('2026-11-21T12:00:00.000Z');

describe('operations format', () => {
  it('should name the source types as the subscription form does', () => {
    expect(formatSourceType('db-instance')).toBe('Instances');
    expect(formatSourceType('db-security-group')).toBe('Security groups');
    expect(formatSourceType('something-new')).toBe('something-new');
    expect(formatSourceType(null)).toBe('-');
  });

  it('should link the sources Playground has pages for', () => {
    expect(sourcePath('db-snapshot', 'lc-snap')).toBe('/rds/snapshots/instances/lc-snap');
    expect(sourcePath('db-parameter-group', 'lc-pg')).toBe('/rds/parameter-groups/instance/lc-pg');
    expect(sourcePath('zero-etl', 'lc-int')).toBeNull();
  });

  it('should rank severities from high to informational and unknown last', () => {
    const ranks = ['informational', 'high', null, 'medium'].map(severityRank);
    expect(ranks).toEqual([3, 0, 4, 1]);
  });

  it('should read an unknown status filter as all', () => {
    expect(toStatusFilter('dismissed')).toBe('dismissed');
    expect(toStatusFilter('all')).toBe('all');
    expect(toStatusFilter(undefined)).toBe('all');
  });
});

describe('recommendations filter', () => {
  it('should count months back by the calendar', () => {
    const start = relativeRangeStart({ amount: 3, unit: 'month', type: 'relative' }, NOW);
    expect(start.toISOString()).toBe('2026-08-21T12:00:00.000Z');
  });

  it('should keep a recommendation inside a relative range and drop an older one', () => {
    const lastWeek = { amount: 1, unit: 'week', type: 'relative' } as const;
    expect(isInRange('2026-11-20T00:00:00.000Z', lastWeek, NOW)).toBe(true);
    expect(isInRange('2026-11-01T00:00:00.000Z', lastWeek, NOW)).toBe(false);
    expect(isInRange('2020-01-01T00:00:00.000Z', null, NOW)).toBe(true);
  });

  it('should refuse an absolute range that ends before it starts', () => {
    const result = isValidRange({
      type: 'absolute',
      startDate: '2026-11-21T00:00:00Z',
      endDate: '2026-11-01T00:00:00Z',
    });
    expect(result.valid).toBe(false);
  });
});

describe('event subscription form', () => {
  it('should drop the chosen sources and categories when the source type changes', () => {
    const state = {
      ...EMPTY_SUBSCRIPTION_FORM,
      sourceType: 'db-instance' as const,
      sourceIds: ['lc-db'],
      eventCategories: ['backup'],
    };

    const next = updateForm(state, { sourceType: 'db-cluster' });

    expect(next).toMatchObject({ sourceType: 'db-cluster', sourceIds: [], eventCategories: [] });
  });

  it('should ask for a specific source when Select specific has none', () => {
    const errors = validateSubscriptionForm(
      {
        ...EMPTY_SUBSCRIPTION_FORM,
        name: 'lc-sub',
        snsTopicArn: 'arn:aws:sns:us-east-1:000000000000:topic',
        sourceType: 'db-proxy',
        allSources: false,
      },
      true,
    );

    expect(errors).toEqual({ sourceIds: 'Select at least one proxy.' });
  });

  it('should refuse a name with spaces', () => {
    const errors = validateSubscriptionForm({ ...EMPTY_SUBSCRIPTION_FORM, name: 'a b' }, true);

    expect(errors.name).toBe('Use only letters, digits, hyphens and underscores.');
  });

  it('should send empty lists for all sources and all categories', () => {
    const input = toSubscriptionInput({
      ...EMPTY_SUBSCRIPTION_FORM,
      snsTopicArn: 'arn:aws:sns:us-east-1:000000000000:topic',
      sourceType: 'db-instance',
      sourceIds: ['kept-in-state'],
      eventCategories: ['kept-in-state'],
    });

    expect(input).toEqual({
      snsTopicArn: 'arn:aws:sns:us-east-1:000000000000:topic',
      sourceType: 'db-instance',
      sourceIds: [],
      eventCategories: [],
      enabled: true,
    });
  });
});
