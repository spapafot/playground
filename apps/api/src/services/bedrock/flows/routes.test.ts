import {
  BedrockAgentClient,
  CreateFlowAliasCommand,
  CreateFlowCommand,
  CreateFlowVersionCommand,
  DeleteFlowCommand,
  DeleteFlowVersionCommand,
  type FlowDefinition,
  GetFlowAliasCommand,
  GetFlowCommand,
  type GetFlowResponse,
  ListFlowAliasesCommand,
  ListFlowsCommand,
  ListFlowVersionsCommand,
  PrepareFlowCommand,
  UpdateFlowAliasCommand,
  UpdateFlowCommand,
  ValidateFlowDefinitionCommand,
  ValidationException,
} from '@aws-sdk/client-bedrock-agent';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestBedrockContext, withApiErrors } from '../bedrock-test-context.js';
import { createFlowsRoutes } from './routes.js';

const agentMock = mockClient(BedrockAgentClient);
const routes = withApiErrors(createFlowsRoutes(createTestBedrockContext()));

const FLOW_ID = 'FLOW123456';
const FLOW_PATH = `/flows/${FLOW_ID}`;
const ALIASES_PATH = `${FLOW_PATH}/aliases`;
const ROLE_ARN = 'arn:aws:iam::000000000000:role/lc-flow-role';
const KEY_ARN = 'arn:aws:kms:us-east-1:000000000000:key/11111111-2222-3333-4444-555555555555';
const SAVED_AT = new Date('2026-12-20T10:00:00.000Z');

function definitionWith(connectionName: string): FlowDefinition {
  return {
    nodes: [
      {
        name: 'FlowInput',
        type: 'Input',
        configuration: { input: {} },
        outputs: [{ name: 'document', type: 'String' }],
      },
      {
        name: 'FlowOutput',
        type: 'Output',
        configuration: { output: {} },
        inputs: [{ name: 'document', type: 'String', expression: '$.data' }],
      },
    ],
    connections: [
      {
        name: connectionName,
        type: 'Data',
        source: 'FlowInput',
        target: 'FlowOutput',
        configuration: { data: { sourceOutput: 'document', targetInput: 'document' } },
      },
    ],
  };
}

const DEFINITION = definitionWith('InputToOutput');

function flow(fields: Partial<GetFlowResponse> = {}): GetFlowResponse {
  return {
    id: FLOW_ID,
    arn: `arn:aws:bedrock:us-east-1:000000000000:flow/${FLOW_ID}`,
    name: 'lc-flow',
    description: 'Summaries',
    status: 'Prepared',
    version: 'DRAFT',
    executionRoleArn: ROLE_ARN,
    customerEncryptionKeyArn: KEY_ARN,
    definition: DEFINITION,
    createdAt: SAVED_AT,
    updatedAt: SAVED_AT,
    ...fields,
  };
}

function refusal(message: string): ValidationException {
  return new ValidationException({ message, $metadata: { httpStatusCode: 400 } });
}

async function patchFlow(body: unknown, stored = flow()) {
  agentMock.on(GetFlowCommand).resolves(stored);
  agentMock.on(UpdateFlowCommand).resolves(stored);
  agentMock.on(PrepareFlowCommand).resolves({});
  agentMock.on(ValidateFlowDefinitionCommand).resolves({ validations: [] });
  const response = await callRoute(routes, FLOW_PATH, 'PATCH', body);
  return { response, sent: agentMock.commandCalls(UpdateFlowCommand)[0]?.args[0].input };
}

