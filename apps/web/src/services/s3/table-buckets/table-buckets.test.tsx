import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { BUCKET, BUCKET_PATH, LIST_PATH, TABLE, TABLE_PATH } from './table-test-fixtures';

describe('Table bucket list', () => {
  it('should keep the success message when the deleted bucket leaves the list', async () => {
    const user = userEvent.setup();
    let buckets = [BUCKET];
    mockApi({
      [LIST_PATH]: () => ({ body: { buckets } }),
      [`DELETE ${BUCKET_PATH}`]: () => {
        buckets = [];
        return { status: 204 };
      },
    });
    renderApp('/s3/table-buckets');

    await user.click(await screen.findByRole('radio', { name: 'Select analytics' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox'), 'analytics');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(
      await screen.findByText('Successfully deleted table bucket "analytics"'),
    ).toBeInTheDocument();
    expect(await screen.findByText("You don't have any table buckets.")).toBeInTheDocument();
  });
});

describe('Create table bucket', () => {
  it('should check the name and send the storage class', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`POST ${LIST_PATH}`]: { status: 201, body: { bucket: BUCKET } },
      [BUCKET_PATH]: { body: { bucket: BUCKET } },
      [`${BUCKET_PATH}/tables`]: { body: { tables: [] } },
    });
    renderApp('/s3/table-buckets/create');

    const name = await screen.findByRole('textbox', { name: 'Table bucket name' });
    await user.type(name, 'Bad_Name');
    await user.click(screen.getByRole('button', { name: 'Create table bucket' }));
    expect(await screen.findByText(/Use 3 to 63 lowercase letters/)).toBeInTheDocument();
    await user.clear(name);
    await user.type(name, 'analytics');
    await user.click(screen.getByRole('radio', { name: 'Intelligent-Tiering' }));
    await user.click(screen.getByRole('button', { name: 'Create table bucket' }));

    expect(
      await screen.findByText('Successfully created table bucket "analytics"'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', LIST_PATH)).toEqual([
      {
        name: 'analytics',
        encryption: { type: 'AES256' },
        storageClass: 'INTELLIGENT_TIERING',
      },
    ]);
  });
});

describe('Table bucket page', () => {
  it('should create a namespace and show a refusal in the dialog', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [BUCKET_PATH]: { body: { bucket: BUCKET } },
      [`${BUCKET_PATH}/namespaces`]: { body: { namespaces: [] } },
      [`POST ${BUCKET_PATH}/namespaces`]: {
        status: 409,
        body: errorBody('ConflictException', 'A namespace with an identical name already exists'),
      },
    });
    renderApp('/s3/table-buckets/analytics?tab=namespaces');

    const [createButton] = await screen.findAllByRole('button', { name: 'Create namespace' });
    await user.click(createButton!);
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox', { name: 'Namespace name' }), 'sales');
    await user.click(within(dialog).getByRole('button', { name: 'Create namespace' }));

    expect(
      await within(dialog).findByText('A namespace with an identical name already exists'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${BUCKET_PATH}/namespaces`)).toEqual([
      { name: 'sales' },
    ]);
  });

  it('should show the tags AWS reserves in Manage tags without sending them', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [BUCKET_PATH]: { body: { bucket: { ...BUCKET, tags: { 'aws:owner': 'x', team: 's3' } } } },
      [`PUT ${BUCKET_PATH}/tags`]: { status: 204 },
    });
    renderApp('/s3/table-buckets/analytics?tab=properties');

    await user.click(await screen.findByRole('button', { name: 'Manage tags' }));
    const dialog = await screen.findByRole('dialog');
    const keys = within(dialog).getAllByRole('textbox', { name: 'Key' });
    expect(within(dialog).getByText('aws:owner')).toBeInTheDocument();
    await user.clear(keys[0]!);
    await user.type(keys[0]!, 'env');
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    expect(keys).toHaveLength(1);
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PUT', `${BUCKET_PATH}/tags`)).toEqual([
        { tags: { env: 's3' }, loaded: { 'aws:owner': 'x', team: 's3' } },
      ]),
    );
  });

  it('should refuse zero days for the file removal', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [BUCKET_PATH]: { body: { bucket: BUCKET } },
      [`PUT ${BUCKET_PATH}/file-removal`]: { status: 204 },
    });
    renderApp('/s3/table-buckets/analytics?tab=maintenance');

    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog');
    const days = within(dialog).getByRole('spinbutton', { name: 'Unreferenced files (days)' });
    await user.clear(days);
    await user.type(days, '0');
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    expect(within(dialog).getByText('Enter a whole number of 1 or more.')).toBeInTheDocument();
    await user.clear(days);
    await user.type(days, '5');
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PUT', `${BUCKET_PATH}/file-removal`)).toEqual([
        { isEnabled: true, unreferencedDays: 5, nonCurrentDays: 10, loaded: BUCKET.fileRemoval },
      ]),
    );
  });
});

describe('Missing table buckets and tables', () => {
  const NOT_FOUND = {
    status: 404,
    body: errorBody('NotFoundException', 'The specified bucket does not exist.'),
  };

  it('should offer no actions on the page of a missing table', async () => {
    mockApi({ [TABLE_PATH]: NOT_FOUND });
    renderApp('/s3/table-buckets/analytics/tables/sales/orders');

    expect(await screen.findByText('Table not found')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Rename' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
  });

  it('should offer no actions on the page of a missing table bucket', async () => {
    mockApi({ [BUCKET_PATH]: NOT_FOUND });
    renderApp('/s3/table-buckets/analytics');

    expect(await screen.findByText('Table bucket not found')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
  });

  it('should show no Create table form for a missing table bucket', async () => {
    mockApi({ [`${BUCKET_PATH}/namespaces`]: NOT_FOUND });
    renderApp('/s3/table-buckets/analytics/create-table');

    expect(await screen.findByText('Table bucket not found')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Create table' })).not.toBeInTheDocument();
  });
});

describe('Create table', () => {
  it('should choose the namespace made with Create namespace', async () => {
    const user = userEvent.setup();
    let namespaces: Array<{ name: string; creationDate: null }> = [];
    mockApi({
      [`${BUCKET_PATH}/namespaces`]: () => ({ body: { namespaces } }),
      [`POST ${BUCKET_PATH}/namespaces`]: () => {
        namespaces = [{ name: 'sales', creationDate: null }];
        return { status: 201, body: { namespace: { name: 'sales' } } };
      },
    });
    renderApp('/s3/table-buckets/analytics/create-table');

    await user.click(await screen.findByRole('button', { name: 'Create namespace' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox', { name: 'Namespace name' }), 'sales');
    await user.click(within(dialog).getByRole('button', { name: 'Create namespace' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByRole('button', { name: /Namespace.*sales/ })).toBeInTheDocument();
  });

  it('should send the columns of the schema', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`${BUCKET_PATH}/namespaces`]: {
        body: { namespaces: [{ name: 'sales', creationDate: null }] },
      },
      [`POST ${BUCKET_PATH}/tables`]: { status: 201, body: { table: TABLE } },
      [TABLE_PATH]: { body: { table: TABLE } },
    });
    renderApp('/s3/table-buckets/analytics/create-table');

    await user.click(await screen.findByRole('button', { name: /Namespace/ }));
    await user.click(await screen.findByRole('option', { name: 'sales' }));
    await user.type(screen.getByRole('textbox', { name: 'Table name' }), 'orders');
    await user.click(screen.getByRole('button', { name: 'Add column' }));
    await user.click(screen.getByRole('button', { name: 'Create table' }));
    expect(await screen.findByText('Enter a column name.')).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: /Column name/ }), 'id');
    await user.click(screen.getByRole('checkbox', { name: /Required/ }));
    await user.click(screen.getByRole('button', { name: 'Create table' }));

    expect(await screen.findByText('Successfully created table "orders"')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${BUCKET_PATH}/tables`)).toEqual([
      {
        name: 'orders',
        namespace: 'sales',
        columns: [{ name: 'id', type: 'string', isRequired: true }],
      },
    ]);
  });
});

