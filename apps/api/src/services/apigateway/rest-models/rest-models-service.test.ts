import {
  APIGatewayClient,
  CreateModelCommand,
  GetModelCommand,
  GetModelsCommand,
  UpdateModelCommand,
} from '@aws-sdk/client-api-gateway';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestApigatewayContext } from '../apigateway-test-context.js';
import { createRestModelsService } from './rest-models-service.js';
import { createModelSchema } from './schemas.js';

const API_ID = 'r1s2t3u4v5';
const apiGatewayMock = mockClient(APIGatewayClient);
const service = createRestModelsService(createTestApigatewayContext());

beforeEach(() => apiGatewayMock.reset());

describe('REST models', () => {
  it('should list the models by name', async () => {
    // Arrange
    apiGatewayMock.on(GetModelsCommand).resolves({
      items: [
        { id: 'm2', name: 'Pet', contentType: 'application/json', schema: '{}' },
        { id: 'm1', name: 'Empty', contentType: 'application/json', schema: '{}' },
      ],
    });

    // Act
    const models = await service.listModels(API_ID);

    // Assert
    expect(models.map((model) => model.name)).toEqual(['Empty', 'Pet']);
  });

  it('should leave out an empty description when creating', async () => {
    // Arrange
    apiGatewayMock.on(CreateModelCommand).resolves({ id: 'm1', name: 'Pet' });

    // Act
    await service.createModel(API_ID, {
      name: 'Pet',
      description: '',
      contentType: 'application/json',
      schema: '{}',
    });

    // Assert
    expect(apiGatewayMock.commandCalls(CreateModelCommand)[0]?.args[0].input).toEqual({
      restApiId: API_ID,
      name: 'Pet',
      description: undefined,
      contentType: 'application/json',
      schema: '{}',
    });
  });

  it('should replace only the schema when only the schema changed', async () => {
    // Arrange
    apiGatewayMock
      .on(GetModelCommand)
      .resolves({ name: 'Pet', description: 'A pet', schema: '{}' });
    apiGatewayMock.on(UpdateModelCommand).resolves({ name: 'Pet' });

    // Act
    await service.updateModel(API_ID, 'Pet', { description: 'A pet', schema: '{"type":"object"}' });

    // Assert
    expect(apiGatewayMock.commandCalls(UpdateModelCommand)[0]?.args[0].input).toEqual({
      restApiId: API_ID,
      modelName: 'Pet',
      patchOperations: [{ op: 'replace', path: '/schema', value: '{"type":"object"}' }],
    });
  });

  it('should refuse a model name with symbols and a schema that is not a JSON object', () => {
    // Act
    const result = createModelSchema.safeParse({
      name: 'my-pet',
      description: '',
      contentType: 'application/json',
      schema: '[]',
    });

    // Assert
    expect(result.success ? [] : result.error.issues.map((issue) => issue.path[0])).toEqual([
      'name',
      'schema',
    ]);
  });
});
