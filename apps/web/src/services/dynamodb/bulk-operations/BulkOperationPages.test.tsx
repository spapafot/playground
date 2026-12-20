import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createBulkOperation, createTableSummary, TABLES_API_PATH } from '../dynamodb-test-data';

const BULK_API_PATH = '/api/dynamodb/bulk-operations';
const running = createBulkOperation('a1b2c3d4');

function mockBulkOperations() {
  return mockApi({
    [`GET ${TABLES_API_PATH}`]: { body: { tables: [createTableSummary()] } },
    [`GET ${BULK_API_PATH}`]: { body: { operations: [running] } },
    [`POST ${BULK_API_PATH}/${encodeURIComponent(running.arn)}/cancel`]: { status: 204 },
    [`POST ${BULK_API_PATH}`]: {
      status: 201,
      body: { operation: createBulkOperation('e5f6a7b8') },
    },
    'GET /api/dynamodb/s3-buckets': { body: { buckets: [] } },
  });
}

async function fillBulkPutForm(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  await user.type(
    await screen.findByRole('textbox', { name: 'Source S3 URL' }),
    's3://input-bucket/items/',
  );
  await user.type(screen.getByRole('textbox', { name: 'Report S3 URL' }), 's3://output-bucket');
}

describe('Bulk put items', () => {
  it('should cancel a running bulk operation', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockBulkOperations();
    renderApp('/dynamodb/bulk-put-items');
    await user.click(await screen.findByRole('radio', { name: 'Select a1b2c3d4' }));
    await user.click(screen.getByRole('button', { name: 'Cancel operation' }));
    const dialog = await screen.findByRole('dialog', { name: 'Cancel bulk operation?' });

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Cancel operation' }));

    // Assert
    expect(await screen.findByText('Cancelling the bulk operation a1b2c3d4.')).toBeInTheDocument();
    expect(
      getRequestBodies(
        fetchMock,
        'POST',
        `${BULK_API_PATH}/${encodeURIComponent(running.arn)}/cancel`,
      ),
    ).toHaveLength(1);
  });

  it('should start a bulk put into the chosen table', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockBulkOperations();
    renderApp('/dynamodb/bulk-put-items/create?table=orders');
    await fillBulkPutForm(user);

    // Act
    await user.click(screen.getByRole('button', { name: 'Start bulk put' }));

    // Assert
    expect(
      await screen.findByText('Putting items into orders. Operation ID: e5f6a7b8.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', BULK_API_PATH)).toEqual([
      {
        tableName: 'orders',
        inputBucket: 'input-bucket',
        inputPrefix: 'items/',
        inputFormat: 'DYNAMODB_JSON',
        compression: 'NONE',
        outputBucket: 'output-bucket',
        outputTypes: ['ERROR'],
        performanceTier: 'STANDARD',
      },
    ]);
  });

  it('should offer DynamoDB JSON input only and say how much the emulator reads', async () => {
    // Arrange
    mockBulkOperations();

    // Act
    renderApp('/dynamodb/bulk-put-items/create?table=orders');

    // Assert
    expect(await screen.findByText('DynamoDB JSON')).toBeInTheDocument();
    expect(screen.queryByText('Amazon Ion')).not.toBeInTheDocument();
    expect(
      screen.getByText(
        'The emulator reads at most 100,000 items and 128 MiB of files per bulk put.',
      ),
    ).toBeInTheDocument();
  });

  it('should refuse a write limit below 1024 units', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockBulkOperations();
    renderApp('/dynamodb/bulk-put-items/create?table=orders');
    await fillBulkPutForm(user);
    await user.type(screen.getByRole('spinbutton', { name: 'Maximum write request units' }), '100');

    // Act
    await user.click(screen.getByRole('button', { name: 'Start bulk put' }));

    // Assert
    expect(await screen.findByText('Enter a whole number of 1024 or more.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', BULK_API_PATH)).toEqual([]);
  });
});
