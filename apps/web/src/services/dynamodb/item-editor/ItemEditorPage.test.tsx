import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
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
import type { Item } from '../dynamodb-types';
import { ITEM_JSON_LABEL } from './ItemJsonView';

const ITEMS_API_PATH = `${tableApiPath('orders')}/items`;
const GET_ITEM_API_PATH = `${tableApiPath('orders')}/items/get`;
const EXISTING_KEY: Item = { pk: { S: 'user#1' }, sk: { N: '1' } };

type User = ReturnType<typeof userEvent.setup>;

function mockEditorApi(putResponse: MockApiResponse = { status: 204 }, existingItem?: Item) {
  return mockApi({
    [TABLES_API_PATH]: { body: { tables: [createTableSummary({ name: 'orders' })] } },
    [tableApiPath('orders')]: { body: { table: createTableDetail({ name: 'orders' }) } },
    [`POST ${tableApiPath('orders')}/scan`]: { body: createItemPage([]) },
    [`POST ${GET_ITEM_API_PATH}`]: existingItem
      ? { body: { item: existingItem } }
      : { status: 404, body: errorBody('ResourceNotFoundException', 'Item not found.') },
    [`PUT ${ITEMS_API_PATH}`]: putResponse,
  });
}

function getJsonEditor(): HTMLTextAreaElement {
  return screen.getByLabelText(ITEM_JSON_LABEL) as HTMLTextAreaElement;
}

async function addAttribute(user: User, typeLabel: string): Promise<void> {
  await user.click(screen.getByRole('button', { name: 'Add new attribute' }));
  await user.click(await screen.findByRole('menuitem', { name: typeLabel }));
}

function openJsonView(user: User): Promise<void> {
  return user.click(screen.getByRole('button', { name: 'JSON view' }));
}

