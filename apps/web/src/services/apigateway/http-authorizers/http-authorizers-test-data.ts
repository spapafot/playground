import { FUNCTION_ARN } from '../apigateway-test-data';
import type { HttpAuthorizer } from './http-authorizers-types';

export const ISSUER = 'https://cognito-idp.us-east-1.amazonaws.com/us-east-1_pool01';

export function createJwtAuthorizer(overrides: Partial<HttpAuthorizer> = {}): HttpAuthorizer {
  return {
    id: 'auth01',
    name: 'cognito',
    type: 'JWT',
    identitySources: ['$request.header.Authorization'],
    issuer: ISSUER,
    audiences: ['client01'],
    functionArn: null,
    payloadFormatVersion: null,
    simpleResponses: false,
    resultTtlInSeconds: 0,
    ...overrides,
  };
}

export function createLambdaAuthorizer(overrides: Partial<HttpAuthorizer> = {}): HttpAuthorizer {
  return {
    id: 'auth02',
    name: 'allow-header',
    type: 'REQUEST',
    identitySources: ['$request.header.Authorization'],
    issuer: null,
    audiences: [],
    functionArn: FUNCTION_ARN,
    payloadFormatVersion: '2.0',
    simpleResponses: true,
    resultTtlInSeconds: 300,
    ...overrides,
  };
}
