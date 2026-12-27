import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import {
  errorBody,
  getRequestBodies,
  mockApi,
  renderApp,
  type MockApiResponse,
} from '../../../test/test-utils';
import { dynamodbPaths } from '../dynamodb-paths';
import {
  createItem,
  createItemPage,
  createTableDetail,
  createTableSummary,
  TABLES_API_PATH,
  tableApiPath,
} from '../dynamodb-test-data';
import type { ItemPage, TableIndex, VectorIndex } from '../dynamodb-types';

const COLOR_INDEX: TableIndex = {
  name: 'by-color',
  kind: 'GSI',
  status: 'ACTIVE',
  partitionKey: { name: 'color', type: 'S' },
  sortKey: null,
  projectionType: 'ALL',
  nonKeyAttributes: [],
  readCapacity: null,
  writeCapacity: null,
  sizeBytes: 0,
  itemCount: 0,
  warmThroughput: null,
};

const ORDERS_SCAN_PATH = `${tableApiPath('orders')}/scan`;
const ORDERS_QUERY_PATH = `${tableApiPath('orders')}/query`;
const PAYMENTS_SCAN_PATH = `${tableApiPath('payments')}/scan`;

type User = ReturnType<typeof userEvent.setup>;

function mockExploreApi(scanResponse: MockApiResponse | (() => MockApiResponse)) {
  return mockApi({
    [TABLES_API_PATH]: {
      body: {
        tables: [createTableSummary({ name: 'payments' }), createTableSummary({ name: 'orders' })],
      },
    },
    [tableApiPath('orders')]: {
      body: { table: createTableDetail({ name: 'orders', indexes: [COLOR_INDEX], indexCount: 1 }) },
    },
    [tableApiPath('payments')]: { body: { table: createTableDetail({ name: 'payments' }) } },
    [`POST ${ORDERS_SCAN_PATH}`]: scanResponse,
    [`POST ${ORDERS_QUERY_PATH}`]: { body: createItemPage([createItem(3)]) },
    [`POST ${PAYMENTS_SCAN_PATH}`]: { body: createItemPage([]) },
    [`POST ${tableApiPath('orders')}/items/delete`]: { body: { deleted: 1 } },
  });
}

function twoItemPage(): MockApiResponse {
  return {
    body: createItemPage([createItem(1), createItem(2, { zeta: { SS: ['a', 'b'] } })]),
  };
}

async function chooseOption(user: User, selectName: RegExp, optionName: string): Promise<void> {
  await user.click(screen.getByRole('button', { name: selectName }));
  await user.click(await screen.findByRole('option', { name: optionName }));
}

function getRowOf(partitionKeyValue: string): HTMLElement {
  const row = screen.getByRole('link', { name: partitionKeyValue }).closest('tr');
  if (!row) {
    throw new Error(`No row for ${partitionKeyValue}`);
  }
  return row;
}

