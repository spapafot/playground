import { describe, expect, it } from 'vitest';
import {
  escapePatchKey,
  mapPatches,
  type MethodAuthorization,
  type MethodRequestInput,
  methodRequestPatches,
  methodResponsePatches,
} from './method-patches.js';

const NO_AUTHORIZATION: MethodAuthorization = {
  authorizationType: 'NONE',
  authorizerId: null,
  authorizationScopes: [],
};

describe('escapePatchKey', () => {
  it('should escape slashes and tildes as JSON Pointer does', () => {
    expect(escapePatchKey('application/json')).toBe('application~1json');
    expect(escapePatchKey('a~b/c')).toBe('a~0b~1c');
  });
});

describe('mapPatches', () => {
  it('should add, replace and remove only the named keys', () => {
    // Arrange
    const current = { 'text/plain': 'Error', 'application/json': 'Empty', 'text/csv': 'Table' };

    // Act
    const operations = mapPatches('/requestModels', current, {
      'text/plain': null,
      'application/json': 'Pet',
      'application/xml': 'Empty',
    });

    // Assert
    expect(operations).toEqual([
      { op: 'remove', path: '/requestModels/text~1plain' },
      { op: 'replace', path: '/requestModels/application~1json', value: 'Pet' },
      { op: 'add', path: '/requestModels/application~1xml', value: 'Empty' },
    ]);
  });

  it('should answer no operations for changes that are stored already', () => {
    expect(mapPatches('/x', { a: '1' }, { a: '1', gone: null })).toEqual([]);
  });
});

describe('methodRequestPatches', () => {
  it('should answer no operations when nothing changed', () => {
    expect(
      methodRequestPatches({ authorizationType: 'NONE' }, { authorization: NO_AUTHORIZATION }),
    ).toEqual([]);
  });

  it('should set a Cognito authorizer with its scopes, the API key and a validator', () => {
    // Arrange
    const wanted: MethodRequestInput = {
      authorization: {
        authorizationType: 'COGNITO_USER_POOLS',
        authorizerId: 'auth1',
        authorizationScopes: ['email'],
      },
      apiKeyRequired: true,
      requestValidatorId: 'val1',
      operationName: 'ListPets',
    };

    // Act
    const operations = methodRequestPatches({ authorizationType: 'NONE' }, wanted);

    // Assert
    expect(operations).toEqual([
      { op: 'replace', path: '/authorizationType', value: 'COGNITO_USER_POOLS' },
      { op: 'replace', path: '/authorizerId', value: 'auth1' },
      { op: 'add', path: '/authorizationScopes', value: 'email' },
      { op: 'replace', path: '/apiKeyRequired', value: 'true' },
      { op: 'replace', path: '/requestValidatorId', value: 'val1' },
      { op: 'replace', path: '/operationName', value: 'ListPets' },
    ]);
  });

  it('should clear the authorizer, scopes and validator when they are taken away', () => {
    // Arrange
    const current = {
      authorizationType: 'COGNITO_USER_POOLS',
      authorizerId: 'auth1',
      authorizationScopes: ['email', 'openid'],
      requestValidatorId: 'val1',
    };
    // The form may still hold the old authorizer; NONE must not keep it
    const wanted = {
      authorization: { ...NO_AUTHORIZATION, authorizerId: 'auth1', authorizationScopes: ['email'] },
      requestValidatorId: null,
    };

    // Act
    const operations = methodRequestPatches(current, wanted);

    // Assert
    expect(operations).toEqual([
      { op: 'replace', path: '/authorizationType', value: 'NONE' },
      { op: 'replace', path: '/authorizerId', value: '' },
      { op: 'remove', path: '/authorizationScopes', value: 'email' },
      { op: 'remove', path: '/authorizationScopes', value: 'openid' },
      { op: 'replace', path: '/requestValidatorId', value: '' },
    ]);
  });

  it('should leave settings alone that the input does not name', () => {
    // Arrange
    const current = {
      authorizationType: 'AWS_IAM',
      apiKeyRequired: true,
      requestValidatorId: 'val1',
      operationName: 'ListPets',
    };

    // Act
    const operations = methodRequestPatches(current, { operationName: 'Pets' });

    // Assert
    expect(operations).toEqual([{ op: 'replace', path: '/operationName', value: 'Pets' }]);
  });

  it('should add, flip and remove request parameters', () => {
    // Arrange
    const current = {
      requestParameters: {
        'method.request.querystring.q': false,
        'method.request.header.X-Old': true,
      },
    };
    const wanted = {
      requestParameters: {
        'method.request.header.X-Old': null,
        'method.request.querystring.q': true,
        'method.request.path.id': true,
      },
    };

    // Act
    const operations = methodRequestPatches(current, wanted);

    // Assert
    expect(operations).toEqual([
      { op: 'remove', path: '/requestParameters/method.request.header.X-Old' },
      { op: 'replace', path: '/requestParameters/method.request.querystring.q', value: 'true' },
      { op: 'add', path: '/requestParameters/method.request.path.id', value: 'true' },
    ]);
  });
});

describe('methodResponsePatches', () => {
  it('should map header names to response parameters and diff the models', () => {
    // Arrange
    const current = {
      responseParameters: { 'method.response.header.X-Old': false },
      responseModels: { 'application/json': 'Empty' },
    };

    // Act
    const operations = methodResponsePatches(current, {
      headers: { 'X-Old': null, 'Access-Control-Allow-Origin': true },
      models: { 'application/json': null },
    });

    // Assert
    expect(operations).toEqual([
      { op: 'remove', path: '/responseParameters/method.response.header.X-Old' },
      {
        op: 'add',
        path: '/responseParameters/method.response.header.Access-Control-Allow-Origin',
        value: 'true',
      },
      { op: 'remove', path: '/responseModels/application~1json' },
    ]);
  });
});
