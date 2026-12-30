import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../../test/changed-elsewhere';
import {
  errorBody,
  expectErrorInDialog,
  getRequestBodies,
  mockApi,
  renderApp,
} from '../../../../test/test-utils';
import { createAlarm, createSeries } from '../../../cloudwatch/cloudwatch-test-data';
import { createEventSourceMapping } from '../../../lambda/lambda-test-data';
import {
  createBackup,
  createGlobalIndex,
  createTableDetail,
  createTableSummary,
  TABLES_API_PATH,
  tableApiPath,
} from '../../dynamodb-test-data';
import type { TableDetail } from '../../dynamodb-types';

const TABLE_API_PATH = tableApiPath('orders');
const TABLE_ARN = 'arn:aws:dynamodb:us-east-1:000000000000:table/orders';
const STREAM_ARN = `${TABLE_ARN}/stream/2026-12-19T08:00:00.000`;

function mockTable(table: TableDetail, extraRoutes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [`GET ${TABLES_API_PATH}`]: { body: { tables: [createTableSummary(table)] } },
    [`GET ${TABLE_API_PATH}`]: { body: { table } },
    'GET /api/cloudwatch/alarms': { body: { alarms: [] } },
    ...extraRoutes,
  });
}

/** The button with this name in the container whose heading matches headingText. */
function getContainerButton(headingText: RegExp, buttonName: string): HTMLElement {
  let element: HTMLElement | null = screen.getByRole('heading', { level: 2, name: headingText });
  while (element) {
    const [button] = within(element).queryAllByRole('button', { name: buttonName });
    if (button) {
      return button;
    }
    element = element.parentElement;
  }
  throw new Error(`No ${buttonName} button near ${String(headingText)}`);
}