describe('ExploreItemsPage', () => {
  describe('without a table in the URL', () => {
    it('should open the first table by name', async () => {
      // Arrange
      mockExploreApi(twoItemPage());

      // Act
      renderApp(dynamodbPaths.exploreItems);

      // Assert
      expect(await screen.findByRole('heading', { level: 1, name: 'orders' })).toBeInTheDocument();
    });
  });

  describe('when the page opens with Autopreview on', () => {
    it('should scan the table and show the key columns first, then the others by name', async () => {
      // Arrange
      const fetchMock = mockExploreApi(twoItemPage());

      // Act
      renderApp(dynamodbPaths.exploreTable('orders'));

      // Assert
      await screen.findByRole('link', { name: 'user#1' });
      expect(getRequestBodies(fetchMock, 'POST', ORDERS_SCAN_PATH)[0]).toEqual({
        filters: [],
        limit: 50,
      });
      const table = screen.getByRole('table', { name: 'Items returned' });
      const headers = within(table)
        .getAllByRole('columnheader')
        .map((header) => (header.textContent ?? '').trim())
        .filter((text) => text !== '');
      expect(headers).toEqual(['pk (String)', 'sk (Number)', 'active', 'name', 'zeta']);
      expect(
        screen.getByRole('heading', { name: /Table: orders - Items returned/ }),
      ).toHaveTextContent('(2)');
    });

    it('should show booleans as words and sets as compact DynamoDB JSON', async () => {
      // Arrange
      mockExploreApi(twoItemPage());

      // Act
      renderApp(dynamodbPaths.exploreTable('orders'));

      // Assert
      await screen.findByRole('link', { name: 'user#2' });
      const row = within(getRowOf('user#2'));
      expect(row.getByText('true')).toBeInTheDocument();
      expect(row.getByText('User 2')).toBeInTheDocument();
      expect(row.getByText('{"SS":["a","b"]}')).toBeInTheDocument();
      expect(screen.getByText('Completed. Items returned: 2. Items scanned: 2.')).toBeVisible();
    });
  });

  describe('running a scan', () => {
    it('should send the filter rows with their conditions, types and values', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockExploreApi(twoItemPage());
      renderApp(dynamodbPaths.exploreTable('orders'));
      await screen.findByRole('link', { name: 'user#1' });
      await user.click(screen.getByRole('button', { name: /Filters/ }));

      // Act
      await user.type(screen.getByLabelText('1- Attribute name'), 'age');
      await chooseOption(user, /1- Condition/, 'Between');
      await chooseOption(user, /1- Type/, 'Number');
      await user.type(screen.getByLabelText('1- Value'), '18');
      await user.type(screen.getByLabelText('1- Second value'), '65');
      await user.click(screen.getByRole('button', { name: 'Add filter' }));
      await user.type(screen.getByLabelText('2- Attribute name'), 'email');
      await chooseOption(user, /2- Condition/, 'Exists');
      await user.click(screen.getByRole('button', { name: 'Run' }));

      // Assert
      await waitFor(() =>
        expect(getRequestBodies(fetchMock, 'POST', ORDERS_SCAN_PATH)).toHaveLength(2),
      );
      expect(getRequestBodies(fetchMock, 'POST', ORDERS_SCAN_PATH)[1]).toEqual({
        limit: 50,
        filters: [
          { attributeName: 'age', condition: 'BETWEEN', type: 'N', value: '18', value2: '65' },
          { attributeName: 'email', condition: 'EXISTS', type: 'S' },
        ],
      });
    });

    it('should not run while a Number filter has a value that is not a number', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockExploreApi(twoItemPage());
      renderApp(dynamodbPaths.exploreTable('orders'));
      await screen.findByRole('link', { name: 'user#1' });
      await user.click(screen.getByRole('button', { name: /Filters/ }));
      await user.type(screen.getByLabelText('1- Attribute name'), 'age');
      await chooseOption(user, /1- Type/, 'Number');
      await user.type(screen.getByLabelText('1- Value'), 'old');

      // Act
      await user.click(screen.getByRole('button', { name: 'Run' }));

      // Assert
      expect(await screen.findByText('Enter a number.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', ORDERS_SCAN_PATH)).toHaveLength(1);
    });

    it('should scan the chosen index and name it in the results title', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockExploreApi(twoItemPage());
      renderApp(dynamodbPaths.exploreTable('orders'));
      await screen.findByRole('link', { name: 'user#1' });

      // Act
      await chooseOption(user, /Select a table or index/, 'Index - by-color');
      await user.click(screen.getByRole('button', { name: 'Run' }));

      // Assert
      expect(
        await screen.findByRole('heading', { name: /Index: by-color - Items returned/ }),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', ORDERS_SCAN_PATH)[1]).toEqual({
        indexName: 'by-color',
        filters: [],
        limit: 50,
      });
    });
  });

  describe('running a query', () => {
    it('should send the partition key value, the sort key condition and the order', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockExploreApi(twoItemPage());
      renderApp(dynamodbPaths.exploreTable('orders'));
      await screen.findByRole('link', { name: 'user#1' });
      await user.click(screen.getByRole('radio', { name: /^Query/ }));

      // Act
      await user.type(screen.getByLabelText('pk (Partition key)'), 'user#3');
      await chooseOption(user, /^Sort key condition/, 'Between');
      await user.type(screen.getByLabelText('sk (Sort key) value'), '1');
      await user.type(screen.getByLabelText('sk (Sort key) second value'), '9');
      await user.click(screen.getByRole('checkbox', { name: 'Sort descending' }));
      await user.click(screen.getByRole('button', { name: 'Run' }));

      // Assert
      expect(await screen.findByRole('link', { name: 'user#3' })).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', ORDERS_QUERY_PATH)).toEqual([
        {
          filters: [],
          limit: 50,
          partitionKeyValue: 'user#3',
          sortKey: { condition: 'BETWEEN', value: '1', value2: '9' },
          scanIndexForward: false,
        },
      ]);
    });

    it('should require the partition key value', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockExploreApi(twoItemPage());
      renderApp(dynamodbPaths.exploreTable('orders'));
      await screen.findByRole('link', { name: 'user#1' });
      await user.click(screen.getByRole('radio', { name: /^Query/ }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Run' }));

      // Assert
      expect(await screen.findByText('Enter a value for pk.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', ORDERS_QUERY_PATH)).toHaveLength(0);
    });
  });

  describe('pagination', () => {
    /** The list of tables beside the items has a pager of its own, which comes first. */
    function getItemsNextPage(): HTMLElement {
      const [, itemsNextPage] = screen.getAllByRole('button', { name: 'Next page' });
      if (!itemsNextPage) throw new Error('The items have no pager');
      return itemsNextPage;
    }

    it('should fetch the next page with the token of the previous page', async () => {
      // Arrange
      const user = userEvent.setup();
      let scanCount = 0;
      const fetchMock = mockExploreApi(() => {
        scanCount += 1;
        const page: ItemPage =
          scanCount === 1
            ? createItemPage([createItem(1)], 'token-2')
            : createItemPage([createItem(2)]);
        return { body: page };
      });
      renderApp(dynamodbPaths.exploreTable('orders'));
      await screen.findByRole('link', { name: 'user#1' });

      // Act
      await user.click(getItemsNextPage());

      // Assert
      expect(await screen.findByRole('link', { name: 'user#2' })).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', ORDERS_SCAN_PATH)[1]).toEqual({
        filters: [],
        limit: 50,
        nextToken: 'token-2',
      });
      expect(getItemsNextPage()).toHaveAttribute('aria-disabled', 'true');
    });
  });

  describe('deleting items', () => {
    it('should delete the selected items by key and confirm with a flash message', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockExploreApi(twoItemPage());
      renderApp(dynamodbPaths.exploreTable('orders'));
      await screen.findByRole('link', { name: 'user#1' });
      await user.click(screen.getByRole('checkbox', { name: 'Select item pk = user#1, sk = 1' }));
      await user.click(screen.getByRole('button', { name: 'Actions' }));
      await user.click(await screen.findByRole('menuitem', { name: 'Delete items' }));
      const dialog = await screen.findByRole('dialog', { name: 'Delete items?' });
      expect(dialog).toHaveTextContent("Delete 1 item(s) from orders? You can't undo this action.");

      // Act
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText('1 item(s) deleted')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', `${tableApiPath('orders')}/items/delete`)).toEqual(
        [{ keys: [{ pk: { S: 'user#1' }, sk: { N: '1' } }] }],
      );
    });
  });

  describe('when Autopreview is off', () => {
    it('should not scan the next table until Run is chosen', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockExploreApi(twoItemPage());
      renderApp(dynamodbPaths.exploreTable('orders'));
      await screen.findByRole('link', { name: 'user#1' });
      await user.click(screen.getByRole('checkbox', { name: 'Autopreview' }));

      // Act
      await user.click(screen.getByRole('radio', { name: 'Table: payments' }));

      // Assert
      expect(await screen.findByRole('heading', { level: 1, name: 'payments' })).toBeVisible();
      expect(getRequestBodies(fetchMock, 'POST', PAYMENTS_SCAN_PATH)).toHaveLength(0);
      await user.click(screen.getByRole('button', { name: 'Run' }));
      await waitFor(() =>
        expect(getRequestBodies(fetchMock, 'POST', PAYMENTS_SCAN_PATH)).toHaveLength(1),
      );
    });
  });

  describe('when the table does not exist', () => {
    it('should show that the table was not found', async () => {
      // Arrange
      mockApi({
        [TABLES_API_PATH]: { body: { tables: [] } },
        [tableApiPath('missing')]: {
          status: 404,
          body: errorBody('ResourceNotFoundException', 'Requested resource not found'),
        },
      });

      // Act
      renderApp(dynamodbPaths.exploreTable('missing'));

      // Assert
      expect(await screen.findByText('Table not found')).toBeInTheDocument();
    });
  });

  describe('searching a vector index', () => {
    const EMBEDDING_INDEX: VectorIndex = {
      name: 'by-embedding',
      status: 'ACTIVE',
      vectorAttribute: 'embedding',
      dimensions: 2,
      distanceFunction: 'COSINE',
      projectionType: 'ALL',
      nonKeyAttributes: [],
      sizeBytes: 0,
      itemCount: 0,
    };

    it('should keep the Search tile off without an active vector index', async () => {
      // Arrange
      mockExploreApi(twoItemPage());

      // Act
      renderApp(dynamodbPaths.exploreTable('orders'));

      // Assert
      expect(await screen.findByRole('radio', { name: /^Search/ })).toBeDisabled();
    });

    it('should send the vector and show the items with their scores', async () => {
      // Arrange
      const user = userEvent.setup();
      const searchPath = `${tableApiPath('orders')}/vector-search`;
      const fetchMock = mockApi({
        [TABLES_API_PATH]: { body: { tables: [createTableSummary({ name: 'orders' })] } },
        [tableApiPath('orders')]: {
          body: { table: createTableDetail({ name: 'orders', vectorIndexes: [EMBEDDING_INDEX] }) },
        },
        [`POST ${ORDERS_SCAN_PATH}`]: twoItemPage(),
        [`POST ${searchPath}`]: { body: { results: [{ item: createItem(7), score: 0.25 }] } },
      });
      renderApp(dynamodbPaths.exploreTable('orders'));
      await user.click(await screen.findByRole('radio', { name: /^Search/ }));
      fireEvent.change(await screen.findByLabelText('Search vector'), {
        target: { value: '[0.5, 0.5]' },
      });

      // Act
      await user.click(screen.getByRole('button', { name: 'Run' }));

      // Assert
      expect(await screen.findByText('0.25')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', searchPath)).toEqual([
        { indexName: 'by-embedding', vector: [0.5, 0.5], topK: 10 },
      ]);
    });
  });

  describe('downloading items', () => {
    it('should save the returned items as a CSV file', async () => {
      // Arrange
      const user = userEvent.setup();
      const createObjectUrl = vi.fn<(blob: Blob) => string>(() => 'blob:items');
      // A copy of URL, so the real one keeps its own static methods for the other tests
      class TestUrl extends URL {
        static override createObjectURL = createObjectUrl;
        static override revokeObjectURL = vi.fn();
      }
      vi.stubGlobal('URL', TestUrl);
      const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
      mockExploreApi(twoItemPage());
      renderApp(dynamodbPaths.exploreTable('orders'));
      await screen.findByRole('link', { name: 'user#1' });

      // Act
      await user.click(screen.getByRole('button', { name: 'Actions' }));
      await user.click(await screen.findByRole('menuitem', { name: 'Download results to CSV' }));

      // Assert
      expect(clickSpy).toHaveBeenCalledTimes(1);
      const csv = await createObjectUrl.mock.calls[0]![0].text();
      expect(csv.split('\r\n')[0]).toBe('pk,sk,active,name,zeta');
      clickSpy.mockRestore();
    });
  });

  describe('side navigation', () => {
    it('should point Explore items at the open table', async () => {
      // Arrange
      mockExploreApi(twoItemPage());

      // Act
      renderApp(dynamodbPaths.exploreTable('payments'));

      // Assert
      const navigation = await screen.findByRole('navigation', { name: 'Service navigation' });
      expect(within(navigation).getByRole('link', { name: 'Explore items' })).toHaveAttribute(
        'href',
        '/dynamodb/explore/payments',
      );
    });
  });
});
