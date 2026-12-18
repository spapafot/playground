import {
  GetPolicyCommand,
  GetPolicyVersionCommand,
  GetRoleCommand,
  GetRolePolicyCommand,
  IAMClient,
  ListAttachedRolePoliciesCommand,
  ListRolePoliciesCommand,
} from '@aws-sdk/client-iam';
import { GetFunctionConfigurationCommand, LambdaClient } from '@aws-sdk/client-lambda';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  activeConfiguration,
  callRoute,
  createTestLambdaContext,
  TEST_FUNCTION_NAME,
  TEST_ROLE_ARN,
  withApiErrors,
} from '../lambda-test-context.js';
import { createExecutionRoleRoutes } from './routes.js';

const lambdaMock = mockClient(LambdaClient);
const iamMock = mockClient(IAMClient);
const TRUST_POLICY = '{"Version":"2012-10-17"}';
const LOGS_POLICY = JSON.stringify({
  Statement: [{ Effect: 'Allow', Action: ['logs:PutLogEvents'], Resource: '*' }],
});
const QUEUE_POLICY = JSON.stringify({
  Statement: { Effect: 'Deny', Action: 'sqs:*', Resource: ['arn:aws:sqs:::a'] },
});
const routes = withApiErrors(createExecutionRoleRoutes(createTestLambdaContext()));

beforeEach(() => {
  lambdaMock.reset();
  iamMock.reset();
  lambdaMock.on(GetFunctionConfigurationCommand).resolves(activeConfiguration());
  iamMock.on(GetRoleCommand).resolves({
    Role: {
      Path: '/',
      RoleName: 'existing-role',
      RoleId: 'AROA',
      Arn: TEST_ROLE_ARN,
      CreateDate: new Date(0),
      AssumeRolePolicyDocument: encodeURIComponent(TRUST_POLICY),
    },
  });
  iamMock.on(ListAttachedRolePoliciesCommand).resolves({
    AttachedPolicies: [{ PolicyName: 'Logs', PolicyArn: 'arn:aws:iam::0:policy/Logs' }],
  });
  iamMock.on(GetPolicyCommand).resolves({ Policy: { DefaultVersionId: 'v2' } });
  iamMock
    .on(GetPolicyVersionCommand, { VersionId: 'v2' })
    .resolves({ PolicyVersion: { Document: encodeURIComponent(LOGS_POLICY) } });
  iamMock.on(ListRolePoliciesCommand).resolves({ PolicyNames: ['Queues'] });
  iamMock.on(GetRolePolicyCommand).resolves({
    RoleName: 'existing-role',
    PolicyName: 'Queues',
    PolicyDocument: encodeURIComponent(QUEUE_POLICY),
  });
});

describe('GET /functions/:name/execution-role', () => {
  it('should decode the trust policy and every statement of the policies', async () => {
    const response = await callRoute(routes, `/functions/${TEST_FUNCTION_NAME}/execution-role`);

    expect(response.body).toEqual({
      executionRole: {
        roleName: 'existing-role',
        roleArn: TEST_ROLE_ARN,
        trustPolicy: TRUST_POLICY,
        policies: [
          { name: 'Logs', type: 'managed', document: LOGS_POLICY },
          { name: 'Queues', type: 'inline', document: QUEUE_POLICY },
        ],
        statements: [
          {
            policyName: 'Logs',
            policyType: 'managed',
            statementIndex: 0,
            effect: 'Allow',
            actions: ['logs:PutLogEvents'],
            resources: ['*'],
          },
          {
            policyName: 'Queues',
            policyType: 'inline',
            statementIndex: 0,
            effect: 'Deny',
            actions: ['sqs:*'],
            resources: ['arn:aws:sqs:::a'],
          },
        ],
      },
    });
  });
});
