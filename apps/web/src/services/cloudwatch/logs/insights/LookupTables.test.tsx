import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { createLogGroupSummary, LAMBDA_GROUP_NAME, logsApiUrls } from '../logs-test-data';
import { DEFAULT_QUERY } from './insights-model';
import {
  type LookupTable,
  lookupTablesUrl,
  lookupTableUrl,
  type LookupTableSummary,
} from './lookup-tables-api';

const PAGE_PATH = '/cloudwatch/logs-insights';
const TABLE_BODY = 'code,label\nc1,one\nc2,two\n';

const codesSummary: LookupTableSummary = {
  name: 'codes',
  arn: 'arn:aws:logs:us-east-1:000000000000:lookup-table:codes',
  description: 'Error codes',
  fields: ['code', 'label'],
  recordCount: 2,
  sizeBytes: 26,
  lastUpdatedTime: '2026-12-20T07:00:00.000Z',
};
const codesTable: LookupTable = { ...codesSummary, tableBody: TABLE_BODY };

function pageRoutes(extraRoutes = {}) {
  return {
    [logsApiUrls.logGroups]: { body: { logGroups: [createLogGroupSummary(LAMBDA_GROUP_NAME)] } },
    [lookupTablesUrl]: { body: { lookupTables: [codesSummary] } },
    [lookupTableUrl('codes')]: { body: { lookupTable: codesTable } },
    ...extraRoutes,
  };
}

async function openLookupTables(user: ReturnType<typeof userEvent.setup>) {
  await screen.findByText(/Welcome to Log Analytics/);
  await user.click(screen.getByRole('button', { name: 'Lookup tables' }));
  return within(await screen.findByRole('dialog', { name: 'Lookup tables' }));
}

