import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import { createEventBridgeLiveHelpers } from '../eventbridge-live-helpers.js';
import type { RegistrySummary, SchemaDetail, SchemaSummary } from './schema-registry-service.js';

const POLL_INTERVAL_MS = 250;
const POLL_ATTEMPTS = 40;
const ZIP_SIGNATURE = [0x50, 0x4b, 0x03, 0x04];
const AWS_SCHEMA = 'aws.ec2@EC2InstanceStateChangeNotification';
const ORDER_EVENT = JSON.stringify({
  version: '0',
  id: '1',
  'detail-type': 'Order Placed',
  source: 'orders',
  account: '000000000000',
  time: '2026-12-18T08:00:00Z',
  region: 'us-east-1',
  resources: [],
  detail: { orderId: 'o-1', total: 12 },
});

describeLive('Schema registry against the live emulator', () => {
  const live = createEventBridgeLiveHelpers(liveApp());
  const registryName = uniqueName('lc-evt-reg');
  const schemaName = 'orders@OrderPlaced';
  const registryPath = `/api/eventbridge/schema-registries/${registryName}`;
  const schemaPath = `${registryPath}/schemas/${schemaName}`;

  const getSchema = async (version?: string) =>
    (
      await live.sendJson<{ schema: SchemaDetail }>(
        'GET',
        version ? `${schemaPath}?version=${version}` : schemaPath,
      )
    ).schema;

  beforeAll(async () => {
    await live.sendJson(
      'POST',
      '/api/eventbridge/schema-registries',
      { name: registryName, description: 'Orders' },
      201,
    );
  });

  afterAll(async () => {
    await live.send('DELETE', schemaPath);
    await live.send('DELETE', registryPath);
  });

  it('should list the schemas of AWS events in their own registry', async () => {
    // Act
    const { registries } = await live.sendJson<{ registries: RegistrySummary[] }>(
      'GET',
      '/api/eventbridge/schema-registries',
    );
    const { schemas } = await live.sendJson<{ schemas: SchemaSummary[] }>(
      'GET',
      '/api/eventbridge/schema-registries/aws.events/schemas',
    );

    // Assert
    expect(registries).toContainEqual(
      expect.objectContaining({ name: 'aws.events', isAwsManaged: true }),
    );
    expect(registries).toContainEqual(
      expect.objectContaining({ name: registryName, isAwsManaged: false }),
    );
    expect(schemas.map(({ name }) => name)).toContain(AWS_SCHEMA);
  });

  it('should create a schema discovered from an event and add a version', async () => {
    // Arrange
    const { content } = await live.sendJson<{ content: string }>(
      'POST',
      '/api/eventbridge/schema-discovery',
      { event: ORDER_EVENT, type: 'OpenApi3' },
    );
    expect(content).toContain('orderId');

    // Act
    await live.sendJson(
      'POST',
      `${registryPath}/schemas`,
      { name: schemaName, type: 'OpenApi3', content },
      201,
    );
    const { version } = await live.sendJson<{ version: string }>('PUT', schemaPath, {
      type: 'OpenApi3',
      content: content.replace('orderId', 'orderNumber'),
      description: 'Placed orders',
    });
    await live.send('PUT', `${schemaPath}/tags`, { tags: { team: 'orders' } });

    // Assert
    expect(version).toBe('2');
    const latest = await getSchema();
    expect(latest).toMatchObject({
      version: '2',
      description: 'Placed orders',
      tags: { team: 'orders' },
      versions: [{ version: '1' }, { version: '2' }],
    });
    expect(latest.content).toContain('orderNumber');
    expect((await getSchema('1')).content).toContain('orderId');
  });

  it('should find a schema of the registry by a word of its content', async () => {
    // Arrange
    const refundSchemaPath = `${registryPath}/schemas/orders@Refund`;
    const content = JSON.stringify({
      openapi: '3.0.0',
      info: { title: 'Refund', version: '1.0.0' },
      paths: {},
      components: { schemas: { Refund: { properties: { refundReason: { type: 'string' } } } } },
    });
    await live.sendJson(
      'POST',
      `${registryPath}/schemas`,
      { name: 'orders@Refund', type: 'OpenApi3', content },
      201,
    );

    try {
      // Act: EventBridge indexes a new schema for the search within seconds
      let names: string[] = [];
      for (let attempt = 0; attempt < POLL_ATTEMPTS && names.length === 0; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
        const { schemas } = await live.sendJson<{ schemas: SchemaSummary[] }>(
          'GET',
          `${registryPath}/schemas?keywords=refundReason`,
        );
        names = schemas.map(({ name }) => name);
      }

      // Assert
      expect(names).toEqual(['orders@Refund']);
    } finally {
      await live.send('DELETE', refundSchemaPath);
    }
  });

  it('should generate code bindings and hand them out as a zip archive', async () => {
    // Arrange
    await live.sendJson(
      'POST',
      `/api/eventbridge/schema-registries/aws.events/schemas/${AWS_SCHEMA}/code-bindings`,
      { language: 'Python36' },
      201,
    );

    // Act
    let status = '';
    for (let attempt = 0; attempt < POLL_ATTEMPTS && status !== 'CREATE_COMPLETE'; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
      ({
        codeBinding: { status },
      } = await live.sendJson<{ codeBinding: { status: string } }>(
        'GET',
        `/api/eventbridge/schema-registries/aws.events/schemas/${AWS_SCHEMA}/code-bindings/Python36`,
      ));
    }
    const response = await live.send(
      'GET',
      `/api/eventbridge/schema-registries/aws.events/schemas/${AWS_SCHEMA}/code-bindings/Python36/source`,
    );

    // Assert
    expect(status).toBe('CREATE_COMPLETE');
    expect(response.headers.get('content-type')).toBe('application/zip');
    const bytes = new Uint8Array(await response.arrayBuffer());
    expect([...bytes.slice(0, ZIP_SIGNATURE.length)]).toEqual(ZIP_SIGNATURE);
  });

  it('should export an AWS schema as JSON Schema', async () => {
    // Act
    const { content } = await live.sendJson<{ content: string }>(
      'GET',
      `/api/eventbridge/schema-registries/aws.events/schemas/${AWS_SCHEMA}/export`,
    );

    // Assert
    expect(content).toContain('json-schema.org/draft-04');
  });

  it('should refuse to delete a registry that still holds a schema', async () => {
    // Act
    const response = await live.send('DELETE', registryPath);

    // Assert
    expect(response.status).toBe(409);
  });
});
