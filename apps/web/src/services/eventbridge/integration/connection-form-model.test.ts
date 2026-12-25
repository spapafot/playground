import { describe, expect, it } from 'vitest';

import {
  type ConnectionFormValues,
  createConnectionFormValues,
  describeConnection,
  reapplyConnectionEdits,
} from './connection-form-model';

const opened: ConnectionFormValues = {
  ...createConnectionFormValues(),
  name: 'orders-key',
  description: 'Orders',
  authorizationType: 'API_KEY',
  apiKeyName: 'x-api-key',
};

describe('reapplyConnectionEdits', () => {
  it('should keep the typed key when somebody else changed the type of the authorization', () => {
    // Arrange
    const typed = { ...opened, apiKeyValue: 'typed' };
    const elsewhere: ConnectionFormValues = {
      ...opened,
      description: 'Elsewhere',
      authorizationType: 'BASIC',
      apiKeyName: '',
      username: 'orders',
    };

    // Act
    const values = reapplyConnectionEdits(opened, typed, elsewhere);

    // Assert
    expect(values).toEqual({ ...typed, description: 'Elsewhere' });
  });
});

describe('describeConnection', () => {
  it('should name no secret value', () => {
    // Arrange
    const values: ConnectionFormValues = {
      ...opened,
      apiKeyValue: 'secret-1',
      password: 'secret-2',
      clientSecret: 'secret-3',
      invocationParameters: [
        { location: 'header', key: 'x-team', value: 'orders', isSecret: false },
        { location: 'queryString', key: 'token', value: 'secret-4', isSecret: true },
      ],
    };

    // Act
    const texts = describeConnection(values);

    // Assert
    expect(texts['Invocation Http Parameters']).toBe(
      'Header x-team: orders, Query string token: a secret value',
    );
    expect(JSON.stringify(texts)).not.toContain('secret-');
  });
});