describe('flow routes', () => {
  beforeEach(() => agentMock.reset());

  it('should list the flows of every page', async () => {
    // Arrange
    agentMock
      .on(ListFlowsCommand)
      .resolvesOnce({ flowSummaries: [flow()], nextToken: 'more' })
      .resolvesOnce({ flowSummaries: [flow({ id: 'FLOW654321', description: undefined })] });

    // Act
    const { body } = await callRoute(routes, '/flows');

    // Assert
    expect(body).toEqual({
      flows: [
        expect.objectContaining({ id: FLOW_ID, name: 'lc-flow', status: 'Prepared' }),
        expect.objectContaining({ id: 'FLOW654321', description: null }),
      ],
    });
  });

  it('should say which node or connection a validation message is about', async () => {
    // Arrange
    agentMock.on(GetFlowCommand).resolves(flow());
    agentMock.on(ValidateFlowDefinitionCommand).resolves({
      validations: [
        {
          severity: 'Error',
          message: 'Malformed.',
          details: {
            malformedNodeInputExpression: { node: 'FlowOutput', input: 'document', cause: 'Why' },
          },
        },
        {
          severity: 'Error',
          message: 'Cycle.',
          details: { cyclicConnection: { connection: 'InputToOutput' } },
        },
        { severity: 'Error', message: 'No start.', details: { missingStartingNodes: {} } },
      ],
    });

    // Act
    const { body } = await callRoute(routes, FLOW_PATH);

    // Assert
    expect(body?.flow).toMatchObject({
      definition: DEFINITION,
      validations: [
        { message: 'Malformed.', node: 'FlowOutput', connection: null, cause: 'Why' },
        { message: 'Cycle.', node: null, connection: 'InputToOutput', cause: null },
        { message: 'No start.', node: null, connection: null, cause: null },
      ],
    });
  });

  it('should duplicate the draft with its role and key, and prepare the copy', async () => {
    // Arrange
    agentMock.on(GetFlowCommand).resolves(flow());
    agentMock.on(CreateFlowCommand).resolves(flow({ id: 'COPY123456', name: 'copy' }));
    agentMock.on(PrepareFlowCommand).resolves({});

    // Act
    const { status, body } = await callRoute(routes, `${FLOW_PATH}/duplicate`, 'POST', {
      name: 'copy',
    });

    // Assert
    expect(status).toBe(201);
    expect(body?.flow).toMatchObject({ id: 'COPY123456', name: 'copy' });
    expect(agentMock.commandCalls(CreateFlowCommand)[0]?.args[0].input).toMatchObject({
      name: 'copy',
      description: 'Summaries',
      executionRoleArn: ROLE_ARN,
      customerEncryptionKeyArn: KEY_ARN,
      definition: DEFINITION,
    });
    expect(agentMock.commandCalls(PrepareFlowCommand)[0]?.args[0].input).toEqual({
      flowIdentifier: 'COPY123456',
    });
  });

  it('should delete a flow with its versions and aliases', async () => {
    // Arrange
    agentMock.on(DeleteFlowCommand).resolves({});

    // Act
    const { status } = await callRoute(routes, FLOW_PATH, 'DELETE');

    // Assert
    expect(status).toBe(204);
    expect(agentMock.commandCalls(DeleteFlowCommand)[0]?.args[0].input).toEqual({
      flowIdentifier: FLOW_ID,
      skipResourceInUseCheck: true,
    });
  });

  describe('update', () => {
    it('should send back what an edit of the description leaves alone, and prepare again', async () => {
      // Act
      const { response, sent } = await patchFlow({ description: '' });

      // Assert
      expect(response).toMatchObject({
        status: 200,
        body: { flow: { definition: DEFINITION, validations: [] } },
      });
      expect(sent).toEqual({
        flowIdentifier: FLOW_ID,
        name: 'lc-flow',
        description: undefined,
        executionRoleArn: ROLE_ARN,
        customerEncryptionKeyArn: KEY_ARN,
        definition: DEFINITION,
      });
      expect(agentMock.commandCalls(PrepareFlowCommand)).toHaveLength(1);
    });

    it('should not prepare a flow without a definition', async () => {
      // Act
      const { response } = await patchFlow({ name: 'new' }, flow({ definition: undefined }));

      // Assert
      expect(response.status).toBe(200);
      expect(agentMock.commandCalls(PrepareFlowCommand)).toHaveLength(0);
    });

    it('should refuse a definition that was changed elsewhere', async () => {
      // Act
      const { response, sent } = await patchFlow({
        definition: definitionWith('Mine'),
        loaded: { definition: definitionWith('Older') },
      });

      // Assert
      expect(response).toMatchObject({
        status: 409,
        body: { error: { code: 'ChangedSinceOpened' } },
      });
      expect(sent).toBeUndefined();
    });

    it('should save a definition over the one the builder was opened with', async () => {
      // Act
      const { sent } = await patchFlow({
        definition: definitionWith('Mine'),
        loaded: { definition: DEFINITION },
      });

      // Assert
      expect(sent?.definition).toEqual(definitionWith('Mine'));
    });

    it('should refuse a first definition when the flow has one by now', async () => {
      // Act
      const { response } = await patchFlow({
        definition: definitionWith('Mine'),
        loaded: { definition: null },
      });

      // Assert
      expect(response.status).toBe(409);
    });

    it('should say that the flow was saved when only the prepare failed', async () => {
      // Arrange
      agentMock.on(GetFlowCommand).resolves(flow());
      agentMock.on(UpdateFlowCommand).resolves(flow());
      agentMock.on(PrepareFlowCommand).rejects(refusal('Busy.'));

      // Act
      const { status, body } = await callRoute(routes, FLOW_PATH, 'PATCH', { name: 'new' });

      // Assert
      expect(status).toBe(400);
      expect(body?.error).toMatchObject({
        message: 'The flow was saved, but it could not be prepared. Busy.',
      });
    });

    it('should not report a saved flow as refused when it can not be read afterwards', async () => {
      // Arrange
      agentMock.on(GetFlowCommand).resolvesOnce(flow()).rejects(refusal('Busy.'));
      agentMock.on(UpdateFlowCommand).resolves(flow());
      agentMock.on(PrepareFlowCommand).resolves({});

      // Act
      const { status, body } = await callRoute(routes, FLOW_PATH, 'PATCH', { name: 'new' });

      // Assert
      expect(status).toBe(500);
      expect(body?.error).toMatchObject({
        message: 'The flow was saved, but it could not be read afterwards: Busy.',
      });
    });

    it('should name a member of a node that Bedrock does not know', async () => {
      // Arrange
      const [input, output] = DEFINITION.nodes ?? [];
      const definition = { nodes: [{ ...input, inputss: [] }, output] };

      // Act
      const { response, sent } = await patchFlow({ definition });

      // Assert
      expect(response.status).toBe(400);
      expect(JSON.stringify(response.body)).toContain('inputss');
      expect(sent).toBeUndefined();
    });

    it('should take the nested definition of a loop node', async () => {
      // Arrange
      const loop = {
        name: 'Repeat',
        type: 'Loop',
        configuration: { loop: { definition: { nodes: DEFINITION.nodes } } },
      };

      // Act
      const { response, sent } = await patchFlow({ definition: { nodes: [loop] } });

      // Assert
      expect(response.status).toBe(200);
      expect(sent?.definition).toEqual({ nodes: [loop] });
    });
  });

  describe('versions and aliases', () => {
    it('should list the versions without the working draft', async () => {
      // Arrange
      const version = { id: FLOW_ID, arn: '', status: 'Prepared' as const, createdAt: SAVED_AT };
      agentMock.on(ListFlowVersionsCommand).resolves({
        flowVersionSummaries: [
          { ...version, version: 'DRAFT' },
          { ...version, version: '1' },
        ],
      });

      // Act
      const { body } = await callRoute(routes, `${FLOW_PATH}/versions`);

      // Assert
      expect(body).toEqual({
        versions: [{ version: '1', status: 'Prepared', createdAt: SAVED_AT.toISOString() }],
      });
    });

    it('should never delete the working draft as a version', async () => {
      // Act
      const { status } = await callRoute(routes, `${FLOW_PATH}/versions/DRAFT`, 'DELETE');

      // Assert
      expect(status).toBe(400);
      expect(agentMock.commandCalls(DeleteFlowVersionCommand)).toHaveLength(0);
    });

    it("should leave Bedrock's test alias out of the list", async () => {
      // Arrange
      const alias = { flowId: FLOW_ID, arn: '', createdAt: SAVED_AT, updatedAt: SAVED_AT };
      agentMock.on(ListFlowAliasesCommand).resolves({
        flowAliasSummaries: [
          { ...alias, id: 'TSTALIASID', name: 'TSTALIASID', routingConfiguration: [] },
          {
            ...alias,
            id: 'ALIAS12345',
            name: 'prod',
            routingConfiguration: [{ flowVersion: '2' }],
          },
        ],
      });

      // Act
      const { body } = await callRoute(routes, ALIASES_PATH);

      // Assert
      expect(body?.aliases).toEqual([
        expect.objectContaining({ id: 'ALIAS12345', name: 'prod', version: '2' }),
      ]);
    });

    it('should delete the version that it published for an alias that was refused', async () => {
      // Arrange
      agentMock.on(CreateFlowVersionCommand).resolves({ ...flow(), version: '3' });
      agentMock.on(CreateFlowAliasCommand).rejects(refusal('Bad alias.'));
      agentMock.on(DeleteFlowVersionCommand).resolves({});

      // Act
      const { status, body } = await callRoute(routes, ALIASES_PATH, 'POST', { name: 'prod' });

      // Assert
      expect(status).toBe(400);
      expect(body?.error).toMatchObject({ message: 'Bad alias.' });
      expect(agentMock.commandCalls(DeleteFlowVersionCommand)[0]?.args[0].input).toEqual({
        flowIdentifier: FLOW_ID,
        flowVersion: '3',
      });
    });

    describe('alias update', () => {
      const STORED = {
        name: 'prod',
        description: 'Live',
        routingConfiguration: [{ flowVersion: '2' }],
        concurrencyConfiguration: { type: 'Manual' as const, maxConcurrency: 3 },
        flowId: FLOW_ID,
        id: 'ALIAS12345',
        arn: '',
        createdAt: SAVED_AT,
        updatedAt: SAVED_AT,
      };

      async function patchAlias(body: unknown) {
        agentMock.on(GetFlowAliasCommand).resolves(STORED);
        agentMock.on(UpdateFlowAliasCommand).resolves(STORED);
        const { status } = await callRoute(routes, `${ALIASES_PATH}/ALIAS12345`, 'PATCH', body);
        return { status, sent: agentMock.commandCalls(UpdateFlowAliasCommand)[0]?.args[0].input };
      }

      it('should keep the description, the version and the concurrency', async () => {
        // Act
        const { sent } = await patchAlias({ name: 'live' });

        // Assert
        expect(sent).toMatchObject({
          name: 'live',
          description: 'Live',
          routingConfiguration: [{ flowVersion: '2' }],
          concurrencyConfiguration: { type: 'Manual', maxConcurrency: 3 },
        });
      });

      it('should refuse a version when the alias was moved elsewhere', async () => {
        // Act
        const { status, sent } = await patchAlias({ version: '3', loaded: { version: '1' } });

        // Assert
        expect(status).toBe(409);
        expect(sent).toBeUndefined();
      });

      it('should publish a version for the alias', async () => {
        // Arrange
        agentMock.on(CreateFlowVersionCommand).resolves({ ...flow(), version: '4' });

        // Act
        const { sent } = await patchAlias({ version: null, loaded: { version: '2' } });

        // Assert
        expect(sent?.routingConfiguration).toEqual([{ flowVersion: '4' }]);
      });
    });
  });
});
