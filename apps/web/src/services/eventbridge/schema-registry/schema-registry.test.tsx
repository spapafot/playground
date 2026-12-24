import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import {
  errorBody,
  expectErrorInDialog,
  getRequestBodies,
  mockApi,
  renderApp,
} from '../../../test/test-utils';
import { eventbridgePaths } from '../eventbridge-paths';
import { EVENTBRIDGE_API_PATH } from '../eventbridge-test-data';
import type { RegistryDetail, SchemaDetail, SchemaSummary } from './schema-types';

const REGISTRIES_API_PATH = `${EVENTBRIDGE_API_PATH}/schema-registries`;
const AWS_SCHEMAS_API_PATH = `${REGISTRIES_API_PATH}/aws.events/schemas`;
const ORDERS_API_PATH = `${REGISTRIES_API_PATH}/orders`;
const ORDER_SCHEMA_API_PATH = `${ORDERS_API_PATH}/schemas/${encodeURIComponent('orders@OrderPlaced')}`;
const EC2_SCHEMA = 'aws.ec2@EC2InstanceStateChangeNotification';
const EC2_SCHEMA_API_PATH = `${AWS_SCHEMAS_API_PATH}/${encodeURIComponent(EC2_SCHEMA)}`;
const OPENAPI_CONTENT = '{"openapi":"3.0.0","info":{"title":"OrderPlaced","version":"1.0.0"}}';

const ordersRegistry: RegistryDetail = {
  name: 'orders',
  arn: 'arn:aws:schemas:us-east-1:000000000000:registry/orders',
  isAwsManaged: false,
  description: 'Order events',
  tags: { team: 'orders' },
};

const orderSchemaSummary: SchemaSummary = {
  name: 'orders@OrderPlaced',
  registryName: 'orders',
  versionCount: 2,
  modifiedAt: '2026-12-18T08:00:00.000Z',
};

function createSchemaDetail(changes: Partial<SchemaDetail> = {}): SchemaDetail {
  return {
    name: 'orders@OrderPlaced',
    registryName: 'orders',
    arn: 'arn:aws:schemas:us-east-1:000000000000:schema/orders/orders@OrderPlaced',
    description: 'Placed orders',
    type: 'OpenApi3',
    version: '2',
    versionCreatedAt: '2026-12-18T08:00:00.000Z',
    modifiedAt: '2026-12-18T08:00:00.000Z',
    content: OPENAPI_CONTENT,
    versions: [
      { version: '1', type: 'OpenApi3' },
      { version: '2', type: 'OpenApi3' },
    ],
    tags: {},
    ...changes,
  };
}

function mockSchemaApi(routes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [`GET ${REGISTRIES_API_PATH}`]: {
      body: {
        registries: [
          { name: 'aws.events', arn: '', isAwsManaged: true },
          { name: 'orders', arn: ordersRegistry.arn, isAwsManaged: false },
        ],
      },
    },
    [`GET ${ORDERS_API_PATH}`]: { body: { registry: ordersRegistry } },
    [`GET ${ORDERS_API_PATH}/schemas`]: { body: { schemas: [orderSchemaSummary] } },
    [`GET ${AWS_SCHEMAS_API_PATH}`]: {
      body: {
        schemas: [
          { name: EC2_SCHEMA, registryName: 'aws.events', versionCount: 1, modifiedAt: null },
        ],
      },
    },
    [`GET ${ORDER_SCHEMA_API_PATH}`]: { body: { schema: createSchemaDetail() } },
    ...routes,
  });
}

