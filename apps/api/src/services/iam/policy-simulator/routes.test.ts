import {
  GetContextKeysForCustomPolicyCommand,
  IAMClient,
  SimulateCustomPolicyCommand,
  SimulatePrincipalPolicyCommand,
} from '@aws-sdk/client-iam';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestIamContext, iamError, withApiErrors } from '../iam-test-context.js';
import { createPolicySimulatorRoutes } from './routes.js';

const iamMock = mockClient(IAMClient);
const SIMULATIONS_PATH = '/policy-simulator/simulations';
const USER_ARN = 'arn:aws:iam::000000000000:user/developer';
const ALLOW_SQS = JSON.stringify({
  Version: '2012-10-17',
  Statement: [{ Effect: 'Allow', Action: 'sqs:*', Resource: '*' }],
});

function routes() {
  return withApiErrors(createPolicySimulatorRoutes(createTestIamContext()));
}

beforeEach(() => {
  iamMock.reset();
});

describe('policy simulator routes', () => {
  describe('POST /policy-simulator/simulations', () => {
    it('should simulate a principal and follow every page', async () => {
      // Arrange
      iamMock
        .on(SimulatePrincipalPolicyCommand, { Marker: undefined })
        .resolves({
          EvaluationResults: [
            {
              EvalActionName: 'sqs:SendMessage',
              EvalResourceName: '*',
              EvalDecision: 'allowed',
              MatchedStatements: [
                { SourcePolicyId: 'AmazonSQSFullAccess' },
                { SourcePolicyId: 'AmazonSQSFullAccess' },
              ],
              PermissionsBoundaryDecisionDetail: { AllowedByPermissionsBoundary: true },
            },
          ],
          IsTruncated: true,
          Marker: 'page-2',
        })
        .on(SimulatePrincipalPolicyCommand, { Marker: 'page-2' })
        .resolves({
          EvaluationResults: [
            {
              EvalActionName: 'sns:Publish',
              EvalResourceName: '*',
              EvalDecision: 'implicitDeny',
              MissingContextValues: ['aws:SourceIp'],
            },
          ],
          IsTruncated: false,
        });

      // Act
      const response = await callRoute(routes(), SIMULATIONS_PATH, 'POST', {
        source: { type: 'principal', arn: USER_ARN },
        actions: ['sqs:SendMessage', 'sns:Publish'],
        contextEntries: [{ key: 'aws:RequestedRegion', type: 'string', values: ['us-east-1'] }],
      });

      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        results: [
          {
            action: 'sqs:SendMessage',
            resource: '*',
            decision: 'allowed',
            matchedPolicies: ['AmazonSQSFullAccess'],
            missingContextValues: [],
            allowedByPermissionsBoundary: true,
          },
          {
            action: 'sns:Publish',
            resource: '*',
            decision: 'implicitDeny',
            matchedPolicies: [],
            missingContextValues: ['aws:SourceIp'],
            allowedByPermissionsBoundary: null,
          },
        ],
      });
      expect(iamMock.commandCalls(SimulatePrincipalPolicyCommand)[0]?.args[0].input).toEqual({
        PolicySourceArn: USER_ARN,
        ActionNames: ['sqs:SendMessage', 'sns:Publish'],
        ResourceArns: undefined,
        ContextEntries: [
          {
            ContextKeyName: 'aws:RequestedRegion',
            ContextKeyType: 'string',
            ContextKeyValues: ['us-east-1'],
          },
        ],
        Marker: undefined,
      });
    });

    it('should give one row per resource when several resources are simulated', async () => {
      // Arrange
      iamMock.on(SimulateCustomPolicyCommand).resolves({
        EvaluationResults: [
          {
            EvalActionName: 's3:GetObject',
            EvalResourceName: 'arn:aws:s3:::${BucketName}/${KeyName}',
            EvalDecision: 'implicitDeny',
            ResourceSpecificResults: [
              {
                EvalResourceName: 'arn:aws:s3:::bucket/a',
                EvalResourceDecision: 'allowed',
                MatchedStatements: [{ SourcePolicyId: 'PolicyInputList.1' }],
              },
              { EvalResourceName: 'arn:aws:s3:::bucket/b', EvalResourceDecision: 'implicitDeny' },
            ],
          },
        ],
      });

      // Act
      const response = await callRoute(routes(), SIMULATIONS_PATH, 'POST', {
        source: { type: 'custom', policies: [ALLOW_SQS], permissionsBoundary: ALLOW_SQS },
        actions: ['s3:GetObject'],
        resources: ['arn:aws:s3:::bucket/a', 'arn:aws:s3:::bucket/b'],
      });

      // Assert
      const results = (response.body?.results ?? []) as { resource: string; decision: string }[];
      expect(results.map(({ resource, decision }) => [resource, decision])).toEqual([
        ['arn:aws:s3:::bucket/a', 'allowed'],
        ['arn:aws:s3:::bucket/b', 'implicitDeny'],
      ]);
      expect(iamMock.commandCalls(SimulateCustomPolicyCommand)[0]?.args[0].input).toMatchObject({
        PolicyInputList: [ALLOW_SQS],
        PermissionsBoundaryPolicyInputList: [ALLOW_SQS],
      });
    });

    it('should refuse an action without a service prefix before calling IAM', async () => {
      // Act
      const response = await callRoute(routes(), SIMULATIONS_PATH, 'POST', {
        source: { type: 'principal', arn: USER_ARN },
        actions: ['SendMessage'],
      });

      // Assert
      expect(response.status).toBe(400);
      expect(iamMock.calls()).toHaveLength(0);
    });

    it('should answer 404 for a principal that does not exist', async () => {
      // Arrange
      iamMock
        .on(SimulatePrincipalPolicyCommand)
        .rejects(
          iamError('NoSuchEntityException', 404, 'Unable to retrieve specified IAM entity.'),
        );

      // Act
      const response = await callRoute(routes(), SIMULATIONS_PATH, 'POST', {
        source: { type: 'principal', arn: USER_ARN },
        actions: ['sqs:SendMessage'],
      });

      // Assert
      expect(response.status).toBe(404);
    });
  });

  describe('POST /policy-simulator/context-keys', () => {
    it('should list the condition keys of the custom policy and its boundary', async () => {
      // Arrange
      iamMock
        .on(GetContextKeysForCustomPolicyCommand)
        .resolves({ ContextKeyNames: ['aws:SourceIp'] });

      // Act
      const response = await callRoute(routes(), '/policy-simulator/context-keys', 'POST', {
        source: { type: 'custom', policies: [ALLOW_SQS], permissionsBoundary: ALLOW_SQS },
      });

      // Assert
      expect(response.body).toEqual({ contextKeys: ['aws:SourceIp'] });
      expect(iamMock.commandCalls(GetContextKeysForCustomPolicyCommand)[0]?.args[0].input).toEqual({
        PolicyInputList: [ALLOW_SQS, ALLOW_SQS],
      });
    });
  });
});
