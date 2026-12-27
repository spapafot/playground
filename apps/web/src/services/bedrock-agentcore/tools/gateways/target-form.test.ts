import { describe, expect, it } from 'vitest';

import { LAMBDA_ARN, lambdaTarget } from '../tools-test-data';
import type { OutboundAuth, Target, TargetConfiguration } from '../tools-types';
import { targetFormValues, validateTargetChanges } from './target-form';

const API_KEY_AUTH: OutboundAuth = {
  type: 'API_KEY',
  iamService: null,
  providerArn:
    'arn:aws:bedrock-agentcore:us-east-1:000000000000:token-vault/default/apikeycredentialprovider/lc',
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

function openApiTarget(openApiSchema: string): Target {
  const configuration: TargetConfiguration = {
    ...NO_CONFIGURATION,
    type: 'OPEN_API_SCHEMA',
    openApiSchema,
  };
  return lambdaTarget({ configuration, outboundAuth: [API_KEY_AUTH] });
}

const errorsOf = (errors: object) => Object.values(errors).filter(Boolean);

describe('validateTargetChanges', () => {
  it('should save a description after a schema in YAML was stored elsewhere', () => {
    const firstOpened = targetFormValues(openApiTarget('{"openapi":"3.0.0"}'));
    const opened = targetFormValues(openApiTarget('openapi: 3.0.0'));
    const values = { ...opened, description: 'Mine' };
    expect(errorsOf(validateTargetChanges(values, firstOpened, opened))).toEqual([]);
  });

  it.each(['{"openapi":', ' [{"openapi": "3.0.0"}]', '', ' '])(
    'should refuse %j in place of a stored schema in YAML',
    (openApiSchema) => {
      const stored = targetFormValues(openApiTarget('openapi: 3.0.0'));
      const errors = validateTargetChanges({ ...stored, openApiSchema }, stored, stored);
      expect(errors.openApiSchema).toBe('Enter the OpenAPI document as a JSON object.');
    },
  );

  it.each(['openapi: 3.1.0', '{"openapi":"3.1.0"}'])(
    'should take %j in place of a stored schema in YAML',
    (openApiSchema) => {
      const stored = targetFormValues(openApiTarget('openapi: 3.0.0'));
      const errors = validateTargetChanges({ ...stored, openApiSchema }, stored, stored);
      expect(errorsOf(errors)).toEqual([]);
    },
  );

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