describe('Schemas page', () => {
  it('should list the schemas of AWS events with links to their details', async () => {
    mockSchemaApi();

    renderApp(eventbridgePaths.schemas());

    const link = await screen.findByRole('link', { name: EC2_SCHEMA });
    expect(link).toHaveAttribute('href', eventbridgePaths.schema('aws.events', EC2_SCHEMA));
  });

  it('should search the schemas of a custom registry by a keyword of their content', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockSchemaApi({
      [`GET ${ORDERS_API_PATH}/schemas`]: {
        body: { schemas: [orderSchemaSummary, { ...orderSchemaSummary, name: 'orders@Refund' }] },
      },
      [`GET ${ORDERS_API_PATH}/schemas?keywords=orderNumber`]: {
        body: { schemas: [orderSchemaSummary] },
      },
    });
    renderApp(eventbridgePaths.schemas('orders'));
    await screen.findByRole('link', { name: 'orders@Refund' });

    // Act
    await user.type(
      screen.getByRole('searchbox', { name: 'Search schemas by keyword' }),
      'orderNumber{Enter}',
    );

    // Assert
    await waitFor(() =>
      expect(screen.queryByRole('link', { name: 'orders@Refund' })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole('link', { name: 'orders@OrderPlaced' })).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(([url]) => String(url).endsWith('?keywords=orderNumber')),
    ).toBe(true);
  });

  it('should keep a registry that holds schemas from being deleted', async () => {
    mockSchemaApi();

    renderApp(eventbridgePaths.schemas('orders'));

    expect(await screen.findByText('Order events')).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'orders@OrderPlaced' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete registry' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('should create a registry with its description and tags', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockSchemaApi({
      [`POST ${REGISTRIES_API_PATH}`]: { status: 201, body: { arn: 'arn' } },
    });
    renderApp(eventbridgePaths.schemas('orders'));
    await user.click(await screen.findByRole('button', { name: 'Create registry' }));
    const dialog = within(screen.getByRole('dialog'));
    await user.type(dialog.getByPlaceholderText('Enter registry name'), 'payments');
    await user.type(dialog.getByRole('textbox', { name: /Description/ }), 'Payment events');

    // Act
    await user.click(dialog.getByRole('button', { name: 'Create' }));

    // Assert
    await screen.findByText('Registry payments was created successfully.');
    expect(getRequestBodies(fetchMock, 'POST', REGISTRIES_API_PATH)).toEqual([
      { name: 'payments', description: 'Payment events', tags: {} },
    ]);
  });
});

describe('Edit registry', () => {
  it('should send the changes and keep the dialog open when they are refused', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockSchemaApi({
      [`PUT ${ORDERS_API_PATH}`]: {
        status: 400,
        body: errorBody('BadRequestException', 'Too many tags.'),
      },
    });
    renderApp(eventbridgePaths.schemas('orders'));
    await user.click(await screen.findByRole('button', { name: 'Edit registry' }));
    const dialog = within(screen.getByRole('dialog'));
    const description = dialog.getByRole('textbox', { name: /Description/ });
    await user.clear(description);
    await user.type(description, 'Orders');

    // Act
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    await expectErrorInDialog('Edit registry orders', {
      header: 'Failed to save registry',
      message: 'Too many tags.',
    });
    expect(description).toHaveValue('Orders');
    expect(getRequestBodies(fetchMock, 'PUT', ORDERS_API_PATH)).toEqual([
      {
        description: 'Orders',
        tags: { team: 'orders' },
        loaded: { description: 'Order events', tags: { team: 'orders' } },
      },
    ]);
  });
});

