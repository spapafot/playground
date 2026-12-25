import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  getRequestBodies,
  mockApi,
  renderApp,
  type MockApiResponse,
} from '../../../../test/test-utils';
import {
  createTableDetail,
  createTableSummary,
  TABLES_API_PATH,
  tableApiPath,
} from '../../dynamodb-test-data';
import type { TableDetail } from '../../dynamodb-types';

const TABLE_PATH = '/dynamodb/tables/orders';
const TABLE_API_PATH = tableApiPath('orders');

const ordersTable = createTableDetail({
  name: 'orders',
  itemCount: 2,
  sizeBytes: 806,
  tags: { team: 'checkout' },
  indexes: [
    {
      name: 'by-customer',
      kind: 'GSI',
      status: 'ACTIVE',
      partitionKey: { name: 'customerId', type: 'S' },
      sortKey: null,
      projectionType: 'INCLUDE',
      nonKeyAttributes: ['total'],
      readCapacity: null,
      writeCapacity: null,
      sizeBytes: 0,
      itemCount: 0,
      warmThroughput: null,
    },
  ],
});

function mockTableApi(
  table: TableDetail = ordersTable,
  extraRoutes: Record<string, MockApiResponse> = {},
) {
  return mockApi({
    [`GET ${TABLES_API_PATH}`]: { body: { tables: [createTableSummary(table)] } },
    [`GET ${TABLE_API_PATH}`]: { body: { table } },
    ...extraRoutes,
  });
}

/** The button with this name in the container whose heading starts with headingText. */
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

const TTL_HEADING = /^Time to Live \(TTL\)/;
const DELETION_PROTECTION_HEADING = /^Deletion protection/;

