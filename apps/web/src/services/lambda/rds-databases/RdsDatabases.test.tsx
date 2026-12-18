import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createFunctionDetail, functionApiUrl, functionPageRoutes } from '../lambda-test-data';
import type { Database } from './rds-databases-api';

const FUNCTION_NAME = 'orders-api';
const BASE_PATH = `/lambda/functions/${FUNCTION_NAME}`;
const CONNECTED_URL = functionApiUrl(FUNCTION_NAME, '/rds-databases');
const database: Database = {
  kind: 'instance',
  identifier: 'orders-db',
  engine: 'postgres',
  status: 'available',
  endpoint: '127.0.0.1',
  port: 5432,
  securityGroupIds: ['sg-1'],
};

function apiRoutes(connected: Database[]) {
  return {
    ...functionPageRoutes(createFunctionDetail(FUNCTION_NAME)),
    [CONNECTED_URL]: { body: { databases: connected } },
    '/api/lambda/rds-databases': { body: { databases: [database] } },
    [`POST ${CONNECTED_URL}`]: { status: 201, body: { database } },
  };
}

describe('RdsDatabasesSection', () => {
  it('should list the connected databases with a link to RDS', async () => {
    mockApi(apiRoutes([database]));

    renderApp(`${BASE_PATH}?tab=configure&subtab=rdsDatabases`);

    expect(await screen.findByRole('link', { name: 'orders-db' })).toHaveAttribute(
      'href',
      '/rds/databases/instances/orders-db',
    );
    expect(screen.getByText('127.0.0.1:5432')).toBeVisible();
  });
});

describe('ConnectDatabasePage', () => {
  it('should ask for a database and connect the chosen one', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(apiRoutes([]));
    renderApp(`${BASE_PATH}/add/rds-database`);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Create' }));
    expect(screen.getByText('Choose a database.')).toBeVisible();
    await user.click(screen.getByRole('button', { name: /^RDS database/ }));
    await user.click(await screen.findByRole('option', { name: /orders-db/ }));
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(
      await screen.findByText(`The function ${FUNCTION_NAME} is connected to orders-db.`),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', CONNECTED_URL)).toEqual([
      { kind: 'instance', identifier: 'orders-db' },
    ]);
  });
});
