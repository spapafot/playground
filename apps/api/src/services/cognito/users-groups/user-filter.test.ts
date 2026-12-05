import { describe, expect, it } from 'vitest';
import { buildUserFilter } from './user-filter.js';

describe('buildUserFilter', () => {
  it('should search text properties by prefix', () => {
    expect(buildUserFilter('email', 'ana')).toBe('email ^= "ana"');
  });

  it('should leave out the filter for an empty or blank value', () => {
    expect(buildUserFilter('username', '')).toBeUndefined();
    expect(buildUserFilter('username', '   ')).toBeUndefined();
  });

  it('should escape quotes and backslashes inside the value', () => {
    expect(buildUserFilter('name', 'Ana "the\\admin"')).toBe('name ^= "Ana \\"the\\\\admin\\""');
  });

  it('should match the status exactly, capitalised as Cognito stores it', () => {
    expect(buildUserFilter('status', 'disabled')).toBe('status = "Disabled"');
  });

  it('should turn a confirmation status label into its UserStatus value', () => {
    expect(buildUserFilter('cognito:user_status', 'Force change password')).toBe(
      'cognito:user_status = "FORCE_CHANGE_PASSWORD"',
    );
    expect(buildUserFilter('cognito:user_status', 'confirmed')).toBe(
      'cognito:user_status = "CONFIRMED"',
    );
  });
});