describe('Table page tabs', () => {
  describe('Settings tab', () => {
    it('should offer to turn on PITR while it is off', async () => {
      // Arrange
      mockTable(createTableDetail());

      // Act
      renderApp('/dynamodb/tables/orders');

      // Assert
      expect(
        await screen.findByText('Protect your DynamoDB table from accidental writes and deletes'),
      ).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Edit PITR' })).toHaveAttribute(
        'href',
        '/dynamodb/tables/orders/edit-pitr',
      );
    });

    it('should count the alarms of the table that are in alarm', async () => {
      // Arrange
      const tableDimension = [{ name: 'TableName', value: 'orders' }];
      mockTable(createTableDetail(), {
        'GET /api/cloudwatch/alarms': {
          body: {
            alarms: [
              createAlarm('reads', {
                namespace: 'AWS/DynamoDB',
                dimensions: tableDimension,
                state: 'ALARM',
              }),
              createAlarm('other-table', {
                namespace: 'AWS/DynamoDB',
                dimensions: [{ name: 'TableName', value: 'users' }],
                state: 'ALARM',
              }),
            ],
          },
        },
      });

      // Act
      renderApp('/dynamodb/tables/orders');

      // Assert
      expect(await screen.findByText('1 in alarm')).toBeInTheDocument();
    });

    it('should show the warm throughput of the table', async () => {
      // Arrange
      mockTable(createTableDetail());

      // Act
      renderApp('/dynamodb/tables/orders');

      // Assert
      const warmThroughput = await screen.findByRole('table', { name: /Warm throughput/ });
      expect(within(warmThroughput).getByText('12,000')).toBeInTheDocument();
      expect(within(warmThroughput).getByText('4,000')).toBeInTheDocument();
    });

    it('should show the key ARN of a customer managed key', async () => {
      // Arrange
      const keyArn = 'arn:aws:kms:us-east-1:000000000000:key/1234abcd-12ab-34cd-56ef-1234567890ab';
      mockTable(createTableDetail({ encryption: { type: 'CUSTOMER_MANAGED', kmsKeyArn: keyArn } }));

      // Act
      renderApp('/dynamodb/tables/orders');

      // Assert
      expect(await screen.findByText('Key ARN')).toBeInTheDocument();
      expect(screen.getByText(keyArn)).toBeInTheDocument();
    });

    it('should list the warm throughput of each global index after the table', async () => {
      // Arrange
      mockTable(
        createTableDetail({
          indexes: [
            createGlobalIndex({
              warmThroughput: {
                readUnitsPerSecond: 15000,
                writeUnitsPerSecond: 6000,
                status: 'UPDATING',
              },
            }),
          ],
        }),
      );

      // Act
      renderApp('/dynamodb/tables/orders');

      // Assert
      const warmThroughput = await screen.findByRole('table', { name: /Warm throughput/ });
      const [, tableRow, indexRow] = within(warmThroughput).getAllByRole('row');
      expect(within(tableRow!).getByText('Table')).toBeInTheDocument();
      expect(within(indexRow!).getByText('by-customer')).toBeInTheDocument();
      expect(within(indexRow!).getByText('Global secondary index')).toBeInTheDocument();
      expect(within(indexRow!).getByText('15,000')).toBeInTheDocument();
      expect(within(indexRow!).getByText('Updating')).toBeInTheDocument();
    });
  });

  describe('Indexes tab', () => {
    const tableWithIndex = createTableDetail({
      indexes: [
        {
          name: 'by-customer',
          kind: 'GSI',
          status: 'ACTIVE',
          partitionKey: { name: 'customerId', type: 'S' },
          sortKey: null,
          projectionType: 'ALL',
          nonKeyAttributes: [],
          readCapacity: null,
          writeCapacity: null,
          sizeBytes: 0,
          itemCount: 0,
          warmThroughput: null,
        },
      ],
    });

    it('should delete the selected global index after confirmation', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockTable(tableWithIndex, {
        [`DELETE ${TABLE_API_PATH}/indexes/by-customer`]: { status: 204 },
      });
      renderApp('/dynamodb/tables/orders?tab=indexes');
      await user.click(await screen.findByRole('radio', { name: 'by-customer' }));
      await user.click(screen.getAllByRole('button', { name: 'Delete' })[0]!);
      const dialog = await screen.findByRole('dialog', { name: 'Delete index' });

      // Act
      await user.type(within(dialog).getByRole('textbox'), 'delete');
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText('Index by-customer was deleted.')).toBeInTheDocument();
      expect(
        fetchMock.mock.calls.some(
          ([input, init]) =>
            String(input) === `${TABLE_API_PATH}/indexes/by-customer` &&
            (init as RequestInit | undefined)?.method === 'DELETE',
        ),
      ).toBe(true);
    });

    it('should create a global index from the create index page', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockTable(createTableDetail(), {
        [`POST ${TABLE_API_PATH}/indexes`]: { status: 204 },
      });
      renderApp('/dynamodb/tables/orders/create-index');
      await user.type(
        await screen.findByRole('textbox', { name: 'Index partition key name' }),
        'status',
      );
      await user.type(screen.getByRole('textbox', { name: 'Index name' }), 'by-status');

      // Act
      await user.click(screen.getByRole('button', { name: 'Create index' }));

      // Assert
      expect(await screen.findByText(/Creating the by-status index/)).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', `${TABLE_API_PATH}/indexes`)).toEqual([
        {
          name: 'by-status',
          partitionKey: { name: 'status', type: 'S' },
          projectionType: 'ALL',
          nonKeyAttributes: [],
        },
      ]);
    });

    it('should keep vector indexes for on-demand tables', async () => {
      // Arrange
      mockTable(
        createTableDetail({ billingMode: 'PROVISIONED', readCapacity: 5, writeCapacity: 5 }),
      );

      // Act
      renderApp('/dynamodb/tables/orders?tab=indexes');

      // Assert
      expect(await screen.findByRole('link', { name: 'Create vector index' })).toHaveAttribute(
        'aria-disabled',
        'true',
      );
    });

    it('should say why a provisioned table opened by URL cannot take a vector index', async () => {
      // Arrange
      mockTable(
        createTableDetail({ billingMode: 'PROVISIONED', readCapacity: 5, writeCapacity: 5 }),
      );

      // Act
      renderApp('/dynamodb/tables/orders/create-vector-index');

      // Assert
      expect(await screen.findByText('Vector indexes need an on-demand table')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Create vector index' })).not.toBeInTheDocument();
    });
  });

  describe('Monitor tab', () => {
    it('should graph the table metrics and list its alarms', async () => {
      // Arrange
      const fetchMock = mockTable(createTableDetail(), {
        'POST /api/cloudwatch/metric-data': {
          body: { results: [{ ...createSeries('Consumed', [1, 2, 3]), id: 'readConsumed' }] },
        },
        'GET /api/cloudwatch/alarms': {
          body: {
            alarms: [
              createAlarm('orders-reads', {
                namespace: 'AWS/DynamoDB',
                metricName: 'ConsumedReadCapacityUnits',
                dimensions: [{ name: 'TableName', value: 'orders' }],
              }),
            ],
          },
        },
      });

      // Act
      renderApp('/dynamodb/tables/orders?tab=monitor');

      // Assert
      expect(await screen.findByRole('link', { name: 'orders-reads' })).toBeInTheDocument();
      expect(screen.getByRole('region', { name: 'Read usage (units)' })).toBeInTheDocument();
      const [request] = getRequestBodies(fetchMock, 'POST', '/api/cloudwatch/metric-data') as [
        { queries: { metricName: string; dimensions: { name: string; value: string }[] }[] },
      ];
      expect(request.queries.map((query) => query.metricName)).toContain(
        'ConsumedReadCapacityUnits',
      );
      expect(request.queries[0]?.dimensions).toEqual([{ name: 'TableName', value: 'orders' }]);
    });
  });

  describe('Backups tab', () => {
    it('should show PITR and the table backups', async () => {
      // Arrange
      mockTable(
        createTableDetail({
          pointInTimeRecovery: {
            enabled: true,
            recoveryPeriodInDays: 7,
            earliestRestorableTime: '2026-12-12T08:00:00.000Z',
            latestRestorableTime: '2026-12-19T08:00:00.000Z',
          },
        }),
        {
          'GET /api/dynamodb/backups?tableName=orders': {
            body: { backups: [createBackup('nightly')] },
          },
        },
      );

      // Act
      renderApp('/dynamodb/tables/orders?tab=backups');

      // Assert
      expect(await screen.findByText('nightly')).toBeInTheDocument();
      expect(screen.getByText('7 days')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Restore to point in time' })).toHaveAttribute(
        'href',
        '/dynamodb/tables/orders/restore',
      );
    });
  });

  describe('Exports and streams tab', () => {
    const streamRoutes = {
      'GET /api/dynamodb/exports': { body: { exports: [] } },
      [`GET ${TABLE_API_PATH}/kinesis-destinations`]: { body: { destinations: [] } },
      'GET /api/lambda/event-source-mappings': { body: { eventSourceMappings: [] } },
    };

    it('should turn on the stream with the chosen view type', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockTable(createTableDetail(), {
        ...streamRoutes,
        [`PATCH ${TABLE_API_PATH}`]: { status: 204 },
      });
      renderApp('/dynamodb/tables/orders?tab=exports');
      await screen.findByRole('heading', { name: /DynamoDB stream details/ });
      await user.click(getContainerButton(/^DynamoDB stream details/, 'Turn on'));
      const dialog = await screen.findByRole('dialog', { name: 'Turn on DynamoDB stream' });

      // Act
      await user.click(within(dialog).getByRole('radio', { name: /New image/ }));
      await user.click(within(dialog).getByRole('button', { name: 'Turn on stream' }));

      // Assert
      expect(await screen.findByText('The DynamoDB stream of orders is on.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PATCH', TABLE_API_PATH)).toEqual([
        { stream: { enabled: true, viewType: 'NEW_IMAGE' } },
      ]);
    });

    it('should check the Kinesis stream ARN before turning on streaming', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockTable(createTableDetail(), streamRoutes);
      renderApp('/dynamodb/tables/orders?tab=exports');
      await screen.findByRole('heading', { name: /^Amazon Kinesis data stream details/ });
      await user.click(getContainerButton(/^Amazon Kinesis data stream details/, 'Turn on'));
      const dialog = await screen.findByRole('dialog', { name: 'Turn on streaming to Kinesis' });

      // Act
      await user.type(
        within(dialog).getByRole('combobox', { name: 'Destination Kinesis data stream' }),
        'my-stream',
      );
      await user.click(within(dialog).getByRole('button', { name: 'Turn on stream' }));

      // Assert
      expect(
        await within(dialog).findByText(/Enter a Kinesis data stream ARN/),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', `${TABLE_API_PATH}/kinesis-destinations`)).toEqual(
        [],
      );
    });

    it('should turn on streaming to a data stream from the list', async () => {
      // Arrange
      const user = userEvent.setup();
      const streamArn = 'arn:aws:kinesis:us-east-1:000000000000:stream/orders-changes';
      const fetchMock = mockTable(createTableDetail(), {
        ...streamRoutes,
        'GET /api/kinesis/streams': {
          body: { streams: [{ name: 'orders-changes', arn: streamArn, status: 'ACTIVE' }] },
        },
        [`POST ${TABLE_API_PATH}/kinesis-destinations`]: { status: 204 },
      });
      renderApp('/dynamodb/tables/orders?tab=exports');
      await screen.findByRole('heading', { name: /^Amazon Kinesis data stream details/ });
      await user.click(getContainerButton(/^Amazon Kinesis data stream details/, 'Turn on'));

      // Act
      await user.click(screen.getByRole('combobox', { name: 'Destination Kinesis data stream' }));
      await user.click(await screen.findByRole('option', { name: /^orders-changes/ }));
      await user.click(screen.getByRole('button', { name: 'Turn on stream' }));

      // Assert
      expect(await screen.findByText('Turning on streaming to Kinesis for orders.')).toBeVisible();
      expect(getRequestBodies(fetchMock, 'POST', `${TABLE_API_PATH}/kinesis-destinations`)).toEqual(
        [{ streamArn, precision: 'MILLISECOND' }],
      );
    });

    it('should take a typed data stream while the list cannot be loaded', async () => {
      // Arrange
      const user = userEvent.setup();
      const streamArn = 'arn:aws:kinesis:us-east-1:000000000000:stream/elsewhere';
      const fetchMock = mockTable(createTableDetail(), {
        ...streamRoutes,
        'GET /api/kinesis/streams': {
          status: 503,
          body: errorBody('EMULATOR_UNREACHABLE', 'Gone.'),
        },
        [`POST ${TABLE_API_PATH}/kinesis-destinations`]: { status: 204 },
      });
      renderApp('/dynamodb/tables/orders?tab=exports');
      await screen.findByRole('heading', { name: /^Amazon Kinesis data stream details/ });
      await user.click(getContainerButton(/^Amazon Kinesis data stream details/, 'Turn on'));
      await screen.findByText(/The data streams couldn't be loaded: Gone\./);

      // Act
      await user.type(
        screen.getByRole('combobox', { name: 'Destination Kinesis data stream' }),
        streamArn,
      );
      await user.click(screen.getByRole('button', { name: 'Turn on stream' }));

      // Assert
      expect(await screen.findByText('Turning on streaming to Kinesis for orders.')).toBeVisible();
      expect(
        getRequestBodies(fetchMock, 'POST', `${TABLE_API_PATH}/kinesis-destinations`),
      ).toMatchObject([{ streamArn }]);
    });

    it('should edit a destination without its stream in the list and link the stream', async () => {
      // Arrange
      const user = userEvent.setup();
      const streamArn = 'arn:aws:kinesis:us-east-1:000000000000:stream/deleted';
      const fetchMock = mockTable(createTableDetail(), {
        ...streamRoutes,
        'GET /api/kinesis/streams': { body: { streams: [] } },
        [`GET ${TABLE_API_PATH}/kinesis-destinations`]: {
          body: {
            destinations: [
              { streamArn, status: 'ACTIVE', statusDescription: null, precision: 'MILLISECOND' },
            ],
          },
        },
        [`PATCH ${TABLE_API_PATH}/kinesis-destinations`]: { status: 204 },
      });
      renderApp('/dynamodb/tables/orders?tab=exports');
      expect(await screen.findByRole('link', { name: streamArn })).toHaveAttribute(
        'href',
        '/kinesis/data-streams/details/deleted',
      );
      await user.click(screen.getByRole('radio', { name: streamArn }));
      await user.click(getContainerButton(/^Amazon Kinesis data stream details/, 'Edit'));
      const field = screen.getByRole('combobox', { name: 'Destination Kinesis data stream' });
      expect(field).toHaveValue(streamArn);
      expect(field).toBeDisabled();

      // Act
      await user.click(screen.getByRole('radio', { name: 'Microsecond' }));
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      await screen.findByText('The Kinesis data stream destination was updated.');
      expect(
        getRequestBodies(fetchMock, 'PATCH', `${TABLE_API_PATH}/kinesis-destinations`),
      ).toEqual([{ streamArn, precision: 'MICROSECOND' }]);
    });

    it('should show why a Kinesis destination failed', async () => {
      // Arrange
      const streamArn = 'arn:aws:kinesis:us-east-1:000000000000:stream/missing';
      mockTable(createTableDetail(), {
        ...streamRoutes,
        [`GET ${TABLE_API_PATH}/kinesis-destinations`]: {
          body: {
            destinations: [
              {
                streamArn,
                status: 'ENABLE_FAILED',
                statusDescription: `There is no Kinesis data stream with ARN ${streamArn}`,
                precision: null,
              },
            ],
          },
        },
      });

      // Act
      renderApp('/dynamodb/tables/orders?tab=exports');

      // Assert
      expect(await screen.findByText('Enable failed')).toBeInTheDocument();
      expect(
        screen.getByText(`There is no Kinesis data stream with ARN ${streamArn}`),
      ).toBeInTheDocument();
    });

    it('should confirm turning off a Kinesis destination that polling already dropped', async () => {
      // Arrange
      const user = userEvent.setup();
      const streamArn = 'arn:aws:kinesis:us-east-1:000000000000:stream/orders-changes';
      const active = {
        streamArn,
        status: 'ACTIVE',
        statusDescription: null,
        precision: 'MILLISECOND',
      };
      const enabling = { ...active, streamArn: `${streamArn}-copy`, status: 'ENABLING' };
      const disableUrl = `${TABLE_API_PATH}/kinesis-destinations/disable`;
      let destinations = [active, enabling];
      const fetchMock = mockTable(createTableDetail(), {
        ...streamRoutes,
        [`GET ${TABLE_API_PATH}/kinesis-destinations`]: () => ({
          body: { destinations },
        }),
        [`POST ${disableUrl}`]: async () => {
          destinations = [enabling];
          // The table polls while a destination changes, so the row can go before the answer
          await waitFor(() => expect(screen.queryByRole('radio', { name: streamArn })).toBeNull());
          return { status: 204 };
        },
      });
      renderApp('/dynamodb/tables/orders?tab=exports');
      await user.click(await screen.findByRole('radio', { name: streamArn }));

      // Act
      await user.click(getContainerButton(/^Amazon Kinesis data stream details/, 'Turn off'));
      const dialog = await screen.findByRole('dialog', { name: 'Turn off streaming to Kinesis?' });
      await user.click(within(dialog).getByRole('button', { name: 'Turn off' }));

      // Assert
      expect(
        await screen.findByText('Turning off streaming to Kinesis for orders.'),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', disableUrl)).toEqual([{ streamArn }]);
    });

    it('should list only the triggers of the table stream', async () => {
      // Arrange
      mockTable(
        createTableDetail({
          stream: { enabled: true, viewType: 'NEW_AND_OLD_IMAGES', arn: STREAM_ARN },
        }),
        {
          ...streamRoutes,
          'GET /api/lambda/event-source-mappings': {
            body: {
              eventSourceMappings: [
                createEventSourceMapping('stream', {
                  uuid: 'uuid-stream',
                  eventSourceArn: STREAM_ARN,
                  functionArn: 'arn:aws:lambda:us-east-1:000000000000:function:on-order',
                }),
                createEventSourceMapping('queue'),
              ],
            },
          },
        },
      );

      // Act
      renderApp('/dynamodb/tables/orders?tab=exports');

      // Assert
      const triggers = await screen.findByRole('table', { name: 'Triggers' });
      expect(await within(triggers).findByRole('link', { name: 'on-order' })).toBeInTheDocument();
      expect(within(triggers).queryByRole('link', { name: 'my-function' })).toBeNull();
      expect(within(triggers).queryByText('Reads an earlier stream')).toBeNull();
    });

    it('should label a trigger that reads an earlier stream of the table', async () => {
      // Arrange
      mockTable(
        createTableDetail({
          stream: { enabled: true, viewType: 'NEW_AND_OLD_IMAGES', arn: STREAM_ARN },
        }),
        {
          ...streamRoutes,
          'GET /api/lambda/event-source-mappings': {
            body: {
              eventSourceMappings: [
                createEventSourceMapping('stream', {
                  uuid: 'uuid-old-stream',
                  eventSourceArn: `${TABLE_ARN}/stream/2026-12-01T00:00:00.000`,
                  functionArn: 'arn:aws:lambda:us-east-1:000000000000:function:on-old-order',
                }),
              ],
            },
          },
        },
      );

      // Act
      renderApp('/dynamodb/tables/orders?tab=exports');

      // Assert
      const triggers = await screen.findByRole('table', { name: 'Triggers' });
      const row = (await within(triggers).findByRole('link', { name: 'on-old-order' })).closest(
        'tr',
      );
      expect(within(row!).getByText('Enabled')).toBeInTheDocument();
      expect(within(row!).getByText('Reads an earlier stream')).toBeInTheDocument();
    });
  });

  describe('Permissions tab', () => {
    it('should offer to create a policy when the table has none', async () => {
      // Arrange
      mockTable(createTableDetail(), {
        [`GET ${TABLE_API_PATH}/policy`]: { body: { policy: null, revisionId: null } },
      });

      // Act
      renderApp('/dynamodb/tables/orders?tab=permissions');

      // Assert
      expect(await screen.findByText('No resource-based policy')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Create table policy' })).toHaveAttribute(
        'href',
        '/dynamodb/tables/orders/edit-policy',
      );
    });

    it('should save the edited policy', async () => {
      // Arrange
      const user = userEvent.setup();
      const policy = JSON.stringify({ Version: '2012-10-17', Statement: [] });
      const fetchMock = mockTable(createTableDetail(), {
        [`GET ${TABLE_API_PATH}/policy`]: { body: { policy: null, revisionId: null } },
        [`PUT ${TABLE_API_PATH}/policy`]: { status: 204 },
      });
      renderApp('/dynamodb/tables/orders/edit-policy');
      const editor = await screen.findByLabelText('Policy document');

      // Act
      fireEvent.change(editor, { target: { value: policy } });
      await user.click(screen.getByRole('button', { name: 'Create policy' }));

      // Assert
      expect(
        await screen.findByText('The resource-based policy of orders was saved.'),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PUT', `${TABLE_API_PATH}/policy`)).toEqual([
        { policy, loaded: { policy: null, revisionId: null } },
      ]);
    });

    it('should keep the typed policy and show the stored one when it changed elsewhere', async () => {
      // Arrange
      const user = userEvent.setup();
      const policyWith = (sid: string) =>
        JSON.stringify({ Version: '2012-10-17', Statement: [{ Sid: sid }] });
      const before = { policy: policyWith('Opened'), revisionId: '1' };
      const after = { policy: policyWith('Elsewhere'), revisionId: '2' };
      const fetchMock = mockTable(
        createTableDetail(),
        changedElsewhere({
          read: `GET ${TABLE_API_PATH}/policy`,
          save: `PUT ${TABLE_API_PATH}/policy`,
          before,
          after,
        }),
      );
      renderApp('/dynamodb/tables/orders/edit-policy');
      const editor = await screen.findByLabelText('Policy document');
      const policy = policyWith('Mine');
      fireEvent.change(editor, { target: { value: policy } });

      // Act
      await user.click(screen.getByRole('button', { name: 'Save changes' }));
      await screen.findByText('The resource-based policy changed since you opened this page');
      const storedPolicy = screen.getByText(/"Elsewhere"/);
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      await screen.findByText('The resource-based policy of orders was saved.');
      expect(storedPolicy).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PUT', `${TABLE_API_PATH}/policy`)).toEqual([
        { policy, loaded: before },
        { policy, loaded: after },
      ]);
    });

    it('should show inside the dialog why the policy could not be deleted', async () => {
      // Arrange
      const user = userEvent.setup();
      mockTable(createTableDetail(), {
        [`GET ${TABLE_API_PATH}/policy`]: {
          body: { policy: '{"Version":"2012-10-17","Statement":[]}', revisionId: '1' },
        },
        [`DELETE ${TABLE_API_PATH}/policy`]: {
          status: 409,
          body: errorBody('ResourceInUseException', 'The table is being updated.'),
        },
      });
      renderApp('/dynamodb/tables/orders?tab=permissions');
      await user.click(await screen.findByRole('button', { name: 'Delete' }));
      const dialog = await screen.findByRole('dialog', { name: 'Delete resource-based policy?' });

      // Act
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      // Assert
      await expectErrorInDialog('Delete resource-based policy?', {
        header: 'Failed to delete the resource-based policy',
        message: 'The table is being updated.',
      });
    });

    it('should refuse a policy that is not a JSON object', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockTable(createTableDetail(), {
        [`GET ${TABLE_API_PATH}/policy`]: { body: { policy: null, revisionId: null } },
      });
      renderApp('/dynamodb/tables/orders/edit-policy');
      const editor = await screen.findByLabelText('Policy document');

      // Act
      fireEvent.change(editor, { target: { value: '[1, 2]' } });
      await user.click(screen.getByRole('button', { name: 'Create policy' }));

      // Assert
      expect(await screen.findByText('The policy must be a JSON object.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PUT', `${TABLE_API_PATH}/policy`)).toEqual([]);
    });

    it('should show one JSON error, at the position the editor shows, for an indented policy', async () => {
      // Arrange
      const user = userEvent.setup();
      mockTable(createTableDetail(), {
        [`GET ${TABLE_API_PATH}/policy`]: { body: { policy: null, revisionId: null } },
      });
      renderApp('/dynamodb/tables/orders/edit-policy');
      const editor = await screen.findByLabelText('Policy document');
      fireEvent.change(editor, { target: { value: '  {"Version": }' } });
      const [liveError] = screen.getAllByText(/^Invalid JSON/);

      // Act
      await user.click(screen.getByRole('button', { name: 'Create policy' }));

      // Assert
      const errors = screen.getAllByText(/^Invalid JSON/);
      expect(errors).toHaveLength(1);
      expect(errors[0]?.textContent).toBe(liveError?.textContent);
    });
  });
});
