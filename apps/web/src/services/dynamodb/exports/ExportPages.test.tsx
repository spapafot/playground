import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  createExport,
  createTableDetail,
  createTableSummary,
  TABLES_API_PATH,
  tableApiPath,
} from '../dynamodb-test-data';
import type { TableDetail } from '../dynamodb-types';

const EXPORTS_API_PATH = '/api/dynamodb/exports';
const PITR_ON = {
  enabled: true,
  recoveryPeriodInDays: 35,
  earliestRestorableTime: '2026-12-01T08:00:00.000Z',
  latestRestorableTime: '2026-12-19T08:00:00.000Z',
};

function mockExports(table: TableDetail = createTableDetail({ pointInTimeRecovery: PITR_ON })) {
  return mockApi({
    [`GET ${TABLES_API_PATH}`]: { body: { tables: [createTableSummary(table)] } },
    [`GET ${tableApiPath('orders')}`]: { body: { table } },
    [`GET ${EXPORTS_API_PATH}`]: { body: { exports: [createExport('01766131200000-a1b2c3d4')] } },
    [`POST ${EXPORTS_API_PATH}`]: {
      status: 201,
      body: { export: createExport('01766131200000-e5f6', { status: 'IN_PROGRESS' }) },
    },
    'GET /api/dynamodb/s3-buckets': { body: { buckets: [] } },
  });
}

describe('Exports to S3', () => {
  it('should list the exports with their source table', async () => {
    // Arrange
    mockExports();

    // Act
    renderApp('/dynamodb/exports');

    // Assert
    expect(
      await screen.findByRole('link', { name: '01766131200000-a1b2c3d4' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'orders' })).toHaveAttribute(
      'href',
      '/dynamodb/tables/orders',
    );
  });

  it('should export the table to the bucket and prefix', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockExports();
    renderApp('/dynamodb/exports/create?table=orders');
    await user.type(
      await screen.findByRole('textbox', { name: 'Destination S3 bucket' }),
      's3://exports-bucket/orders/',
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Export' }));

    // Assert
    expect(
      await screen.findByText('Exporting orders to S3. Export ID: 01766131200000-e5f6.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', EXPORTS_API_PATH)).toEqual([
      {
        tableName: 'orders',
        s3Bucket: 'exports-bucket',
        s3Prefix: 'orders/',
        format: 'DYNAMODB_JSON',
        type: 'FULL_EXPORT',
        sseAlgorithm: 'AES256',
      },
    ]);
  });

  it('should refuse a table without point-in-time recovery', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockExports(createTableDetail());
    renderApp('/dynamodb/exports/create?table=orders');
    await user.type(
      await screen.findByRole('textbox', { name: 'Destination S3 bucket' }),
      's3://exports-bucket',
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Export' }));

    // Assert
    expect(
      await screen.findByText(
        'Point-in-time recovery is off for orders. Turn it on before you export the table.',
      ),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', EXPORTS_API_PATH)).toEqual([]);
  });

  it('should refuse a prefix shorter than 3 characters', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockExports();
    renderApp('/dynamodb/exports/create?table=orders');
    await user.type(
      await screen.findByRole('textbox', { name: 'Destination S3 bucket' }),
      's3://exports-bucket/ab',
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Export' }));

    // Assert
    expect(
      await screen.findByText('The S3 prefix needs at least 3 characters.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', EXPORTS_API_PATH)).toEqual([]);
  });

  it('should show why an export failed', async () => {
    // Arrange
    const failed = createExport('01766131200000-dead', {
      status: 'FAILED',
      failureMessage: 'The specified bucket does not exist',
    });
    mockApi({
      [`GET ${EXPORTS_API_PATH}/${encodeURIComponent(failed.arn)}`]: { body: { export: failed } },
    });

    // Act
    renderApp(`/dynamodb/exports/${encodeURIComponent(failed.arn)}`);

    // Assert
    expect(await screen.findByText('The specified bucket does not exist')).toBeInTheDocument();
    expect(screen.getByText('Failed')).toBeInTheDocument();
  });

  it('should show a malformed export ARN in the URL as not found', async () => {
    // Arrange
    const fetchMock = mockApi({
      [`GET ${EXPORTS_API_PATH}/not-an-arn`]: {
        status: 400,
        body: errorBody('ValidationException', 'Invalid Export ARN'),
      },
    });

    // Act
    renderApp('/dynamodb/exports/not-an-arn');

    // Assert
    expect(await screen.findByText('Export not found')).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('not-an-arn'))).toBe(false);
  });
});
