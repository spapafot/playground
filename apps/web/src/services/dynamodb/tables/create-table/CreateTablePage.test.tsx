import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { TABLES_API_PATH } from '../../dynamodb-test-data';

const CREATE_TABLE_PATH = '/dynamodb/tables/create';

function mockCreateApi(createStatus = 201) {
  return mockApi({
    [`GET ${TABLES_API_PATH}`]: { body: { tables: [] } },
    [`POST ${TABLES_API_PATH}`]:
      createStatus === 201
        ? { status: 201, body: { name: 'invoices' } }
        : {
            status: createStatus,
            body: errorBody('ResourceInUseException', 'Table already exists: invoices'),
          },
  });
}

async function fillTableDetails(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  await user.type(await screen.findByPlaceholderText('Enter name for table'), 'invoices');
  await user.type(screen.getByPlaceholderText('Enter the partition key name'), 'customerId');
  await user.type(screen.getByPlaceholderText('Enter the sort key name'), 'issuedAt');
}

function clickCreate(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  return user.click(screen.getByRole('button', { name: 'Create table' }));
}

describe('CreateTablePage', () => {
  it('should show the default table settings until Customize settings is chosen', async () => {
    // Arrange
    const user = userEvent.setup();
    mockCreateApi();
    renderApp(CREATE_TABLE_PATH);
    expect(await screen.findByText('Default table settings')).toBeInTheDocument();
    expect(screen.getByText('AWS-owned key')).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('radio', { name: /^Customize settings/ }));

    // Assert
    expect(screen.queryByText('Default table settings')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Table class/ })).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /Turn on deletion protection/ })).toBeVisible();
  });

  it('should require a table name and a partition key before calling the API', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateApi();
    renderApp(CREATE_TABLE_PATH);
    await screen.findByPlaceholderText('Enter name for table');

    // Act
    await clickCreate(user);

    // Assert
    expect(await screen.findByText('Enter a table name.')).toBeInTheDocument();
    expect(screen.getByText('Enter a partition key name.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', TABLES_API_PATH)).toHaveLength(0);
  });

  it('should reject a table name with characters DynamoDB does not allow', async () => {
    // Arrange
    const user = userEvent.setup();
    mockCreateApi();
    renderApp(CREATE_TABLE_PATH);
    await user.type(await screen.findByPlaceholderText('Enter name for table'), 'my table!');
    await user.type(screen.getByPlaceholderText('Enter the partition key name'), 'id');

    // Act
    await clickCreate(user);

    // Assert
    const messages = await screen.findAllByText(/^Between 3 and 255 characters/);
    expect(messages.length).toBeGreaterThan(1);
  });

  it('should create an on-demand table with the default settings', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateApi();
    renderApp(CREATE_TABLE_PATH);
    await fillTableDetails(user);

    // Act
    await clickCreate(user);

    // Assert
    expect(
      await screen.findByText('Creating the invoices table. It will be available for use shortly.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', TABLES_API_PATH)).toEqual([
      {
        name: 'invoices',
        partitionKey: { name: 'customerId', type: 'S' },
        sortKey: { name: 'issuedAt', type: 'S' },
        billingMode: 'PAY_PER_REQUEST',
        tableClass: 'STANDARD',
        deletionProtection: false,
        tags: {},
      },
    ]);
    expect(await screen.findByRole('heading', { level: 1, name: /Tables/ })).toBeInTheDocument();
  });

  it('should send the customized class, provisioned capacity, protection and tags', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateApi();
    renderApp(CREATE_TABLE_PATH);
    await user.type(await screen.findByPlaceholderText('Enter name for table'), 'invoices');
    await user.type(screen.getByPlaceholderText('Enter the partition key name'), 'customerId');
    await user.click(screen.getByRole('button', { name: /Partition key type/ }));
    await user.click(await screen.findByRole('option', { name: 'Number' }));
    await user.click(screen.getByRole('radio', { name: /^Customize settings/ }));
    await user.click(screen.getByRole('radio', { name: /^DynamoDB Standard-IA/ }));
    await user.click(screen.getByRole('radio', { name: /^Provisioned/ }));
    const readInput = screen.getByRole('spinbutton', { name: 'Read capacity units' });
    await user.clear(readInput);
    await user.type(readInput, '10');
    await user.click(screen.getByRole('checkbox', { name: /Turn on deletion protection/ }));
    await user.click(screen.getByRole('button', { name: 'Add new tag' }));
    await user.type(screen.getByPlaceholderText('Enter key'), 'team');
    await user.type(screen.getByPlaceholderText('Enter value'), 'billing');

    // Act
    await clickCreate(user);

    // Assert
    await screen.findByText('Creating the invoices table. It will be available for use shortly.');
    expect(getRequestBodies(fetchMock, 'POST', TABLES_API_PATH)).toEqual([
      {
        name: 'invoices',
        partitionKey: { name: 'customerId', type: 'N' },
        billingMode: 'PROVISIONED',
        readCapacity: 10,
        writeCapacity: 5,
        tableClass: 'STANDARD_INFREQUENT_ACCESS',
        deletionProtection: true,
        tags: { team: 'billing' },
      },
    ]);
  });

  it('should reject provisioned capacity below 1', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateApi();
    renderApp(CREATE_TABLE_PATH);
    await fillTableDetails(user);
    await user.click(screen.getByRole('radio', { name: /^Customize settings/ }));
    await user.click(screen.getByRole('radio', { name: /^Provisioned/ }));
    const writeInput = screen.getByRole('spinbutton', { name: 'Write capacity units' });
    await user.clear(writeInput);
    await user.type(writeInput, '0');

    // Act
    await clickCreate(user);

    // Assert
    expect(await screen.findByText('Enter a whole number of at least 1.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', TABLES_API_PATH)).toHaveLength(0);
  });

  it('should report the API error and stay on the form when the table exists', async () => {
    // Arrange
    const user = userEvent.setup();
    mockCreateApi(409);
    renderApp(CREATE_TABLE_PATH);
    await fillTableDetails(user);

    // Act
    await clickCreate(user);

    // Assert
    expect(await screen.findByText('Table already exists: invoices')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Create table' })).toBeInTheDocument();
  });
});
