import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { API, createCluster, createSecret } from './connections-test-data';
import type { RunStatementInput } from './connections-types';

const CLUSTER = createCluster('lc-apg', { httpEndpointEnabled: true });
const STORED_SECRET = createSecret(
  `rds-db-credentials/${CLUSTER.resourceId}/postgres/1795000000000`,
);

function statementRoute(request: { body: unknown }) {
  const { sql } = request.body as RunStatementInput;
  if (sql === 'select 1' || sql === 'select 1 as one') {
    return {
      body: {
        result: {
          columns: [{ name: 'one', typeName: 'int4' }],
          records: [[1]],
          numberOfRecordsUpdated: 0,
          durationMs: 3,
        },
      },
    };
  }
  if (sql.startsWith('create table')) {
    return {
      body: { result: { columns: [], records: null, numberOfRecordsUpdated: 0, durationMs: 4 } },
    };
  }
  return {
    status: 400,
    body: errorBody('DatabaseErrorException', 'ERROR: syntax error at or near "selec"'),
  };
}

describe('Query editor', () => {
  it('should show the console dialog when no database has the Data API enabled', async () => {
    // Arrange
    mockApi({ [API.clusters]: { body: { clusters: [createCluster('lc-plain')] } } });

    // Act
    renderApp('/rds/query-editor');

    // Assert
    const dialog = await screen.findByRole('dialog', {
      name: 'No databases that support query editor',
    });
    expect(
      within(dialog).getByText(
        'To use the query editor for a database, the database must have the Data API enabled.',
      ),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Create database' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Query 1', hidden: true })).toBeInTheDocument();
    expect(screen.getByText("You haven't finished running any queries yet.")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Run', hidden: true })).toBeDisabled();
  });

  it('should store new credentials, connect and run each statement on its own', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [API.clusters]: { body: { clusters: [CLUSTER] } },
      [API.queryEditorSecrets]: { body: { secrets: [] } },
      [`POST ${API.credentials}`]: { status: 201, body: { secret: STORED_SECRET } },
      [`POST ${API.statements}`]: statementRoute,
    });
    renderApp('/rds/query-editor');
    const dialog = await screen.findByRole('dialog', { name: 'Connect to database' });
    await user.type(within(dialog).getByLabelText('Enter database password'), 'secret-pass');

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Connect to database' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    fireEvent.change(screen.getByLabelText('Query Editor Textarea'), {
      target: { value: 'select 1 as one;\n-- a comment\ncreate table t (id int);' },
    });
    await user.click(screen.getByRole('button', { name: 'Run' }));

    // Assert
    expect(await screen.findByText('1 row returned')).toBeInTheDocument();
    expect(await screen.findByText('0 rows affected')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', API.credentials)).toEqual([
      { clusterId: 'lc-apg', username: 'postgres', password: 'secret-pass' },
    ]);
    expect(getRequestBodies(fetchMock, 'POST', API.statements)).toEqual([
      { clusterArn: CLUSTER.arn, secretArn: STORED_SECRET.arn, sql: 'select 1' },
      { clusterArn: CLUSTER.arn, secretArn: STORED_SECRET.arn, sql: 'select 1 as one' },
      { clusterArn: CLUSTER.arn, secretArn: STORED_SECRET.arn, sql: 'create table t (id int)' },
    ]);
    await user.click(screen.getByRole('tab', { name: 'Result set 1' }));
    expect(screen.getByRole('columnheader', { name: 'one' })).toBeInTheDocument();
  });

  it('should reuse stored credentials and stop at the first failing statement', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [API.clusters]: { body: { clusters: [CLUSTER] } },
      [API.queryEditorSecrets]: { body: { secrets: [STORED_SECRET] } },
      [`POST ${API.statements}`]: statementRoute,
    });
    renderApp('/rds/query-editor');
    const dialog = await screen.findByRole('dialog', { name: 'Connect to database' });
    await user.click(within(dialog).getByRole('button', { name: /Database username/ }));
    await user.click(await screen.findByRole('option', { name: /postgres/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Connect to database' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    fireEvent.change(screen.getByLabelText('Query Editor Textarea'), {
      target: { value: 'selec 1; select 1 as one' },
    });

    // Act
    await user.click(screen.getByRole('button', { name: 'Run' }));

    // Assert
    expect(await screen.findByText('ERROR: syntax error at or near "selec"')).toBeInTheDocument();
    expect(screen.getByText('Failed')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', API.credentials)).toHaveLength(0);
    expect(getRequestBodies(fetchMock, 'POST', API.statements)).toEqual([
      { clusterArn: CLUSTER.arn, secretArn: STORED_SECRET.arn, sql: 'select 1' },
      { clusterArn: CLUSTER.arn, secretArn: STORED_SECRET.arn, sql: 'selec 1' },
    ]);
    await user.click(screen.getByRole('tab', { name: 'Recent' }));
    expect(screen.getByRole('heading', { name: /Recent queries/ })).toHaveTextContent('(1)');
  });

  it('should keep the connection error in the dialog', async () => {
    const user = userEvent.setup();
    mockApi({
      [API.clusters]: { body: { clusters: [CLUSTER] } },
      [API.queryEditorSecrets]: { body: { secrets: [] } },
      [`POST ${API.credentials}`]: { status: 201, body: { secret: STORED_SECRET } },
      [`POST ${API.statements}`]: {
        status: 400,
        body: errorBody('DatabaseErrorException', "Access denied for user 'nobody'"),
      },
    });
    renderApp('/rds/query-editor');
    const dialog = await screen.findByRole('dialog', { name: 'Connect to database' });
    await user.type(within(dialog).getByLabelText('Enter database password'), 'x');

    await user.click(within(dialog).getByRole('button', { name: 'Connect to database' }));

    expect(await within(dialog).findByText("Access denied for user 'nobody'")).toBeInTheDocument();
  });
});
