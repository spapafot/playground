import { fireEvent, screen, within } from '@testing-library/react';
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
        globalIndexes: [],
        localIndexes: [],
        encryption: { type: 'AWS_OWNED' },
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
    await user.click(screen.getByRole('button', { name: 'Partition key type String' }));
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
        globalIndexes: [],
        localIndexes: [],
        encryption: { type: 'AWS_OWNED' },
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

  it('should show a taken table name on the name field and stay on the form', async () => {
    // Arrange
    const user = userEvent.setup();
    mockCreateApi(409);
    renderApp(CREATE_TABLE_PATH);
    await fillTableDetails(user);

    // Act
    await clickCreate(user);

    // Assert
    expect(
      await screen.findByText('A table named invoices already exists. Enter another name.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Create table' })).toBeInTheDocument();
  });

  it('should send a global and a local index created in the Secondary indexes section', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateApi();
    renderApp(CREATE_TABLE_PATH);
    await fillTableDetails(user);
    await user.click(screen.getByRole('radio', { name: /^Customize settings/ }));
    await user.click(screen.getByRole('button', { name: 'Create global index' }));
    let dialog = within(await screen.findByRole('dialog'));
    await user.type(dialog.getByRole('textbox', { name: 'Index partition key name' }), 'status');
    await user.type(dialog.getByRole('textbox', { name: 'Index name' }), 'by-status');
    await user.click(dialog.getByRole('radio', { name: /^Include/ }));
    await user.type(dialog.getByRole('textbox', { name: 'Projected attributes' }), 'total, total');
    await user.click(dialog.getByRole('button', { name: 'Create index' }));
    await user.click(screen.getByRole('button', { name: 'Create local index' }));
    dialog = within(await screen.findByRole('dialog'));
    await user.type(dialog.getByRole('textbox', { name: 'Index sort key name' }), 'paidAt');
    await user.type(dialog.getByRole('textbox', { name: 'Index name' }), 'by-paid');
    await user.click(dialog.getByRole('button', { name: 'Create index' }));

    // Act
    await clickCreate(user);

    // Assert
    await screen.findByText('Creating the invoices table. It will be available for use shortly.');
    const [body] = getRequestBodies(fetchMock, 'POST', TABLES_API_PATH);
    expect(body).toMatchObject({
      globalIndexes: [
        {
          name: 'by-status',
          partitionKey: { name: 'status', type: 'S' },
          projectionType: 'INCLUDE',
          nonKeyAttributes: ['total'],
        },
      ],
      localIndexes: [
        {
          name: 'by-paid',
          sortKey: { name: 'paidAt', type: 'S' },
          projectionType: 'ALL',
          nonKeyAttributes: [],
        },
      ],
    });
  });

  it('should refuse an index whose name or key type clashes with the table', async () => {
    // Arrange
    const user = userEvent.setup();
    mockCreateApi();
    renderApp(CREATE_TABLE_PATH);
    await fillTableDetails(user);
    await user.click(screen.getByRole('radio', { name: /^Customize settings/ }));
    await user.click(screen.getByRole('button', { name: 'Create global index' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.type(dialog.getByRole('textbox', { name: 'Index partition key name' }), 'issuedAt');
    await user.click(dialog.getByRole('button', { name: /Index partition key type/ }));
    await user.click(await dialog.findByRole('option', { name: 'Number' }));

    // Act
    await user.click(dialog.getByRole('button', { name: 'Create index' }));

    // Assert
    expect(dialog.getByText('Enter an index name.')).toBeInTheDocument();
    expect(
      dialog.getByText('issuedAt is already a key of another type. Use the same type.'),
    ).toBeInTheDocument();
  });

  it('should keep Create local index unavailable without a table sort key', async () => {
    // Arrange
    const user = userEvent.setup();
    mockCreateApi();
    renderApp(CREATE_TABLE_PATH);
    await user.type(await screen.findByPlaceholderText('Enter name for table'), 'invoices');

    // Act
    await user.click(screen.getByRole('radio', { name: /^Customize settings/ }));

    // Assert
    expect(screen.getByRole('button', { name: 'Create local index' })).toBeDisabled();
  });

  it('should send a customer managed key, warm throughput and a resource-based policy', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateApi();
    const policy = '{"Version":"2012-10-17","Statement":[]}';
    renderApp(CREATE_TABLE_PATH);
    await fillTableDetails(user);
    await user.click(screen.getByRole('radio', { name: /^Customize settings/ }));
    await user.click(screen.getByRole('checkbox', { name: /Increase warm throughput/ }));
    const readUnits = screen.getByRole('spinbutton', { name: 'Read units per second' });
    await user.clear(readUnits);
    await user.type(readUnits, '15000');
    await user.click(screen.getByRole('radio', { name: /^Stored in your account/ }));
    await user.type(screen.getByRole('combobox', { name: 'AWS KMS key' }), 'alias/orders');
    fireEvent.change(screen.getByLabelText('Resource-based policy'), {
      target: { value: policy },
    });

    // Act
    await clickCreate(user);

    // Assert
    await screen.findByText('Creating the invoices table. It will be available for use shortly.');
    const [body] = getRequestBodies(fetchMock, 'POST', TABLES_API_PATH);
    expect(body).toMatchObject({
      encryption: { type: 'CUSTOMER_MANAGED', kmsKeyId: 'alias/orders' },
      warmThroughput: { readUnitsPerSecond: 15000, writeUnitsPerSecond: 4000 },
      resourcePolicy: policy,
    });
  });

  it('should require a key for a customer managed key and valid JSON for the policy', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateApi();
    renderApp(CREATE_TABLE_PATH);
    await fillTableDetails(user);
    await user.click(screen.getByRole('radio', { name: /^Customize settings/ }));
    await user.click(screen.getByRole('radio', { name: /^Stored in your account/ }));
    fireEvent.change(screen.getByLabelText('Resource-based policy'), {
      target: { value: '[1]' },
    });

    // Act
    await clickCreate(user);

    // Assert
    expect(
      await screen.findByText('Choose an AWS KMS key or enter its ARN or alias.'),
    ).toBeInTheDocument();
    expect(screen.getByText('The policy must be a JSON object.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', TABLES_API_PATH)).toHaveLength(0);
  });
});