describe('ItemEditorPage', () => {
  describe('Create item in the Form view', () => {
    it('should send the key and the added attributes with the create mode', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockEditorApi();
      renderApp(dynamodbPaths.createItem('orders'));
      await user.type(await screen.findByLabelText('pk value'), 'user#9');
      await user.type(screen.getByLabelText('sk value'), '42');
      await addAttribute(user, 'String');
      await user.type(screen.getByLabelText('Attribute 3 name'), 'name');
      await user.type(screen.getByLabelText('Attribute 3 value'), 'Ana');
      await addAttribute(user, 'Boolean');
      await user.type(screen.getByLabelText('Attribute 4 name'), 'active');
      await user.click(screen.getByRole('button', { name: /Attribute 4 value/ }));
      await user.click(await screen.findByRole('option', { name: 'True' }));
      await addAttribute(user, 'String set');
      await user.type(screen.getByLabelText('Attribute 5 name'), 'colors');
      await user.type(screen.getByLabelText('Attribute 5 value'), 'red{Enter}blue');

      // Act
      await user.click(screen.getByRole('button', { name: 'Create item' }));

      // Assert
      expect(await screen.findByText('The item was created successfully.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PUT', ITEMS_API_PATH)).toEqual([
        {
          mode: 'create',
          item: {
            pk: { S: 'user#9' },
            sk: { N: '42' },
            name: { S: 'Ana' },
            active: { BOOL: true },
            colors: { SS: ['red', 'blue'] },
          },
        },
      ]);
      expect(await screen.findByRole('heading', { level: 1, name: 'orders' })).toBeVisible();
    });

    it('should require the key values and not call the API without them', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockEditorApi();
      renderApp(dynamodbPaths.createItem('orders'));
      await screen.findByLabelText('pk value');

      // Act
      await user.click(screen.getByRole('button', { name: 'Create item' }));

      // Assert
      const errors = await screen.findAllByText('Enter a value for this key attribute.');
      expect(errors).toHaveLength(2);
      expect(getRequestBodies(fetchMock, 'PUT', ITEMS_API_PATH)).toHaveLength(0);
    });
  });

  describe('switching between the Form and the JSON view', () => {
    it('should carry the attributes over in DynamoDB JSON and in plain JSON', async () => {
      // Arrange
      const user = userEvent.setup();
      mockEditorApi();
      renderApp(dynamodbPaths.createItem('orders'));
      await user.type(await screen.findByLabelText('pk value'), 'user#9');
      await user.type(screen.getByLabelText('sk value'), '5');

      // Act
      await openJsonView(user);
      const dynamoDbJson = JSON.parse(getJsonEditor().value) as unknown;
      await user.click(screen.getByRole('checkbox', { name: 'View DynamoDB JSON' }));
      const plainJson = JSON.parse(getJsonEditor().value) as unknown;

      // Assert
      expect(dynamoDbJson).toEqual({ pk: { S: 'user#9' }, sk: { N: '5' } });
      expect(plainJson).toEqual({ pk: 'user#9', sk: 5 });
    });

    it('should turn attributes added in JSON into form rows', async () => {
      // Arrange
      const user = userEvent.setup();
      mockEditorApi();
      renderApp(dynamodbPaths.createItem('orders'));
      await screen.findByLabelText('pk value');
      await openJsonView(user);
      fireEvent.change(getJsonEditor(), {
        target: { value: '{"pk": {"S": "a"}, "sk": {"N": "1"}, "note": {"S": "hi"}}' },
      });

      // Act
      await user.click(screen.getByRole('button', { name: 'Form' }));

      // Assert
      expect(await screen.findByLabelText('Attribute 3 name')).toHaveValue('note');
      expect(screen.getByLabelText('Attribute 3 value')).toHaveValue('hi');
      expect(screen.getByLabelText('pk value')).toHaveValue('a');
    });

    it('should stay in the JSON view while the JSON does not parse', async () => {
      // Arrange
      const user = userEvent.setup();
      mockEditorApi();
      renderApp(dynamodbPaths.createItem('orders'));
      await screen.findByLabelText('pk value');
      await openJsonView(user);
      fireEvent.change(getJsonEditor(), { target: { value: '{"pk": ' } });

      // Act
      await user.click(screen.getByRole('button', { name: 'Form' }));

      // Assert
      expect(getJsonEditor()).toBeInTheDocument();
      expect(screen.getByText(/^Invalid JSON: /)).toBeInTheDocument();
    });
  });

  describe('Edit item', () => {
    it('should load the item, lock the keys and save the JSON with the replace mode', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockEditorApi({ status: 204 }, createItem(1));
      renderApp(dynamodbPaths.editItem('orders', EXISTING_KEY));
      expect(await screen.findByRole('heading', { level: 1, name: 'Edit item' })).toBeVisible();
      expect(screen.getByLabelText('pk value')).toHaveAttribute('readonly');
      await openJsonView(user);
      const edited = { ...createItem(1), name: { S: 'Renamed' } };

      // Act
      fireEvent.change(getJsonEditor(), { target: { value: JSON.stringify(edited) } });
      await user.click(screen.getByRole('button', { name: 'Save and close' }));

      // Assert
      expect(await screen.findByText('The item was saved successfully.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', GET_ITEM_API_PATH)[0]).toEqual({
        key: EXISTING_KEY,
      });
      expect(getRequestBodies(fetchMock, 'PUT', ITEMS_API_PATH)).toEqual([
        { mode: 'replace', item: edited, loaded: createItem(1) },
      ]);
    });

    it('should save an attribute over a change made elsewhere and keep the other changes', async () => {
      // Arrange
      const user = userEvent.setup();
      const opened = createItem(1);
      const stored = { ...opened, name: { S: 'Elsewhere' }, visits: { N: '7' } };
      const fetchMock = mockApi({
        [TABLES_API_PATH]: { body: { tables: [createTableSummary({ name: 'orders' })] } },
        [tableApiPath('orders')]: { body: { table: createTableDetail({ name: 'orders' }) } },
        [`POST ${tableApiPath('orders')}/scan`]: { body: createItemPage([]) },
        ...changedElsewhere({
          read: `POST ${GET_ITEM_API_PATH}`,
          save: `PUT ${ITEMS_API_PATH}`,
          before: { item: opened },
          after: { item: stored },
        }),
      });
      renderApp(dynamodbPaths.editItem('orders', EXISTING_KEY));
      const nameValue = await screen.findByDisplayValue('User 1');
      await user.clear(nameValue);
      await user.type(nameValue, 'Mine');

      // Act
      await user.click(screen.getByRole('button', { name: 'Save and close' }));
      await screen.findByText('The item changed since you opened this page');
      const typedValue = screen.getByDisplayValue('Mine');
      const storedItem = screen.getByText(/Elsewhere/).textContent;
      await user.click(screen.getByRole('button', { name: 'Save and close' }));

      // Assert
      expect(await screen.findByText('The item was saved successfully.')).toBeInTheDocument();
      expect(typedValue).toBe(nameValue);
      expect(storedItem).toContain('Elsewhere');
      expect(getRequestBodies(fetchMock, 'PUT', ITEMS_API_PATH)).toEqual([
        { mode: 'replace', item: { ...opened, name: { S: 'Mine' } }, loaded: opened },
        { mode: 'replace', item: { ...stored, name: { S: 'Mine' } }, loaded: stored },
      ]);
    });

    it('should send nothing when no attribute was changed', async () => {
      // Arrange
      const user = userEvent.setup();
      const item: Item = { ...createItem(1), lines: { SS: ['one\ntwo', 'three'] } };
      const fetchMock = mockEditorApi({ status: 204 }, item);
      renderApp(dynamodbPaths.editItem('orders', EXISTING_KEY));
      await screen.findByRole('heading', { level: 1, name: 'Edit item' });

      // Act
      await user.click(screen.getByRole('button', { name: 'Save and close' }));

      // Assert
      expect(await screen.findByRole('heading', { level: 1, name: 'orders' })).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PUT', ITEMS_API_PATH)).toHaveLength(0);
    });

    it('should keep the types of the attributes that plain JSON cannot show', async () => {
      // Arrange
      const user = userEvent.setup();
      const item: Item = { ...createItem(1), tags: { SS: ['a', 'b'] }, blob: { B: 'AQI=' } };
      const fetchMock = mockEditorApi({ status: 204 }, item);
      renderApp(dynamodbPaths.editItem('orders', EXISTING_KEY));
      await screen.findByRole('heading', { level: 1, name: 'Edit item' });
      await openJsonView(user);
      await user.click(screen.getByRole('checkbox', { name: 'View DynamoDB JSON' }));
      const plain = JSON.parse(getJsonEditor().value) as Record<string, unknown>;

      // Act
      fireEvent.change(getJsonEditor(), {
        target: { value: JSON.stringify({ ...plain, name: 'Renamed' }) },
      });
      await user.click(screen.getByRole('button', { name: 'Save and close' }));

      // Assert
      expect(await screen.findByText('The item was saved successfully.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PUT', ITEMS_API_PATH)).toEqual([
        { mode: 'replace', item: { ...item, name: { S: 'Renamed' } }, loaded: item },
      ]);
    });

    it('should refuse a changed key value in the JSON view', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockEditorApi({ status: 204 }, createItem(1));
      renderApp(dynamodbPaths.editItem('orders', EXISTING_KEY));
      await screen.findByRole('heading', { level: 1, name: 'Edit item' });
      await openJsonView(user);
      fireEvent.change(getJsonEditor(), {
        target: { value: JSON.stringify({ ...createItem(1), pk: { S: 'user#2' } }) },
      });

      // Act
      await user.click(screen.getByRole('button', { name: 'Save and close' }));

      // Assert
      expect(
        await screen.findByText(
          "Key attribute values can't be changed. Duplicate the item to use a new key.",
        ),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PUT', ITEMS_API_PATH)).toHaveLength(0);
    });

    it('should show that the item was not found', async () => {
      // Arrange
      mockEditorApi();

      // Act
      renderApp(dynamodbPaths.editItem('orders', EXISTING_KEY));

      // Assert
      expect(await screen.findByText('Item not found')).toBeInTheDocument();
    });
  });

  describe('Duplicate item', () => {
    it('should report an existing key when the create mode conflicts', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockEditorApi(
        {
          status: 409,
          body: errorBody('ConditionalCheckFailedException', 'The conditional request failed'),
        },
        createItem(1),
      );
      renderApp(dynamodbPaths.duplicateItem('orders', EXISTING_KEY));
      expect(await screen.findByRole('heading', { level: 1, name: 'Create item' })).toBeVisible();
      expect(screen.getByLabelText('pk value')).toHaveValue('user#1');

      // Act
      await user.click(screen.getByRole('button', { name: 'Create item' }));

      // Assert
      const flash = await screen.findByText(
        'An item with the key pk = user#1, sk = 1 already exists.',
      );
      expect(flash).toBeInTheDocument();
      await waitFor(() =>
        expect(getRequestBodies(fetchMock, 'PUT', ITEMS_API_PATH)).toEqual([
          { mode: 'create', item: createItem(1) },
        ]),
      );
      expect(within(screen.getByRole('main')).getByLabelText('pk value')).toBeInTheDocument();
    });
  });
});
