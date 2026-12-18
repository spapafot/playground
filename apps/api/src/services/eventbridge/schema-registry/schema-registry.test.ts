import {
  DescribeSchemaCommand,
  ListSchemasCommand,
  ListSchemaVersionsCommand,
  ListTagsForResourceCommand,
  SchemasClient,
  SearchSchemasCommand,
  TagResourceCommand,
  UntagResourceCommand,
  UpdateSchemaCommand,
} from '@aws-sdk/client-schemas';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestContext } from '../eventbridge-test-context.js';
import { createEventBridgeRoutes } from '../routes.js';
import { getSchema, listSchemas, setSchemaTags, updateSchema } from './schema-registry-service.js';

const schemasMock = mockClient(SchemasClient);
const context = createTestContext();
const SCHEMA_ARN = 'arn:aws:schemas:us-east-1:000000000000:schema/orders/orders@OrderPlaced';

describe('schema registry', () => {
  beforeEach(() => {
    schemasMock.reset();
  });

  it('should follow every page of the schemas of a registry', async () => {
    // Arrange
    schemasMock
      .on(ListSchemasCommand)
      .resolvesOnce({ Schemas: [{ SchemaName: 'a', VersionCount: 2 }], NextToken: 'next' })
      .resolves({ Schemas: [{ SchemaName: 'b', VersionCount: 1 }] });

    // Act
    const schemas = await listSchemas(context, 'aws.events');

    // Assert
    expect(schemas).toMatchObject([
      { name: 'a', registryName: 'aws.events', versionCount: 2 },
      { name: 'b', versionCount: 1 },
    ]);
  });

  it('should search the registry when keywords are given', async () => {
    // Arrange
    schemasMock.on(SearchSchemasCommand).resolves({
      Schemas: [
        {
          SchemaName: 'orders@OrderPlaced',
          SchemaVersions: [
            { SchemaVersion: '1', CreatedDate: new Date('2026-12-01T00:00:00Z') },
            { SchemaVersion: '2', CreatedDate: new Date('2026-12-02T00:00:00Z') },
          ],
        },
      ],
    });
    const routes = createEventBridgeRoutes(context);

    // Act
    const response = await routes.request('/schema-registries/orders/schemas?keywords=%20order%20');

    // Assert
    expect(await response.json()).toEqual({
      schemas: [
        {
          name: 'orders@OrderPlaced',
          registryName: 'orders',
          versionCount: 2,
          modifiedAt: '2026-12-02T00:00:00.000Z',
        },
      ],
    });
    expect(schemasMock.commandCalls(SearchSchemasCommand)[0]?.args[0].input).toMatchObject({
      RegistryName: 'orders',
      Keywords: 'order',
    });
    expect(schemasMock.commandCalls(ListSchemasCommand)).toHaveLength(0);
  });

  it('should read a version of a schema with every version and no ARN for AWS schemas', async () => {
    schemasMock.on(DescribeSchemaCommand).resolves({
      SchemaName: 'aws.ec2@Change',
      SchemaArn: '',
      SchemaVersion: '1',
      Type: 'OpenApi3',
      Content: '{"openapi":"3.0.0"}',
    });
    schemasMock.on(ListSchemaVersionsCommand).resolves({
      SchemaVersions: [{ SchemaVersion: '1', Type: 'OpenApi3' }],
    });

    const schema = await getSchema(context, 'aws.events', 'aws.ec2@Change', '1');

    expect(schema).toMatchObject({
      arn: null,
      version: '1',
      versions: [{ version: '1', type: 'OpenApi3' }],
    });
    expect(schemasMock.commandCalls(DescribeSchemaCommand)[0]?.args[0].input).toMatchObject({
      SchemaVersion: '1',
    });
  });

  it('should change only the description when an update has no content', async () => {
    schemasMock.on(UpdateSchemaCommand).resolves({ SchemaVersion: '1' });

    await updateSchema(context, 'orders', 'orders@OrderPlaced', {
      type: 'OpenApi3',
      description: 'Placed orders',
    });

    const input = schemasMock.commandCalls(UpdateSchemaCommand)[0]?.args[0].input;
    expect(input).toEqual({
      RegistryName: 'orders',
      SchemaName: 'orders@OrderPlaced',
      Description: 'Placed orders',
      Type: undefined,
      Content: undefined,
    });
  });

  it('should remove the tags that are gone and set the others', async () => {
    schemasMock.on(ListTagsForResourceCommand).resolves({ Tags: { old: '1', kept: '2' } });

    await setSchemaTags(context, SCHEMA_ARN, { kept: '3' });

    expect(schemasMock.commandCalls(UntagResourceCommand)[0]?.args[0].input.TagKeys).toEqual([
      'old',
    ]);
    expect(schemasMock.commandCalls(TagResourceCommand)[0]?.args[0].input.Tags).toEqual({
      kept: '3',
    });
  });

  it('should refuse a schema whose content is not a JSON object', async () => {
    const routes = createEventBridgeRoutes(context);

    const response = await routes.request('/schema-registries/orders/schemas', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'orders@OrderPlaced', type: 'OpenApi3', content: '[]' }),
    });

    expect(response.status).toBe(400);
  });
});
