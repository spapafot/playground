import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createItem, createTableSummary, TABLES_API_PATH } from '../dynamodb-test-data';
import type { Item } from '../dynamodb-types';
import { PARTIQL_FETCH_LIMIT } from './partiql-statement';

const PARTIQL_API_PATH = '/api/dynamodb/partiql';
const RESULTS_PAGE_SIZE = 50;
const FIRST_FETCH_SIZE = 120;

function createItems(count: number, firstIndex = 1): Item[] {
  return Array.from({ length: count }, (_, offset) => createItem(firstIndex + offset));
}

/** The data rows of the results table, without its header row. */
function getResultRows(): HTMLElement[] {
  const table = screen.getByRole('table', { name: 'Items returned' });
  return within(table).getAllByRole('row').slice(1);
}

describe('PartiqlEditorPage', () => {
  it('should start a SELECT statement for the chosen table and show its items', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`GET ${TABLES_API_PATH}`]: { body: { tables: [createTableSummary()] } },
      [`POST ${PARTIQL_API_PATH}`]: {
        body: { result: { items: [createItem(1)], nextToken: null } },
      },
    });
    renderApp('/dynamodb/partiql');
    await user.click(await screen.findByRole('radio', { name: 'Table: orders' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Run' }));

    // Assert
    expect(await screen.findByText('User 1')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', PARTIQL_API_PATH)).toEqual([
      { statement: 'SELECT * FROM "orders"', parameters: [], limit: PARTIQL_FETCH_LIMIT },
    ]);
  });

  it('should show the fetched items a page at a time and retrieve the next page on request', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`GET ${TABLES_API_PATH}`]: { body: { tables: [createTableSummary()] } },
      [`POST ${PARTIQL_API_PATH}`]: ({ body }) =>
        (body as { nextToken?: string }).nextToken
          ? { body: { result: { items: createItems(5, FIRST_FETCH_SIZE + 1), nextToken: null } } }
          : { body: { result: { items: createItems(FIRST_FETCH_SIZE), nextToken: 'next-1' } } },
    });
    renderApp('/dynamodb/partiql');
    await user.click(await screen.findByRole('radio', { name: 'Table: orders' }));
    await user.click(screen.getByRole('button', { name: 'Run' }));
    expect(await screen.findByText('User 1')).toBeInTheDocument();
    expect(getResultRows()).toHaveLength(RESULTS_PAGE_SIZE);
    expect(screen.getByText('(120+)')).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', { name: 'Retrieve next page' }));

    // Assert
    expect(await screen.findByText('(125)')).toBeInTheDocument();
    expect(getResultRows()).toHaveLength(RESULTS_PAGE_SIZE);
    expect(getRequestBodies(fetchMock, 'POST', PARTIQL_API_PATH)).toEqual([
      { statement: 'SELECT * FROM "orders"', parameters: [], limit: PARTIQL_FETCH_LIMIT },
      {
        statement: 'SELECT * FROM "orders"',
        parameters: [],
        nextToken: 'next-1',
        limit: PARTIQL_FETCH_LIMIT,
      },
    ]);
    await user.click(screen.getByRole('button', { name: 'Page 3' }));
    expect(getResultRows()).toHaveLength(25);
  });

  it('should put the key columns of the queried table first', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [`GET ${TABLES_API_PATH}`]: { body: { tables: [createTableSummary()] } },
      [`POST ${PARTIQL_API_PATH}`]: {
        body: { result: { items: [createItem(1, { amount: { N: '3' } })], nextToken: null } },
      },
    });
    renderApp('/dynamodb/partiql');
    await user.click(await screen.findByRole('radio', { name: 'Table: orders' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Run' }));

    // Assert
    await screen.findByText('User 1');
    const table = screen.getByRole('table', { name: 'Items returned' });
    const headers = within(table)
      .getAllByRole('columnheader')
      .map((header) => header.textContent);
    expect(headers).toEqual(['pk', 'sk', 'active', 'amount', 'name']);
  });

  it('should confirm a write statement that returns no items', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [`GET ${TABLES_API_PATH}`]: { body: { tables: [createTableSummary()] } },
      [`POST ${PARTIQL_API_PATH}`]: { body: { result: { items: [], nextToken: null } } },
    });
    renderApp('/dynamodb/partiql');
    fireEvent.change(await screen.findByLabelText('PartiQL statement'), {
      target: { value: `DELETE FROM "orders" WHERE pk = 'user#1' AND sk = 1` },
    });

    // Act
    await user.click(screen.getByRole('button', { name: 'Run' }));

    // Assert
    expect(await screen.findByText('The statement ran successfully.')).toBeInTheDocument();
  });

  it('should show the error of a statement that fails', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [`GET ${TABLES_API_PATH}`]: { body: { tables: [createTableSummary()] } },
      [`POST ${PARTIQL_API_PATH}`]: {
        status: 400,
        body: errorBody('VALIDATION_ERROR', 'Statement wasn\u2019t well formed'),
      },
    });
    renderApp('/dynamodb/partiql');
    fireEvent.change(await screen.findByLabelText('PartiQL statement'), {
      target: { value: 'SELEC * FROM orders' },
    });

    // Act
    await user.click(screen.getByRole('button', { name: 'Run' }));

    // Assert
    expect(await screen.findByText('The statement failed')).toBeInTheDocument();
    expect(screen.getByText('Statement wasn\u2019t well formed')).toBeInTheDocument();
  });

  it('should clear the statement and the last result', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [`GET ${TABLES_API_PATH}`]: { body: { tables: [createTableSummary()] } },
      [`POST ${PARTIQL_API_PATH}`]: {
        body: { result: { items: [createItem(1)], nextToken: null } },
      },
    });
    renderApp('/dynamodb/partiql');
    await user.click(await screen.findByRole('radio', { name: 'Table: orders' }));
    await user.click(screen.getByRole('button', { name: 'Run' }));
    await screen.findByText('User 1');

    // Act
    await user.click(screen.getByRole('button', { name: 'Clear' }));

    // Assert
    expect(screen.getByLabelText('PartiQL statement')).toHaveValue('');
    expect(screen.queryByText('User 1')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Items returned/ })).not.toBeInTheDocument();
  });

  it('should ask for a statement and drop the last error when run empty', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [`GET ${TABLES_API_PATH}`]: { body: { tables: [createTableSummary()] } },
      [`POST ${PARTIQL_API_PATH}`]: {
        status: 400,
        body: errorBody('VALIDATION_ERROR', 'Statement wasn\u2019t well formed'),
      },
    });
    renderApp('/dynamodb/partiql');
    const editor = await screen.findByLabelText('PartiQL statement');
    fireEvent.change(editor, { target: { value: 'SELEC * FROM orders' } });
    await user.click(screen.getByRole('button', { name: 'Run' }));
    await screen.findByText('The statement failed');
    fireEvent.change(editor, { target: { value: '   ' } });

    // Act
    await user.click(screen.getByRole('button', { name: 'Run' }));

    // Assert
    expect(await screen.findByText('Enter a PartiQL statement.')).toBeInTheDocument();
    expect(screen.queryByText('The statement failed')).not.toBeInTheDocument();
  });

  it('should ask for a statement before running', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`GET ${TABLES_API_PATH}`]: { body: { tables: [createTableSummary()] } },
    });
    renderApp('/dynamodb/partiql');

    // Act
    await user.click(await screen.findByRole('button', { name: 'Run' }));

    // Assert
    expect(await screen.findByText('Enter a PartiQL statement.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', PARTIQL_API_PATH)).toEqual([]);
  });
});
