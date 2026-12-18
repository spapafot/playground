import { describe, expect, it } from 'vitest';

import { createMockMethod, createRestMethodDetail } from '../apigateway-test-data';
import type { RestAuthorizer } from '../rest-authorizers/rest-authorizers-types';
import {
  buildIntegrationRequestInput,
  integrationRequestValuesFrom,
  validateIntegrationRequest,
} from './integration-request-model';
import {
  buildMethodRequestInput,
  methodRequestValuesFrom,
  validateMethodRequest,
} from './method-request-model';
import { validateIntegrationResponse } from './response-models';

const lambdaAuthorizer: RestAuthorizer = {
  id: 'auth01',
  name: 'token-check',
  type: 'TOKEN',
  functionArn: null,
  credentials: null,
  identitySource: 'method.request.header.Authorization',
  identityValidationExpression: null,
  resultTtlInSeconds: 300,
  providerArns: [],
};

describe('method request model', () => {
  it('should keep path parameters and drop scopes when the authorizer is not Cognito', () => {
    // Arrange
    const method = createRestMethodDetail(createMockMethod(), {
      requestParameters: {
        'method.request.path.petId': true,
        'method.request.header.x-trace': false,
      },
    });
    const values = {
      ...methodRequestValuesFrom(method),
      authorization: 'authorizer:auth01',
      authorizationScopes: 'email',
    };

    // Act
    const input = buildMethodRequestInput(values, [lambdaAuthorizer]);

    // Assert
    expect(input.authorizationType).toBe('CUSTOM');
    expect(input.authorizerId).toBe('auth01');
    expect(input.authorizationScopes).toEqual([]);
    expect(input.requestParameters).toEqual({
      'method.request.path.petId': true,
      'method.request.header.x-trace': false,
    });
  });

  it('should refuse two headers that differ only in case', () => {
    // Arrange
    const values = {
      ...methodRequestValuesFrom(createRestMethodDetail(createMockMethod())),
      headers: [
        { name: 'X-Trace', required: false },
        { name: 'x-trace', required: true },
      ],
    };

    // Act
    const errors = validateMethodRequest(values, []);

    // Assert
    expect(errors.headers).toEqual([undefined, 'x-trace is already in the list.']);
  });

  it('should refuse an authorizer that is no longer on the API', () => {
    // Arrange
    const values = {
      ...methodRequestValuesFrom(createRestMethodDetail(createMockMethod())),
      authorization: 'authorizer:gone01',
    };

    // Act
    const errors = validateMethodRequest(values, [lambdaAuthorizer]);

    // Assert
    expect(errors.authorization).toBe('Choose an authorizer of this API.');
  });
});

describe('integration request model', () => {
  it('should send no templates for a proxy integration', () => {
    // Arrange
    const values = integrationRequestValuesFrom(createRestMethodDetail());

    // Act
    const input = buildIntegrationRequestInput({
      ...values,
      templates: [{ contentType: 'application/json', template: '{}' }],
    });

    // Assert
    expect(input.requestTemplates).toEqual({});
    expect(input.contentHandling).toBeNull();
  });

  it('should ask where a mapped parameter comes from', () => {
    // Arrange
    const values = {
      ...integrationRequestValuesFrom(createRestMethodDetail(createMockMethod())),
      querystring: [{ name: 'page', mappedFrom: ' ' }],
    };

    // Act
    const errors = validateIntegrationRequest(values);

    // Assert
    expect(errors.querystring[0]).toBe(
      "Enter where the value comes from, such as method.request.path.id or 'text'.",
    );
  });
});

describe('integration response model', () => {
  it('should refuse a selection pattern that is not a regular expression', () => {
    // Arrange
    const values = {
      statusCode: '500',
      selectionPattern: '5(\\d',
      contentHandling: 'PASSTHROUGH' as const,
      headerMappings: [],
      templates: [],
    };

    // Act
    const errors = validateIntegrationResponse(values, []);

    // Assert
    expect(errors.selectionPattern).toBe('Enter a valid regular expression.');
  });
});