describe('Create schema', () => {
  it('should create a schema from the schema discovered in an example event', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockSchemaApi({
      [`POST ${EVENTBRIDGE_API_PATH}/schema-discovery`]: { body: { content: OPENAPI_CONTENT } },
      [`POST ${ORDERS_API_PATH}/schemas`]: { status: 201, body: { version: '1' } },
    });
    renderApp(eventbridgePaths.createSchema('orders'));
    await user.type(await screen.findByPlaceholderText('Enter schema name'), 'orders@OrderPlaced');
    await user.click(screen.getByRole('radio', { name: /Discover from an event/ }));
    await user.click(screen.getByRole('button', { name: 'Discover schema' }));
    await waitFor(() =>
      expect(screen.getByRole('textbox', { name: 'Schema' })).toHaveValue(
        JSON.stringify(JSON.parse(OPENAPI_CONTENT), null, 2),
      ),
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Create schema' }));

    // Assert
    await screen.findByText('Schema orders@OrderPlaced was created successfully.');
    const [discovery] = getRequestBodies(
      fetchMock,
      'POST',
      `${EVENTBRIDGE_API_PATH}/schema-discovery`,
    );
    expect(discovery).toMatchObject({ type: 'OpenApi3' });
    expect(getRequestBodies(fetchMock, 'POST', `${ORDERS_API_PATH}/schemas`)).toEqual([
      {
        name: 'orders@OrderPlaced',
        type: 'OpenApi3',
        content: JSON.stringify(JSON.parse(OPENAPI_CONTENT), null, 2),
      },
    ]);
  });

  it('should refuse a definition that is not a JSON object', async () => {
    const user = userEvent.setup();
    const fetchMock = mockSchemaApi();
    renderApp(eventbridgePaths.createSchema('orders'));
    await user.type(await screen.findByPlaceholderText('Enter schema name'), 'orders@Broken');
    fireEvent.change(screen.getByRole('textbox', { name: 'Schema' }), { target: { value: '[]' } });

    await user.click(screen.getByRole('button', { name: 'Create schema' }));

    expect(await screen.findByText('The schema must be a JSON object.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${ORDERS_API_PATH}/schemas`)).toEqual([]);
  });
});

describe('Edit schema', () => {
  it('should change only the description when the definition is unchanged', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockSchemaApi({
      [`PUT ${ORDER_SCHEMA_API_PATH}`]: { body: { version: '2' } },
    });
    renderApp(eventbridgePaths.editSchema('orders', 'orders@OrderPlaced'));
    const description = await screen.findByRole('textbox', { name: /Description/ });
    await user.clear(description);
    await user.type(description, 'Orders that were placed');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByText('Schema orders@OrderPlaced was saved as version 2.');
    expect(getRequestBodies(fetchMock, 'PUT', ORDER_SCHEMA_API_PATH)).toEqual([
      {
        description: 'Orders that were placed',
        loaded: { version: '2', description: 'Placed orders' },
      },
    ]);
  });

  it('should keep the typed definition when a version was added elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    const elsewhere = createSchemaDetail({ version: '3', description: 'Changed elsewhere' });
    const fetchMock = mockSchemaApi(
      changedElsewhere({
        read: `GET ${ORDER_SCHEMA_API_PATH}`,
        save: `PUT ${ORDER_SCHEMA_API_PATH}`,
        before: { schema: createSchemaDetail() },
        after: { schema: elsewhere },
        saved: { status: 200, body: { version: '4' } },
      }),
    );
    renderApp(eventbridgePaths.editSchema('orders', 'orders@OrderPlaced'));
    const definition = await screen.findByRole('textbox', { name: 'Schema' });
    fireEvent.change(definition, { target: { value: '{"openapi":"3.0.1"}' } });

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText(/changed since you opened/)).toBeInTheDocument();
    expect(definition).toHaveValue('{"openapi":"3.0.1"}');
    expect(screen.getByRole('textbox', { name: /Description/ })).toHaveValue('Changed elsewhere');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByText('Schema orders@OrderPlaced was saved as version 4.');
    expect(getRequestBodies(fetchMock, 'PUT', ORDER_SCHEMA_API_PATH)).toEqual([
      {
        description: 'Placed orders',
        type: 'OpenApi3',
        content: '{"openapi":"3.0.1"}',
        loaded: { version: '2', description: 'Placed orders' },
      },
      {
        description: 'Changed elsewhere',
        type: 'OpenApi3',
        content: '{"openapi":"3.0.1"}',
        loaded: { version: '3', description: 'Changed elsewhere' },
      },
    ]);
  });
});