describe('Lookup tables', () => {
  it('should list the tables and add a lookup command for one to the query', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(pageRoutes());
    renderApp(PAGE_PATH);
    const dialog = await openLookupTables(user);

    // Act
    await user.click(await dialog.findByRole('radio', { name: 'codes' }));
    await user.click(dialog.getByRole('button', { name: 'Add to query' }));

    // Assert
    expect(screen.queryByRole('dialog', { name: 'Lookup tables' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Query')).toHaveValue(
      `${DEFAULT_QUERY}\n| lookup codes code OUTPUT label`,
    );
  });

  it('should show a table with its records', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(pageRoutes());
    renderApp(PAGE_PATH);
    const dialog = await openLookupTables(user);

    // Act
    await user.click(await dialog.findByRole('button', { name: 'codes' }));

    // Assert
    const view = within(await screen.findByRole('dialog', { name: 'codes' }));
    expect(await view.findByText('Records (2)')).toBeInTheDocument();
    expect(view.getByRole('cell', { name: 'two' })).toBeInTheDocument();
    expect(view.getByText('Error codes')).toBeInTheDocument();
  });

  it('should create a table from typed CSV content', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      pageRoutes({
        [`POST ${lookupTablesUrl}`]: { status: 201, body: { lookupTable: codesTable } },
      }),
    );
    renderApp(PAGE_PATH);
    const list = await openLookupTables(user);
    await user.click(list.getByRole('button', { name: 'Create lookup table' }));
    const form = within(await screen.findByRole('dialog', { name: 'Create lookup table' }));

    // Act
    await user.type(form.getByRole('textbox', { name: 'Table name' }), 'codes');
    fireEvent.change(form.getByRole('textbox', { name: 'CSV content' }), {
      target: { value: TABLE_BODY },
    });
    await user.click(form.getByRole('button', { name: 'Create lookup table' }));

    // Assert
    expect(await screen.findByText('Lookup table codes was created.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', lookupTablesUrl)).toEqual([
      { name: 'codes', description: '', tableBody: TABLE_BODY },
    ]);
    expect(await screen.findByRole('dialog', { name: 'codes' })).toBeInTheDocument();
  });

  it('should check the name and the CSV content before creating', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(pageRoutes());
    renderApp(PAGE_PATH);
    const list = await openLookupTables(user);
    await user.click(list.getByRole('button', { name: 'Create lookup table' }));
    const form = within(await screen.findByRole('dialog', { name: 'Create lookup table' }));

    // Act
    await user.type(form.getByRole('textbox', { name: 'Table name' }), 'error-codes');
    fireEvent.change(form.getByRole('textbox', { name: 'CSV content' }), {
      target: { value: 'code,label\nc1\n' },
    });
    await user.click(form.getByRole('button', { name: 'Create lookup table' }));

    // Assert
    expect(
      form.getByText('The name can have up to 256 letters, numbers and underscores.'),
    ).toBeInTheDocument();
    expect(
      form.getByText('Row 2 has 1 value, but the header row names 2 columns.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', lookupTablesUrl)).toEqual([]);
  });

  it('should show a taken name on the name field', async () => {
    // Arrange
    const user = userEvent.setup();
    const message = 'A lookup table named codes already exists.';
    mockApi(
      pageRoutes({
        [`POST ${lookupTablesUrl}`]: {
          status: 409,
          body: errorBody('ResourceAlreadyExistsException', message),
        },
      }),
    );
    renderApp(PAGE_PATH);
    const list = await openLookupTables(user);
    await user.click(list.getByRole('button', { name: 'Create lookup table' }));
    const form = within(await screen.findByRole('dialog', { name: 'Create lookup table' }));

    // Act
    await user.type(form.getByRole('textbox', { name: 'Table name' }), 'codes');
    fireEvent.change(form.getByRole('textbox', { name: 'CSV content' }), {
      target: { value: TABLE_BODY },
    });
    await user.click(form.getByRole('button', { name: 'Create lookup table' }));

    // Assert
    expect(await form.findByText(message)).toBeInTheDocument();
  });

  it('should replace the content of a table and clear its description', async () => {
    // Arrange
    const user = userEvent.setup();
    const newBody = 'code,label\nc3,three\n';
    const fetchMock = mockApi(
      pageRoutes({
        [`PUT ${lookupTableUrl('codes')}`]: {
          body: { lookupTable: { ...codesTable, description: '', tableBody: newBody } },
        },
      }),
    );
    renderApp(PAGE_PATH);
    const list = await openLookupTables(user);
    await user.click(await list.findByRole('radio', { name: 'codes' }));
    await user.click(list.getByRole('button', { name: 'Edit' }));
    const form = within(await screen.findByRole('dialog', { name: 'Edit codes' }));

    // Act
    await user.clear(await form.findByRole('textbox', { name: /Description/ }));
    fireEvent.change(form.getByRole('textbox', { name: 'CSV content' }), {
      target: { value: newBody },
    });
    await user.click(form.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Lookup table codes was updated.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', lookupTableUrl('codes'))).toEqual([
      {
        description: '',
        tableBody: newBody,
        loaded: { description: codesTable.description, tableBody: codesTable.tableBody },
      },
    ]);
  });

  it('should keep the typed content after a change elsewhere, and save it on the second try', async () => {
    // Arrange
    const user = userEvent.setup();
    const typedBody = 'code,label\nc3,three\n';
    const changedTable = {
      ...codesTable,
      description: 'Changed elsewhere',
      tableBody: 'code,label\nc9,nine\n',
    };
    const fetchMock = mockApi(
      pageRoutes(
        changedElsewhere({
          read: `GET ${lookupTableUrl('codes')}`,
          save: `PUT ${lookupTableUrl('codes')}`,
          before: { lookupTable: codesTable },
          after: { lookupTable: changedTable },
          saved: { status: 200, body: { lookupTable: changedTable } },
        }),
      ),
    );
    renderApp(PAGE_PATH);
    const list = await openLookupTables(user);
    await user.click(await list.findByRole('radio', { name: 'codes' }));
    await user.click(list.getByRole('button', { name: 'Edit' }));
    const form = within(await screen.findByRole('dialog', { name: 'Edit codes' }));
    const content = await form.findByRole('textbox', { name: 'CSV content' });

    // Act
    fireEvent.change(content, { target: { value: typedBody } });
    await user.click(form.getByRole('button', { name: 'Save changes' }));
    await form.findByText('The lookup table changed since you opened this page');

    // Assert
    expect(content).toHaveValue(typedBody);
    expect(form.getByRole('textbox', { name: /Description/ })).toHaveValue('Changed elsewhere');
    await user.click(form.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Lookup table codes was updated.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', lookupTableUrl('codes'))[1]).toEqual({
      description: 'Changed elsewhere',
      tableBody: typedBody,
      loaded: { description: 'Changed elsewhere', tableBody: changedTable.tableBody },
    });
  });

  it('should delete a table after the typed confirmation', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(pageRoutes({ [`DELETE ${lookupTableUrl('codes')}`]: { status: 204 } }));
    renderApp(PAGE_PATH);
    const list = await openLookupTables(user);
    await user.click(await list.findByRole('radio', { name: 'codes' }));

    // Act
    await user.click(list.getByRole('button', { name: 'Delete' }));
    const confirm = within(await screen.findByRole('dialog', { name: 'Delete lookup table' }));
    await user.type(confirm.getByRole('textbox'), 'delete');
    await user.click(confirm.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Lookup table codes was deleted.')).toBeInTheDocument();
    expect(await screen.findByRole('dialog', { name: 'Lookup tables' })).toBeInTheDocument();
  });
});
