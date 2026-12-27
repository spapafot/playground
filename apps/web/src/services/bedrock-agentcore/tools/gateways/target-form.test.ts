import { describe, expect, it } from 'vitest';

import { LAMBDA_ARN, lambdaTarget } from '../tools-test-data';
import type { OutboundAuth, Target, TargetConfiguration } from '../tools-types';
import {
  INITIAL_TARGET_VALUES,
  targetFormValues,
  validateTargetChanges,
  validateTargetForm,
} from './target-form';

const TOKEN_VAULT = 'arn:aws:bedrock-agentcore:us-east-1:000000000000:token-vault/default';
const API_KEY_ARN = `${TOKEN_VAULT}/apikeycredentialprovider/lc`;
const OAUTH_ARN = `${TOKEN_VAULT}/oauth2credentialprovider/lc`;

const API_KEY_AUTH: OutboundAuth = {
  type: 'API_KEY',
  iamService: null,
  providerArn: API_KEY_ARN,
  scopes: [],
  grantType: null,
  location: 'HEADER',
  parameterName: 'X-Api-Key',
  prefix: null,
};
const NO_CONFIGURATION = {
  lambdaArn: null,
  toolSchema: null,
  openApiSchema: null,
  endpoint: null,
};

function openApiTarget(openApiSchema: string, auth: OutboundAuth = API_KEY_AUTH): Target {
  const configuration: TargetConfiguration = {
    ...NO_CONFIGURATION,
    type: 'OPEN_API_SCHEMA',
    openApiSchema,
  };
  return lambdaTarget({ configuration, outboundAuth: [auth] });
}

const errorsOf = (errors: object) => Object.values(errors).filter(Boolean);

describe('validateTargetForm', () => {
  it.each([
    ['OAUTH', { oauthProviderArn: API_KEY_ARN }, 'Choose an OAuth client or enter its ARN.'],
    ['OAUTH', { oauthProviderArn: OAUTH_ARN }, null],
    ['API_KEY', { apiKeyProviderArn: OAUTH_ARN }, 'Choose an API key or enter its ARN.'],
    ['API_KEY', { apiKeyProviderArn: API_KEY_ARN }, null],
  ] as const)('should check that %s with %j has a provider of its type', (auth, arn, error) => {
    const openApi = { ...INITIAL_TARGET_VALUES, targetType: 'OPEN_API_SCHEMA' as const };
    expect(validateTargetForm({ ...openApi, openApiAuth: auth, ...arn }).providerArn).toBe(error);
  });

  it('should refuse an API key as the OAuth client of an MCP server', () => {
    const errors = validateTargetForm({
      ...INITIAL_TARGET_VALUES,
      targetType: 'MCP_SERVER',
      mcpAuth: 'OAUTH',
      oauthProviderArn: API_KEY_ARN,
    });
    expect(errors.providerArn).toBe('Choose an OAuth client or enter its ARN.');
  });
});

describe('validateTargetChanges', () => {
  const mismatched: OutboundAuth = { ...API_KEY_AUTH, providerArn: OAUTH_ARN };

  it('should keep a stored provider of the wrong type next to another change', () => {
    const stored = targetFormValues(openApiTarget('{"openapi":"3.0.0"}', mismatched));
    const values = { ...stored, parameterName: 'X-Other' };
    expect(errorsOf(validateTargetChanges(values, stored, stored))).toEqual([]);
  });

  it('should ask for another provider once the one of the wrong type was replaced', () => {
    const firstOpened = targetFormValues(openApiTarget('{"openapi":"3.0.0"}', mismatched));
    const opened = targetFormValues(openApiTarget('{"openapi":"3.0.0"}'));
    const errors = validateTargetChanges(firstOpened, firstOpened, opened);
    expect(errors.providerArn).toBe('Choose an API key or enter its ARN.');
  });

  it('should save a description after a schema in YAML was stored elsewhere', () => {
    const firstOpened = targetFormValues(openApiTarget('{"openapi":"3.0.0"}'));
    const opened = targetFormValues(openApiTarget('openapi: 3.0.0'));
    const values = { ...opened, description: 'Mine' };
    expect(errorsOf(validateTargetChanges(values, firstOpened, opened))).toEqual([]);
  });

  it.each(['{"openapi":', '{ "openapi": 3.0.0}', '{', ' [{"openapi": "3.0.0"}]', '', ' '])(
    'should refuse %j in place of a stored schema in YAML',
    (openApiSchema) => {
      const stored = targetFormValues(openApiTarget('openapi: 3.0.0'));
      const errors = validateTargetChanges({ ...stored, openApiSchema }, stored, stored);
      expect(errors.openApiSchema).toBe('Enter the OpenAPI document as a JSON object.');
    },
  );

  it.each(['openapi: 3.1.0', '{"openapi":"3.1.0"}', '{openapi: 3.1.0}', "{ 'openapi': 3.1.0 }"])(
    'should take %j in place of a stored schema in YAML',
    (openApiSchema) => {
      const stored = targetFormValues(openApiTarget('openapi: 3.0.0'));
      const errors = validateTargetChanges({ ...stored, openApiSchema }, stored, stored);
      expect(errorsOf(errors)).toEqual([]);
    },
  );

  it.each([
    ['{openapi: 3.0.0}', '{openapi: 3.1.0}'],
    ['{openapi: 3.0.0}', 'openapi: 3.1.0'],
    ['{"openapi": 3.0.0}', '{"openapi": 3.1.0}'],
    ['{ # The orders\n  openapi: 3.0.0}', '{ # The orders\n  openapi: 3.1.0}'],
    ['[openapi: 3.0.0]', '[openapi: 3.1.0]'],
  ])('should change the stored YAML %j to %j', (openApiSchema, edited) => {
    const stored = targetFormValues(openApiTarget(openApiSchema));
    const errors = validateTargetChanges({ ...stored, openApiSchema: edited }, stored, stored);
    expect(errorsOf(errors)).toEqual([]);
  });

  it.each([
    ['{openapi: 3.0.0}', '{"openapi": '],
    ['{openapi: 3.0.0}', ''],
    ['{"openapi": 3.0.0}', '[{"openapi": '],
    ['{"openapi": 3.0.0}', ' '],
    ['{"openapi":"3.0.0"}', '{openapi: 3.0.0}'],
  ])('should refuse to change the stored schema %j to %j', (openApiSchema, edited) => {
    const stored = targetFormValues(openApiTarget(openApiSchema));
    const errors = validateTargetChanges({ ...stored, openApiSchema: edited }, stored, stored);
    expect(errors.openApiSchema).toBe('Enter the OpenAPI document as a JSON object.');
  });

  it('should ask for what the user emptied when the target got another type elsewhere', () => {
    const configuration: TargetConfiguration = {
      ...NO_CONFIGURATION,
      type: 'MCP_SERVER',
      endpoint: 'https://example.com/mcp',
    };
    const firstOpened = targetFormValues(lambdaTarget());
    const opened = targetFormValues(lambdaTarget({ configuration, outboundAuth: [] }));
    expect(firstOpened.lambdaArn).toBe(LAMBDA_ARN);
    const errors = validateTargetChanges({ ...firstOpened, lambdaArn: '' }, firstOpened, opened);
    expect(errors.lambdaArn).not.toBeNull();
  });
});