describe('Table page', () => {
  it('should open the renamed table', async () => {
    const user = userEvent.setup();
    mockApi({
      [TABLE_PATH]: { body: { table: TABLE } },
      [`PUT ${TABLE_PATH}/name`]: { status: 204 },
      [`${BUCKET_PATH}/tables/sales/orders_v2`]: {
        body: { table: { ...TABLE, name: 'orders_v2' } },
      },
    });
    renderApp('/s3/table-buckets/analytics/tables/sales/orders');

    await screen.findByText('Table overview');
    await user.click(screen.getByRole('button', { name: 'Rename' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox', { name: 'Table name' }), '_v2');
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    expect(
      await screen.findByText('Successfully renamed table "orders" to "orders_v2"'),
    ).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'orders_v2' })).toBeInTheDocument();
  });

  it('should change the compaction strategy and keep the file size', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [TABLE_PATH]: { body: { table: TABLE } },
      [`PUT ${TABLE_PATH}/compaction`]: { status: 204 },
    });
    renderApp('/s3/table-buckets/analytics/tables/sales/orders?tab=maintenance');

    expect(await screen.findByText('Not yet run')).toBeInTheDocument();
    const [editCompaction] = screen.getAllByRole('button', { name: 'Edit' });
    await user.click(editCompaction!);
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /Strategy/ }));
    await user.click(await screen.findByRole('option', { name: /Binpack/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PUT', `${TABLE_PATH}/compaction`)).toEqual([
        {
          isEnabled: true,
          targetFileSizeMB: 512,
          strategy: 'binpack',
          loaded: TABLE.compaction,
        },
      ]),
    );
  });

  it('should clear a refused save once the strategy or the size changes', async () => {
    const user = userEvent.setup();
    mockApi({
      [TABLE_PATH]: { body: { table: TABLE } },
      [`PUT ${TABLE_PATH}/compaction`]: {
        status: 400,
        body: errorBody('BadRequestException', 'Sort compaction needs a sort order'),
      },
    });
    renderApp('/s3/table-buckets/analytics/tables/sales/orders?tab=maintenance');
    const [editCompaction] = await screen.findAllByRole('button', { name: 'Edit' });
    await user.click(editCompaction!);
    const dialog = await screen.findByRole('dialog');

    await user.click(within(dialog).getByRole('button', { name: /Strategy/ }));
    await user.click(await screen.findByRole('option', { name: /^Sort/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    expect(
      await within(dialog).findByText('Sort compaction needs a sort order'),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: /Strategy/ }));
    await user.click(await screen.findByRole('option', { name: /Binpack/ }));
    const clearedByStrategy = within(dialog).queryByText('Sort compaction needs a sort order');
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    await within(dialog).findByText('Sort compaction needs a sort order');
    await user.type(within(dialog).getByRole('spinbutton'), '0');

    expect(clearedByStrategy).not.toBeInTheDocument();
    expect(
      within(dialog).queryByText('Sort compaction needs a sort order'),
    ).not.toBeInTheDocument();
  });
});
