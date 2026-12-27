import {
  BedrockAgentCoreControlClient,
  CreateAgentRuntimeCommand,
  CreateBrowserCommand,
  CreateGatewayCommand,
  CreateOnlineEvaluationConfigCommand,
  GetAgentRuntimeCommand,
  GetBrowserCommand,
  GetGatewayCommand,
  GetOnlineEvaluationConfigCommand,
  ResourceNotFoundException,
  UpdateAgentRuntimeCommand,
  UpdateGatewayCommand,
  UpdateOnlineEvaluationConfigCommand,
} from '@aws-sdk/client-bedrock-agentcore-control';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestAgentCoreContext, withApiErrors } from '../agentcore-test-context.js';
import { createAgentCoreRoutes } from '../routes.js';

const controlMock = mockClient(BedrockAgentCoreControlClient);
const routes = withApiErrors(createAgentCoreRoutes(createTestAgentCoreContext()));

const roleArn = 'arn:aws:iam::000000000000:role/lc-new-role';

const CREATES: [string, string, object][] = [
  [
    'agent',
    '/agent-runtimes',
    {
      name: 'lc_agent',
      roleArn,
      source: {
        type: 'CONTAINER',
        containerUri: '000000000000.dkr.ecr.us-east-1.amazonaws.com/lc:v1',
      },
    },
  ],
  ['gateway', '/gateways', { name: 'lc-gateway', roleArn, authorizer: { type: 'AWS_IAM' } }],
  ['browser', '/browsers', { name: 'lc_browser', executionRoleArn: roleArn }],
  [
    'evaluation configuration',
    '/evaluation-configurations',
    {
      name: 'lc_configuration',
      roleArn,
      serviceNames: ['lc'],
      logGroupNames: ['/lc'],
      evaluatorIds: ['Builtin.Helpfulness'],
      samplingPercentage: 10,
    },
  ],
];

const UPDATES: [string, string][] = [
  ['agent', '/agent-runtimes/lc_agent-abcdefghij'],
  ['gateway', '/gateways/lc-gateway-abcdefghij'],
  ['evaluation configuration', '/evaluation-configurations/lc_configuration-abcdefghij'],
];

const gone = () =>
  new ResourceNotFoundException({ message: 'Not found', $metadata: { httpStatusCode: 404 } });

/**
 * A form deletes its new service role after a refusal (4xx). A save that went through must not
 * answer with one, only because the resource could not be read afterwards.
 */
describe('A save with a new service role', () => {
  beforeEach(() => {
    controlMock.reset();
    controlMock.on(CreateAgentRuntimeCommand).resolves({});
    controlMock.on(CreateGatewayCommand).resolves({});
    controlMock.on(CreateBrowserCommand).resolves({});
    controlMock.on(CreateOnlineEvaluationConfigCommand).resolves({});
    controlMock.on(UpdateAgentRuntimeCommand).resolves({});
    controlMock.on(UpdateGatewayCommand).resolves({});
    controlMock.on(UpdateOnlineEvaluationConfigCommand).resolves({});
    const reads = [
      GetAgentRuntimeCommand,
      GetGatewayCommand,
      GetBrowserCommand,
      GetOnlineEvaluationConfigCommand,
    ];
    for (const read of reads) controlMock.on(read as typeof GetGatewayCommand).rejects(gone());
  });

  it.each(CREATES)(
    'should not look refused when the new %s cannot be read',
    async (resource, path, input) => {
      const { status, body } = await callRoute(routes, path, 'POST', input);
      expect(status, JSON.stringify(body)).toBe(500);
      expect(body?.error).toMatchObject({
        message: `The ${resource} was created, but it could not be read afterwards: Not found`,
      });
    },
  );

  it.each(UPDATES)(
    'should not look refused when the saved %s cannot be read',
    async (resource, path) => {
      controlMock.on(GetAgentRuntimeCommand).resolvesOnce({}).rejects(gone());
      controlMock.on(GetGatewayCommand).resolvesOnce({}).rejects(gone());
      controlMock.on(GetOnlineEvaluationConfigCommand).resolvesOnce({}).rejects(gone());
      const { status, body } = await callRoute(routes, path, 'PATCH', { roleArn });
      expect(status, JSON.stringify(body)).toBe(500);
      expect(body?.error).toMatchObject({
        message: `The ${resource} was updated, but it could not be read afterwards: Not found`,
      });
    },
  );
});
