import { describe, expect, it } from 'vitest';
import { authorizerSchema } from './schemas.js';

const FUNCTION_ARN = 'arn:aws:lambda:us-east-1:000000000000:function:auth';
const TOKEN_AUTHORIZER = {
  name: 'token-check',
  type: 'TOKEN',
  functionArn: FUNCTION_ARN,
  grantPermission: true,
  credentials: null,
  identitySource: 'method.request.header.Authorization',
  identityValidationExpression: '',
  resultTtlInSeconds: 300,
  providerArns: [],
};

function issuePaths(input: unknown): string[] {
  const result = authorizerSchema.safeParse(input);
  return result.success ? [] : result.error.issues.map((issue) => issue.path.join('.'));
}

describe('authorizerSchema', () => {
  it('should accept a Lambda token authorizer', () => {
    expect(issuePaths(TOKEN_AUTHORIZER)).toEqual([]);
  });

  it('should need a function for a Lambda authorizer and pools for a Cognito one', () => {
    expect(issuePaths({ ...TOKEN_AUTHORIZER, functionArn: null })).toEqual(['functionArn']);
    expect(
      issuePaths({ ...TOKEN_AUTHORIZER, type: 'COGNITO_USER_POOLS', functionArn: null }),
    ).toEqual(['providerArns']);
  });

  it('should need one header as the token source', () => {
    expect(issuePaths({ ...TOKEN_AUTHORIZER, identitySource: 'Authorization' })).toEqual([
      'identitySource',
    ]);
  });

  it('should need an identity source for a cached request authorizer', () => {
    // Arrange
    const request = { ...TOKEN_AUTHORIZER, type: 'REQUEST', identitySource: '' };

    // Act and Assert
    expect(issuePaths(request)).toEqual(['identitySource']);
    expect(issuePaths({ ...request, resultTtlInSeconds: 0 })).toEqual([]);
    expect(
      issuePaths({
        ...request,
        identitySource: 'method.request.header.A, method.request.querystring.b, context.c',
      }),
    ).toEqual([]);
  });

  it('should refuse a TTL over an hour and an invalid regular expression', () => {
    expect(issuePaths({ ...TOKEN_AUTHORIZER, resultTtlInSeconds: 3601 })).toEqual([
      'resultTtlInSeconds',
    ]);
    expect(issuePaths({ ...TOKEN_AUTHORIZER, identityValidationExpression: '(' })).toEqual([
      'identityValidationExpression',
    ]);
  });
});
