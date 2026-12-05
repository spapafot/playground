import { describe, expect, it } from 'vitest';

import {
  createEmptyIntegration,
  createInitialValues,
  type HttpApiWizardValues,
  isStepValid,
  proposeRoutes,
  STEP_INDEX,
  toCreateInput,
  validateConfigure,
  validateRoutes,
  validateStages,
} from './http-wizard-model';

const FUNCTION_ARN = 'arn:aws:lambda:us-east-1:000000000000:function:orders-handler';

function valuesWith(changes: Partial<HttpApiWizardValues>): HttpApiWizardValues {
  return { ...createInitialValues(), name: 'orders-api', ...changes };
}

describe('createInitialValues', () => {
  it('should start with an auto-deployed $default stage and nothing else', () => {
    // Act
    const values = createInitialValues();

    // Assert
    expect(values.integrations).toEqual([]);
    expect(values.routes).toEqual([]);
    expect(values.stages).toEqual([
      expect.objectContaining({ name: '$default', autoDeploy: true }),
    ]);
  });
});

describe('proposeRoutes', () => {
  it('should propose ANY /<function name> for a Lambda integration and ANY / for an HTTP one', () => {
    // Arrange
    const lambda = { ...createEmptyIntegration(), functionArn: FUNCTION_ARN };
    const http = { ...createEmptyIntegration(), type: 'http' as const, url: 'https://example.com' };

    // Act
    const routes = proposeRoutes([lambda, http]);

    // Assert
    expect(routes).toEqual([
      expect.objectContaining({
        method: 'ANY',
        path: '/orders-handler',
        integrationKey: lambda.key,
      }),
      expect.objectContaining({ method: 'ANY', path: '/', integrationKey: http.key }),
    ]);
  });
});

describe('validation', () => {
  it('should require an API name and a valid target for each integration', () => {
    // Arrange
    const values = valuesWith({
      name: ' ',
      integrations: [
        { ...createEmptyIntegration(), functionArn: 'not an arn' },
        { ...createEmptyIntegration(), type: 'http', url: 'example.com' },
      ],
    });

    // Act
    const errors = validateConfigure(values);

    // Assert
    expect(errors.name).toBe('Enter an API name.');
    expect(errors.integrations[0]?.function).toMatch(/Lambda function ARN/);
    expect(errors.integrations[1]?.url).toMatch(/http:\/\/ or https:\/\//);
    expect(isStepValid(STEP_INDEX.configure, values)).toBe(false);
  });

  it('should accept a bare function name as a Lambda target', () => {
    // Arrange
    const values = valuesWith({
      integrations: [{ ...createEmptyIntegration(), functionArn: 'orders-handler' }],
    });

    // Act + Assert
    expect(isStepValid(STEP_INDEX.configure, values)).toBe(true);
  });

  it('should reject paths without a leading slash and routes defined twice', () => {
    // Arrange
    const values = valuesWith({
      routes: [
        { key: 'r1', method: 'GET', path: 'orders', integrationKey: null },
        { key: 'r2', method: 'GET', path: '/orders', integrationKey: null },
        { key: 'r3', method: 'GET', path: '/orders', integrationKey: null },
      ],
    });

    // Act
    const errors = validateRoutes(values);

    // Assert
    expect(errors[0]?.path).toMatch(/must start with "\/"/);
    expect(errors[1]).toEqual({});
    expect(errors[2]?.path).toBe('The route GET /orders is already defined.');
  });

  it('should reject stage names with blanks and stages defined twice', () => {
    // Arrange
    const values = valuesWith({
      stages: [
        { key: 's1', name: 'has space', autoDeploy: false },
        { key: 's2', name: 'dev', autoDeploy: false },
        { key: 's3', name: 'dev', autoDeploy: true },
      ],
    });

    // Act
    const errors = validateStages(values);

    // Assert
    expect(errors[0]?.name).toMatch(/alphanumeric/);
    expect(errors[1]).toEqual({});
    expect(errors[2]?.name).toBe('The stage dev is already defined.');
  });
});

describe('toCreateInput', () => {
  it('should send full function ARNs, grant the permission and drop targets of removed integrations', () => {
    // Arrange
    const lambda = { ...createEmptyIntegration(), functionArn: 'orders-handler' };
    const values = valuesWith({
      name: ' orders-api ',
      integrations: [lambda],
      routes: [
        { key: 'r1', method: 'GET', path: ' /orders ', integrationKey: lambda.key },
        { key: 'r2', method: 'POST', path: '/orders', integrationKey: 'integration-removed' },
      ],
    });

    // Act
    const input = toCreateInput(values);

    // Assert
    expect(input).toEqual({
      name: 'orders-api',
      ipAddressType: 'ipv4',
      integrations: [
        { key: lambda.key, type: 'lambda', functionArn: FUNCTION_ARN, grantPermission: true },
      ],
      routes: [
        { method: 'GET', path: '/orders', integrationKey: lambda.key },
        { method: 'POST', path: '/orders', integrationKey: null },
      ],
      stages: [{ name: '$default', autoDeploy: true }],
    });
  });
});