describe('Schema details', () => {
  it('should generate the code bindings of a version and then offer the download', async () => {
    // Arrange
    const user = userEvent.setup();
    const codeBindingPath = `${ORDER_SCHEMA_API_PATH}/code-bindings/Python36?version=2`;
    mockSchemaApi({
      [`POST ${ORDER_SCHEMA_API_PATH}/code-bindings`]: {
        status: 201,
        body: { codeBinding: { status: 'CREATE_IN_PROGRESS', version: '2' } },
      },
      [`GET ${codeBindingPath}`]: {
        body: { codeBinding: { status: 'CREATE_COMPLETE', version: '2' } },
      },
    });
    renderApp(eventbridgePaths.schema('orders', 'orders@OrderPlaced'));
    await user.click(await screen.findByRole('button', { name: 'Download code bindings' }));
    const dialog = within(screen.getByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: /Code binding language/ }));
    await user.click(await dialog.findByText('Python 3.6+'));

    // Act
    await user.click(await dialog.findByRole('button', { name: 'Generate' }));

    // Assert
    const download = await dialog.findByRole('link', { name: 'Download' }, { timeout: 3000 });
    expect(download).toHaveAttribute(
      'href',
      `${ORDER_SCHEMA_API_PATH}/code-bindings/Python36/source?version=2`,
    );
  });

  it('should show in the dialog why the code bindings were not generated', async () => {
    // Arrange
    const user = userEvent.setup();
    mockSchemaApi({
      [`POST ${ORDER_SCHEMA_API_PATH}/code-bindings`]: {
        status: 400,
        body: errorBody('BadRequestException', 'The schema has no types.'),
      },
    });
    renderApp(eventbridgePaths.schema('orders', 'orders@OrderPlaced'));
    await user.click(await screen.findByRole('button', { name: 'Download code bindings' }));
    const dialog = within(screen.getByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: /Code binding language/ }));
    await user.click(await dialog.findByText('Python 3.6+'));

    // Act
    await user.click(await dialog.findByRole('button', { name: 'Generate' }));

    // Assert
    await expectErrorInDialog('Download code bindings', {
      header: 'Failed to generate code bindings',
      message: 'The schema has no types.',
    });
  });

  it('should keep the last version of a schema from being deleted on its own', async () => {
    mockSchemaApi({
      [`GET ${ORDER_SCHEMA_API_PATH}`]: {
        body: {
          schema: createSchemaDetail({
            version: '1',
            versions: [{ version: '1', type: 'OpenApi3' }],
          }),
        },
      },
    });

    renderApp(eventbridgePaths.schema('orders', 'orders@OrderPlaced'));

    expect(await screen.findByRole('button', { name: 'Delete version' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Delete schema' })).toBeEnabled();
  });

  it('should say that a missing version does not exist', async () => {
    // Arrange
    mockSchemaApi({
      [`GET ${ORDER_SCHEMA_API_PATH}?version=7`]: {
        status: 404,
        body: errorBody('NotFoundException', 'Schema version not found.'),
      },
    });

    // Act
    renderApp(eventbridgePaths.schema('orders', 'orders@OrderPlaced', '7'));

    // Assert
    expect(
      await screen.findByText("Version 7 of the schema orders@OrderPlaced doesn't exist."),
    ).toBeInTheDocument();
  });

  it('should offer only code bindings and the export for an AWS event schema', async () => {
    // Arrange
    const user = userEvent.setup();
    mockSchemaApi({
      [`GET ${EC2_SCHEMA_API_PATH}`]: {
        body: {
          schema: createSchemaDetail({
            name: EC2_SCHEMA,
            registryName: 'aws.events',
            arn: null,
            version: '1',
            versions: [{ version: '1', type: 'OpenApi3' }],
          }),
        },
      },
      [`GET ${EC2_SCHEMA_API_PATH}/export?version=1`]: {
        body: { content: '{"$schema":"http://json-schema.org/draft-04/schema#"}' },
      },
    });
    renderApp(eventbridgePaths.schema('aws.events', EC2_SCHEMA));

    // Act
    await user.click(await screen.findByRole('button', { name: 'Export' }));

    // Assert
    expect(await screen.findByLabelText('Exported schema')).toHaveTextContent('draft-04');
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Tags' })).not.toBeInTheDocument();
  });
});
