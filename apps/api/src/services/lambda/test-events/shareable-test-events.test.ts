import { GetFunctionConfigurationCommand, LambdaClient } from '@aws-sdk/client-lambda';
import {
  CreateRegistryCommand,
  CreateSchemaCommand,
  DeleteSchemaCommand,
  DescribeSchemaCommand,
  SchemasClient,
  UpdateSchemaCommand,
} from '@aws-sdk/client-schemas';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { apiError } from '../lambda-common.js';
import {
  activeConfiguration,
  callRoute,
  createTestLambdaContext,
  TEST_FUNCTION_NAME,
  withApiErrors,
} from '../lambda-test-context.js';
import { createTestEventsRoutes } from './routes.js';

const lambdaMock = mockClient(LambdaClient);
const schemasMock = mockClient(SchemasClient);
const routes = withApiErrors(createTestEventsRoutes(createTestLambdaContext()));
const EVENTS_PATH = `/functions/${TEST_FUNCTION_NAME}/shareable-test-events`;
const SCHEMA_NAME = `_${TEST_FUNCTION_NAME}-schema`;

function schemaWith(examples: Record<string, unknown>) {
  return {
    Content: JSON.stringify({
      openapi: '3.0.0',
      info: { version: '1.0.0', title: 'Event' },
      paths: {},
      components: {
        schemas: { Event: { type: 'object' } },
        examples: Object.fromEntries(
          Object.entries(examples).map(([name, value]) => [name, { value }]),
        ),
      },
    }),
  };
}

function savedExamples(): unknown {
  const [call] = [
    ...schemasMock.commandCalls(CreateSchemaCommand),
    ...schemasMock.commandCalls(UpdateSchemaCommand),
  ];
  return JSON.parse(call?.args[0].input.Content ?? '{}').components.examples;
}

beforeEach(() => {
  lambdaMock.reset();
  schemasMock.reset();
  lambdaMock.on(GetFunctionConfigurationCommand).resolves(activeConfiguration());
});

describe('shareable test events', () => {
  it('should list no events when the registry does not exist yet', async () => {
    // Arrange
    schemasMock
      .on(DescribeSchemaCommand)
      .rejects(apiError('NotFoundException', 404, 'Registry does not exist.'));

    // Act
    const response = await callRoute(routes, EVENTS_PATH);

    // Assert
    expect(response.body).toEqual({ events: [] });
  });

  it("should list the examples of the function's schema as formatted JSON", async () => {
    // Arrange
    schemasMock.on(DescribeSchemaCommand).resolves(schemaWith({ order: { id: 7 } }));

    // Act
    const response = await callRoute(routes, EVENTS_PATH);

    // Assert
    expect(schemasMock.commandCalls(DescribeSchemaCommand)[0]?.args[0].input).toEqual({
      RegistryName: 'lambda-testevent-schemas',
      SchemaName: SCHEMA_NAME,
    });
    expect(response.body).toEqual({ events: [{ name: 'order', event: '{\n  "id": 7\n}' }] });
  });

  it('should create the registry and the schema for the first event', async () => {
    // Arrange
    schemasMock
      .on(DescribeSchemaCommand)
      .rejects(apiError('NotFoundException', 404, 'Registry does not exist.'));
    schemasMock.on(CreateRegistryCommand).resolves({});
    schemasMock.on(CreateSchemaCommand).resolves({});

    // Act
    const response = await callRoute(routes, `${EVENTS_PATH}/order`, 'PUT', {
      event: '{"id": 7}',
    });

    // Assert
    expect(response.status).toBe(204);
    expect(schemasMock.commandCalls(CreateRegistryCommand)).toHaveLength(1);
    expect(schemasMock.commandCalls(CreateSchemaCommand)[0]?.args[0].input).toMatchObject({
      SchemaName: SCHEMA_NAME,
      Type: 'OpenApi3',
    });
    expect(savedExamples()).toEqual({ order: { value: { id: 7 } } });
  });

  it('should add an event to the existing schema and keep the others', async () => {
    // Arrange
    schemasMock.on(DescribeSchemaCommand).resolves(schemaWith({ order: { id: 7 } }));
    schemasMock.on(UpdateSchemaCommand).resolves({});

    // Act
    await callRoute(routes, `${EVENTS_PATH}/refund`, 'PUT', { event: '[1, 2]' });

    // Assert
    expect(schemasMock.commandCalls(CreateRegistryCommand)).toHaveLength(0);
    expect(savedExamples()).toEqual({ order: { value: { id: 7 } }, refund: { value: [1, 2] } });
  });

  it('should refuse an event that is not JSON or a name the console refuses', async () => {
    // Act
    const badEvent = await callRoute(routes, `${EVENTS_PATH}/order`, 'PUT', { event: '{' });
    const badName = await callRoute(routes, `${EVENTS_PATH}/my%20event`, 'PUT', { event: '{}' });

    // Assert
    expect(badEvent.status).toBe(400);
    expect(badName.status).toBe(400);
    expect(schemasMock.calls()).toHaveLength(0);
  });

  it('should delete the schema with its last event', async () => {
    // Arrange
    schemasMock.on(DescribeSchemaCommand).resolves(schemaWith({ order: { id: 7 } }));
    schemasMock.on(DeleteSchemaCommand).resolves({});

    // Act
    const response = await callRoute(routes, `${EVENTS_PATH}/order`, 'DELETE');

    // Assert
    expect(response.status).toBe(204);
    expect(schemasMock.commandCalls(DeleteSchemaCommand)[0]?.args[0].input.SchemaName).toBe(
      SCHEMA_NAME,
    );
  });

  it('should answer 404 for an event that does not exist', async () => {
    // Arrange
    schemasMock.on(DescribeSchemaCommand).resolves(schemaWith({ order: { id: 7 } }));

    // Act
    const response = await callRoute(routes, `${EVENTS_PATH}/refund`, 'DELETE');

    // Assert
    expect(response.status).toBe(404);
  });
});
