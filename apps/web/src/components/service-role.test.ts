import { describe, expect, it } from 'vitest';

import { serviceRoleError, suggestRoleName } from './service-role';

describe('serviceRoleError', () => {
  it('should ask for a role when no existing role is chosen', () => {
    // Act
    const error = serviceRoleError({ mode: 'existing', roleArn: null });

    // Assert
    expect(error).toBe('Choose a service role.');
  });

  it('should refuse a new role name IAM would reject', () => {
    // Act
    const error = serviceRoleError({ mode: 'new', roleName: 'has space' });

    // Assert
    expect(error).not.toBeNull();
  });

  it('should accept a suggested role name', () => {
    // Act
    const error = serviceRoleError({
      mode: 'new',
      roleName: suggestRoleName('AmazonBedrockExecutionRole'),
    });

    // Assert
    expect(error).toBeNull();
  });
});