describe('TableDetailPage', () => {
  describe('Settings tab', () => {
    it('should show the general information of the table', async () => {
      // Arrange
      mockTableApi();

      // Act
      renderApp(TABLE_PATH);

      // Assert
      expect(await screen.findByRole('heading', { level: 1, name: 'orders' })).toBeInTheDocument();
      expect(await screen.findByText('pk (String)')).toBeInTheDocument();
      expect(screen.getByText('sk (Number)')).toBeInTheDocument();
      expect(screen.getByText('806 bytes')).toBeInTheDocument();
      expect(screen.getByText('403 bytes')).toBeInTheDocument();
      expect(screen.getByText(ordersTable.arn)).toBeInTheDocument();
      expect(
        screen.getByRole('link', { name: '1 global, 0 locals, 0 vectors' }),
      ).toBeInTheDocument();
      expect(screen.getAllByText('AWS-owned key').length).toBeGreaterThan(0);
    });

    it('should replace the item count with the live count', async () => {
      // Arrange
      const user = userEvent.setup();
      mockTableApi(ordersTable, {
        [`POST ${TABLE_API_PATH}/item-count`]: { body: { count: 12345 } },
      });
      renderApp(TABLE_PATH);

      // Act
      await user.click(await screen.findByRole('button', { name: 'Get live item count' }));

      // Assert
      expect(await screen.findByText('12,345')).toBeInTheDocument();
    });

    it('should turn on TTL with the attribute name from the modal', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockTableApi(ordersTable, {
        [`PUT ${TABLE_API_PATH}/ttl`]: { status: 204 },
      });
      renderApp(TABLE_PATH);
      await screen.findByText('pk (String)');

      // Act
      await user.click(getContainerButton(TTL_HEADING, 'Turn on'));
      const dialog = within(
        await screen.findByRole('dialog', { name: 'Turn on Time to Live (TTL)' }),
      );
      await user.type(dialog.getByPlaceholderText('Enter attribute name'), 'expiresAt');
      await user.click(dialog.getByRole('button', { name: 'Turn on TTL' }));

      // Assert
      expect(
        await screen.findByText('Time to Live (TTL) is turning on for orders.'),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PUT', `${TABLE_API_PATH}/ttl`)).toEqual([
        { enabled: true, attributeName: 'expiresAt' },
      ]);
    });

    it('should require a TTL attribute name', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockTableApi();
      renderApp(TABLE_PATH);
      await screen.findByText('pk (String)');
      await user.click(getContainerButton(TTL_HEADING, 'Turn on'));
      const dialog = within(
        await screen.findByRole('dialog', { name: 'Turn on Time to Live (TTL)' }),
      );

      // Act
      await user.click(dialog.getByRole('button', { name: 'Turn on TTL' }));

      // Assert
      expect(await dialog.findByText('Enter a TTL attribute name.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PUT', `${TABLE_API_PATH}/ttl`)).toHaveLength(0);
    });

    it('should show the TTL attribute and report the error when turning TTL off fails', async () => {
      // Arrange
      const user = userEvent.setup();
      const tableWithTtl = createTableDetail({
        ...ordersTable,
        ttl: { status: 'ENABLED', attributeName: 'expiresAt' },
      });
      const fetchMock = mockTableApi(tableWithTtl, {
        [`PUT ${TABLE_API_PATH}/ttl`]: {
          status: 400,
          body: errorBody(
            'ValidationException',
            'Time to live has been modified multiple times within a fixed interval',
          ),
        },
      });
      renderApp(TABLE_PATH);
      await screen.findByText('pk (String)');
      expect(screen.getByText('expiresAt')).toBeInTheDocument();

      // Act
      await user.click(getContainerButton(TTL_HEADING, 'Turn off'));
      const dialog = within(await screen.findByRole('dialog', { name: 'Turn off TTL?' }));
      await user.click(dialog.getByRole('button', { name: 'Turn off' }));

      // Assert
      expect(
        await screen.findByText(
          'Time to live has been modified multiple times within a fixed interval',
        ),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PUT', `${TABLE_API_PATH}/ttl`)).toEqual([
        { enabled: false, attributeName: 'expiresAt' },
      ]);
    });

    it('should list the expiry times of the TTL preview in UTC, like the simulated time', async () => {
      // Arrange
      const user = userEvent.setup();
      const tableWithTtl = createTableDetail({
        ...ordersTable,
        ttl: { status: 'ENABLED', attributeName: 'expiresAt' },
      });
      const expiresAtSeconds = Date.UTC(2026, 11, 18, 23, 30) / 1000;
      mockTableApi(tableWithTtl, {
        [`POST ${TABLE_API_PATH}/scan`]: {
          body: {
            items: [
              { pk: { S: 'user#1' }, sk: { N: '1' }, expiresAt: { N: String(expiresAtSeconds) } },
            ],
            nextToken: null,
          },
        },
      });
      renderApp(TABLE_PATH);
      await screen.findByText('pk (String)');
      await user.click(getContainerButton(TTL_HEADING, 'Run preview'));
      const dialog = within(
        await screen.findByRole('dialog', { name: 'Preview Time to Live (TTL)' }),
      );

      // Act
      await user.click(dialog.getByRole('button', { name: 'Run preview' }));

      // Assert
      expect(await dialog.findByText('December 18, 2026, 23:30:00 (UTC)')).toBeInTheDocument();
      expect(dialog.getByText('In UTC.')).toBeInTheDocument();
    });

    it('should turn on deletion protection after the confirmation', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockTableApi(ordersTable, {
        [`PATCH ${TABLE_API_PATH}`]: { status: 204 },
      });
      renderApp(TABLE_PATH);
      await screen.findByText('pk (String)');

      // Act
      await user.click(getContainerButton(DELETION_PROTECTION_HEADING, 'Turn on'));
      const dialog = within(
        await screen.findByRole('dialog', { name: 'Turn on deletion protection?' }),
      );
      await user.click(dialog.getByRole('button', { name: 'Turn on' }));

      // Assert
      expect(
        await screen.findByText('Deletion protection is turned on for orders.'),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PATCH', TABLE_API_PATH)).toEqual([
        { deletionProtection: true },
      ]);
    });

    it('should save the managed tags with the ones that the dialog was opened with', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockTableApi(ordersTable, {
        [`PUT ${TABLE_API_PATH}/tags`]: { status: 204 },
      });
      renderApp(TABLE_PATH);
      expect(await screen.findByText('checkout')).toBeInTheDocument();

      // Act
      await user.click(screen.getByRole('button', { name: 'Manage tags' }));
      const dialog = within(await screen.findByRole('dialog', { name: 'Manage tags' }));
      await user.click(dialog.getByRole('button', { name: 'Add new tag' }));
      const keyInputs = dialog.getAllByPlaceholderText('Enter key');
      await user.type(keyInputs[1] as HTMLElement, 'env');
      await user.type(dialog.getAllByPlaceholderText('Enter value')[1] as HTMLElement, 'dev');
      await user.click(dialog.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(await screen.findByText('Tags updated for the orders table.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PUT', `${TABLE_API_PATH}/tags`)).toEqual([
        { tags: { team: 'checkout', env: 'dev' }, loaded: { team: 'checkout' } },
      ]);
    });
  });

  describe('Indexes tab', () => {
    it('should list the global and local secondary indexes', async () => {
      // Arrange
      const user = userEvent.setup();
      mockTableApi();
      renderApp(TABLE_PATH);

      // Act
      await user.click(await screen.findByRole('tab', { name: 'Indexes' }));

      // Assert
      expect(await screen.findByText('by-customer')).toBeInTheDocument();
      expect(screen.getByText('customerId (String)')).toBeInTheDocument();
      expect(screen.getByText('Include: total')).toBeInTheDocument();
      expect(screen.getByText('No local secondary indexes')).toBeInTheDocument();
    });
  });

  describe('when the table does not exist', () => {
    it('should show the not found state with a link to the tables', async () => {
      // Arrange
      mockApi({
        [`GET ${TABLES_API_PATH}`]: { body: { tables: [] } },
        [`GET ${TABLE_API_PATH}`]: {
          status: 404,
          body: errorBody('ResourceNotFoundException', 'Requested resource not found'),
        },
      });

      // Act
      renderApp(TABLE_PATH);

      // Assert
      expect(await screen.findByText('Table not found')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Go to Tables' })).toBeInTheDocument();
    });
  });

  describe('Actions', () => {
    it('should delete the table and return to the list', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockTableApi(ordersTable, {
        [`DELETE ${TABLE_API_PATH}`]: { status: 204 },
      });
      renderApp(TABLE_PATH);
      await screen.findByText('pk (String)');

      // Act
      await user.click(screen.getByRole('button', { name: 'Actions' }));
      await user.click(await screen.findByRole('menuitem', { name: 'Delete table' }));
      const dialog = within(await screen.findByRole('dialog', { name: 'Delete table' }));
      await user.type(dialog.getByPlaceholderText('confirm'), 'confirm');
      await user.click(dialog.getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText('Deleting the orders table.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'DELETE', TABLE_API_PATH)).toHaveLength(1);
      expect(await screen.findByRole('heading', { level: 1, name: /Tables/ })).toBeInTheDocument();
    });
  });
});
