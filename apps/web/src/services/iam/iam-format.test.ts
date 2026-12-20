import { describe, expect, it } from 'vitest';

import {
  countPolicyCharacters,
  formatAgeInDays,
  formatDateWithAge,
  formatEntityType,
  formatPolicyDocument,
  formatSessionDuration,
  formatTimeAgo,
  formatUsedAs,
  isAttachablePolicy,
} from './iam-format';

const NOW = Date.parse('2026-11-14T12:00:00.000Z');
const DAY_MS = 86_400_000;

function daysBefore(days: number): string {
  return new Date(NOW - days * DAY_MS).toISOString();
}

describe('iam-format', () => {
  describe('formatTimeAgo', () => {
    it.each([
      [daysBefore(0), '0 seconds ago'],
      [new Date(NOW - 5 * 60_000).toISOString(), '5 minutes ago'],
      [daysBefore(3), '3 days ago'],
      [daysBefore(96), '3 months ago'],
      [daysBefore(800), '2 years ago'],
    ])('should format %s as "%s"', (isoDate, expected) => {
      expect(formatTimeAgo(isoDate, NOW)).toBe(expected);
    });

    it('should show "-" for a missing date', () => {
      expect(formatTimeAgo(null, NOW)).toBe('-');
    });
  });

  it('should count key ages in whole days', () => {
    expect(formatAgeInDays(daysBefore(53), NOW)).toBe('53 days');
    expect(formatAgeInDays(daysBefore(1), NOW)).toBe('1 day');
  });

  it('should show the creation day with its age', () => {
    expect(formatDateWithAge(daysBefore(300), NOW)).toMatch(/^2026-01-\d\d \(10 months ago\)$/);
  });

  it('should show a day still to come as "in" a time, such as an API key expiry', () => {
    // Arrange
    const inTwentyDays = daysBefore(-20);

    // Act
    const formatted = formatDateWithAge(inTwentyDays, NOW);

    // Assert
    expect(formatted).toMatch(/^2026-12-0\d \(in 20 days\)$/);
  });

  it.each([
    [3600, '1 hour'],
    [43200, '12 hours'],
    [5400, '1.5 hours'],
    [900, '15 minutes'],
  ])('should format a %i second session as "%s"', (seconds, expected) => {
    expect(formatSessionDuration(seconds)).toBe(expected);
  });

  it('should name entity types as the console does', () => {
    expect(formatEntityType('User')).toBe('IAM Users');
    expect(formatEntityType('Group')).toBe('IAM user groups');
    expect(formatEntityType('Role')).toBe('Roles');
  });

  it.each([
    [{ attachmentCount: 0, permissionsBoundaryUsageCount: 0 }, 'None'],
    [{ attachmentCount: 4, permissionsBoundaryUsageCount: 0 }, 'Permissions policy (4)'],
    [
      { attachmentCount: 1, permissionsBoundaryUsageCount: 2 },
      'Permissions policy (1), Permissions boundary (2)',
    ],
  ])('should describe the use of %o as "%s"', (policy, expected) => {
    expect(formatUsedAs(policy)).toBe(expected);
  });

  it('should not offer service-linked role policies for attaching', () => {
    expect(isAttachablePolicy({ path: '/aws-service-role/', isAttachable: true })).toBe(false);
    expect(isAttachablePolicy({ path: '/service-role/', isAttachable: true })).toBe(true);
  });

  it('should pretty-print a policy with 4 spaces and keep text that is not JSON', () => {
    expect(formatPolicyDocument('{"a":1}')).toBe('{\n    "a": 1\n}');
    expect(formatPolicyDocument('not json')).toBe('not json');
  });

  it('should count policy characters without whitespace', () => {
    expect(countPolicyCharacters('{ "a" :\n\t1 }')).toBe(7);
  });
});
