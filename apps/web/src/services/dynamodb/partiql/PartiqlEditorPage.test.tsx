import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createItem, createTableSummary, TABLES_API_PATH } from '../dynamodb-test-data';

const PARTIQL_API_PATH = '/api/dynamodb/partiql';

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
      { statement: 'SELECT * FROM "orders"', parameters: [] },
    ]);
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
