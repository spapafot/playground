import {
  CognitoIdentityProviderClient,
  DescribeResourceServerCommand,
  UpdateResourceServerCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { applyScopeEdit, updateResourceServer } from './resource-servers-service.js';

const POOL_ID = 'us-east-1_abc123';
const IDENTIFIER = 'https://api.example.com';

const cognitoMock = mockClient(CognitoIdentityProviderClient);
const client = new CognitoIdentityProviderClient({ region: 'us-east-1' });

function scope(scopeName: string, scopeDescription = scopeName) {
  return { scopeName, scopeDescription };
}

beforeEach(() => {
  cognitoMock.reset();
});

describe('applyScopeEdit', () => {
  it('should keep scopes that were added, edited or removed elsewhere', () => {
    // Arrange
    const loaded = [scope('read'), scope('write'), scope('gone'), scope('drop')];
    const current = [scope('read', 'Read all'), scope('write'), scope('drop'), scope('elsewhere')];
    const desired = [scope('read'), scope('write', 'Write all'), scope('gone'), scope('new')];

    // Act
    const scopes = applyScopeEdit(current, loaded, desired);

    // Assert
    expect(scopes).toEqual([
      scope('read', 'Read all'),
      scope('write', 'Write all'),
      scope('elsewhere'),
      scope('new'),
    ]);
  });
});

describe('updateResourceServer', () => {
  function sentInput() {
    return cognitoMock.commandCalls(UpdateResourceServerCommand)[0]?.args[0].input;
  }

  beforeEach(() => {
    const ResourceServer = {
      UserPoolId: POOL_ID,
      Identifier: IDENTIFIER,
      Name: 'api',
      Scopes: [
        { ScopeName: 'read', ScopeDescription: 'Read' },
        { ScopeName: 'elsewhere', ScopeDescription: 'Added elsewhere' },
      ],
    };
    cognitoMock.on(DescribeResourceServerCommand).resolves({ ResourceServer });
    cognitoMock.on(UpdateResourceServerCommand).resolves({ ResourceServer });
  });

  it('should send the current scopes when only the name changes', async () => {
    await updateResourceServer(client, POOL_ID, IDENTIFIER, { name: 'renamed' });

    expect(sentInput()).toMatchObject({
      Name: 'renamed',
      Scopes: [{ ScopeName: 'read' }, { ScopeName: 'elsewhere' }],
    });
  });

  it('should replace all scopes when the request does not say what was opened', async () => {
    await updateResourceServer(client, POOL_ID, IDENTIFIER, { scopes: [scope('write')] });

    expect(sentInput()).toMatchObject({
      Name: 'api',
      Scopes: [{ ScopeName: 'write', ScopeDescription: 'write' }],
    });
  });

  it('should keep a scope that was added since the form was opened', async () => {
    await updateResourceServer(client, POOL_ID, IDENTIFIER, {
      scopes: [scope('read', 'Read'), scope('write')],
      loadedScopes: [scope('read', 'Read')],
    });

    expect(sentInput()?.Scopes?.map(({ ScopeName }) => ScopeName)).toEqual([
      'read',
      'elsewhere',
      'write',
    ]);
  });
});
