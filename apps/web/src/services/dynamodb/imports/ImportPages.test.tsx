import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createImport, TABLES_API_PATH } from '../dynamodb-test-data';

const IMPORTS_API_PATH = '/api/dynamodb/imports';

function mockImports(createStatus = 201) {
  return mockApi({
    [`GET ${TABLES_API_PATH}`]: { body: { tables: [] } },
    [`GET ${IMPORTS_API_PATH}`]: { body: { imports: [createImport('01766131200000-a1b2')] } },
    [`POST ${IMPORTS_API_PATH}`]:
      createStatus === 201
        ? { status: 201, body: { import: createImport('01766131200000-c3d4') } }
        : {
            status: createStatus,
            body: errorBody('CONFLICT', 'Table already exists: imported'),
          },
    'GET /api/dynamodb/s3-buckets': { body: { buckets: [] } },
    'GET /api/kms/keys?manager=customer': { body: { keys: [] } },
  });
}

async function fillImportForm(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  await user.type(
    await screen.findByRole('textbox', { name: 'Source S3 URL' }),
    's3://imports-bucket/data/',
  );
  await user.click(screen.getByRole('radio', { name: 'CSV' }));
  await user.type(screen.getByPlaceholderText('Enter name for table'), 'imported');
  await user.type(screen.getByPlaceholderText('Enter the partition key name'), 'id');
}

describe('Imports from S3', () => {
  it('should list the imports with their destination table', async () => {
    // Arrange
    mockImports();

    // Act
    renderApp('/dynamodb/imports');

    // Assert
    expect(await screen.findByRole('link', { name: '01766131200000-a1b2' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'imported' })).toHaveAttribute(
      'href',
      '/dynamodb/tables/imported',
    );
  });

  it('should import CSV files into a new table', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockImports();
    renderApp('/dynamodb/imports/create');
    await fillImportForm(user);

    // Act
    await user.click(screen.getByRole('button', { name: 'Import' }));

    // Assert
    expect(
      await screen.findByText(
        'Importing into the new table imported. Import ID: 01766131200000-c3d4.',
      ),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', IMPORTS_API_PATH)).toEqual([
      {
        s3Bucket: 'imports-bucket',
        s3KeyPrefix: 'data/',
        format: 'CSV',
        compression: 'NONE',
        csvDelimiter: ',',
        table: {
          name: 'imported',
          partitionKey: { name: 'id', type: 'S' },
          billingMode: 'PAY_PER_REQUEST',
          globalIndexes: [],
          encryption: { type: 'AWS_OWNED' },
        },
      },
    ]);
  });

  it('should show a taken table name on the table name field', async () => {
    // Arrange
    const user = userEvent.setup();
    mockImports(409);
    renderApp('/dynamodb/imports/create');
    await fillImportForm(user);

    // Act
    await user.click(screen.getByRole('button', { name: 'Import' }));

    // Assert
    expect(await screen.findByText(/A table named imported already exists/)).toBeInTheDocument();
  });

  it('should offer DynamoDB JSON and CSV input only and say how much the emulator reads', async () => {
    // Arrange
    mockImports();

    // Act
    renderApp('/dynamodb/imports/create');

    // Assert
    const formats = await screen.findByRole('radiogroup', { name: 'Import file format' });
    expect(
      within(formats)
        .getAllByRole('radio')
        .map((radio) => radio.getAttribute('value')),
    ).toEqual(['DYNAMODB_JSON', 'CSV']);
    expect(
      screen.getByText(
        /The emulator reads at most 100,000 items and 128 MiB of files per import\./,
      ),
    ).toBeInTheDocument();
  });

  it('should ask for the source when it is empty', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockImports();
    renderApp('/dynamodb/imports/create');
    await user.type(await screen.findByPlaceholderText('Enter name for table'), 'imported');
    await user.type(screen.getByPlaceholderText('Enter the partition key name'), 'id');

    // Act
    await user.click(screen.getByRole('button', { name: 'Import' }));

    // Assert
    expect(
      await screen.findByText('Choose or enter the S3 location to import from.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', IMPORTS_API_PATH)).toEqual([]);
  });

  it('should show a malformed import ARN in the URL as not found', async () => {
    // Arrange
    const fetchMock = mockApi({
      [`GET ${IMPORTS_API_PATH}/not-an-arn`]: {
        status: 400,
        body: errorBody('ValidationException', 'Invalid Import ARN'),
      },
    });

    // Act
    renderApp('/dynamodb/imports/not-an-arn');

    // Assert
    expect(await screen.findByText('Import not found')).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('not-an-arn'))).toBe(false);
  });
});
