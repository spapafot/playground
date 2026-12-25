import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { changedElsewhere } from '../../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { cloudwatchApiUrls } from '../../cloudwatch-test-data';

const QUERIES_URL = '/api/cloudwatch/metric-queries';
const PAGE_PATH = '/cloudwatch/metrics/query-studio';
const NAMESPACE = 'lc-shop';
const POINTS = [
  { timestamp: '2026-12-18T08:00:00.000Z', value: 110 },
  { timestamp: '2026-12-18T08:05:00.000Z', value: 112 },
];

const metrics = [
  { namespace: NAMESPACE, metricName: 'Latency', dimensions: [{ name: 'Api', value: 'orders' }] },
  { namespace: NAMESPACE, metricName: 'Latency', dimensions: [{ name: 'Api', value: 'users' }] },
];

const STORED_SQL = `SELECT MAX(Latency) FROM "${NAMESPACE}"`;

const savedSql = {
  id: 'q-1',
  path: 'team/latency',
  type: 'SQL',
  updatedAt: '2026-12-18T08:00:00.000Z',
};
const savedPromql = { id: 'q-2', path: 'team/prom', type: 'PROMQL', updatedAt: null };

function definition(path = savedSql.path) {
  return {
    ...savedSql,
    path,
    arn: 'arn:aws:cloudwatch:us-east-1:000000000000:metric-data-query-definition/q-1',
    expression: STORED_SQL,
    createdAt: '2026-12-18T08:00:00.000Z',
  };
}

function baseRoutes(queries: object[] = []) {
  return {
    [cloudwatchApiUrls.metrics]: { body: { metrics } },
    [QUERIES_URL]: { body: { queries } },
    [`POST ${cloudwatchApiUrls.metricData}`]: {
      body: {
        results: [
          { id: 'query', label: 'Latency orders', points: POINTS },
          { id: 'query_2', label: 'Latency users', points: [] },
        ],
      },
    },
  };
}

async function chooseOption(
  user: ReturnType<typeof userEvent.setup>,
  label: RegExp,
  option: string,
) {
  await user.click(screen.getByRole('button', { name: label }));
  await user.click(await screen.findByRole('option', { name: option }));
}

describe('QueryStudioPage', () => {
  it('should build a Metrics Insights query, run it and list the series', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(baseRoutes());
    renderApp(PAGE_PATH);
    await screen.findByRole('heading', { level: 1, name: 'Query Studio' });

    // Act
    await user.click(screen.getByRole('button', { name: 'Run' }));
    const missing = [screen.getByText('Choose a namespace.'), screen.getByText('Choose a metric.')];
    await chooseOption(user, /^Namespace/, NAMESPACE);
    await chooseOption(user, /^Metric name/, 'Latency');
    await user.click(screen.getByRole('button', { name: /^Group by/ }));
    await user.click(await screen.findByRole('option', { name: 'Api' }));
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Run' }));

    // Assert
    expect(missing).toHaveLength(2);
    const sql = `SELECT AVG(Latency) FROM "${NAMESPACE}" GROUP BY Api`;
    expect(screen.getByText(sql)).toBeInTheDocument();
    const results = await screen.findByRole('table', { name: /Results/ });
    expect(within(results).getByText('Latency orders')).toBeInTheDocument();
    expect(within(results).getAllByText('112')).toHaveLength(2);
    const [body] = getRequestBodies(fetchMock, 'POST', cloudwatchApiUrls.metricData) as [
      { queries: unknown[] },
    ];
    expect(body.queries).toEqual([{ id: 'query', expression: sql, period: 60 }]);
  });

  it('should show why the emulator refused an SQL query', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      ...baseRoutes(),
      [`POST ${cloudwatchApiUrls.metricData}`]: {
        status: 400,
        body: errorBody('ValidationException', "Error in expression 'query': Invalid syntax"),
      },
    });
    renderApp(PAGE_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Editor' }));
    await user.click(screen.getByRole('button', { name: 'Run' }));
    const emptyError = screen.getByText('Enter a query.');
    fireEvent.change(screen.getByLabelText('SQL query'), { target: { value: 'SELEC bad' } });
    await user.click(screen.getByRole('button', { name: 'Run' }));

    // Assert
    expect(emptyError).toBeDefined();
    expect(await screen.findByText('The query could not be run')).toBeVisible();
    expect(screen.getAllByText("Error in expression 'query': Invalid syntax")[0]).toBeVisible();
  });

  it('should save a new query in a folder and refuse a taken name', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...baseRoutes([savedSql]),
      [`POST ${QUERIES_URL}`]: { status: 201, body: { query: definition('team/errors') } },
    });
    renderApp(PAGE_PATH);
    await user.click(await screen.findByRole('button', { name: 'Editor' }));
    fireEvent.change(screen.getByLabelText('SQL query'), {
      target: { value: `SELECT MAX(Latency) FROM "${NAMESPACE}"` },
    });

    // Act
    await user.click(screen.getByRole('button', { name: 'Save' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox', { name: 'Query name' }), 'team/latency');
    await user.click(within(dialog).getByRole('button', { name: 'Save query' }));
    const takenError = within(dialog).getByText('A saved query with this name already exists.');
    const nameField = within(dialog).getByRole('textbox', { name: 'Query name' });
    await user.clear(nameField);
    await user.type(nameField, 'team/errors');
    await user.click(within(dialog).getByRole('button', { name: 'Save query' }));

    // Assert
    expect(takenError).toBeDefined();
    expect(await screen.findByText('Query team/errors was saved.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', QUERIES_URL)).toEqual([
      { path: 'team/errors', expression: `SELECT MAX(Latency) FROM "${NAMESPACE}"`, type: 'SQL' },
    ]);
  });

  it('should open a saved SQL query, run it and leave PromQL queries out', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...baseRoutes([savedSql, savedPromql]),
      [`${QUERIES_URL}/q-1`]: { body: { query: definition() } },
    });
    renderApp(PAGE_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Open team/latency' }));

    // Assert
    expect(
      await screen.findByDisplayValue(`SELECT MAX(Latency) FROM "${NAMESPACE}"`),
    ).toBeVisible();
    expect(screen.getByText('Saved query: team/latency')).toBeVisible();
    expect(screen.queryByText('team/prom')).not.toBeInTheDocument();
    await screen.findByRole('table', { name: /Results/ });
    const [body] = getRequestBodies(fetchMock, 'POST', cloudwatchApiUrls.metricData) as [
      { queries: { expression: string }[] },
    ];
    expect(body.queries[0]?.expression).toBe(`SELECT MAX(Latency) FROM "${NAMESPACE}"`);
  });

  it('should save the edited expression with the one it was opened with', async () => {
    // Arrange
    const user = userEvent.setup();
    const editedSql = `SELECT MIN(Latency) FROM "${NAMESPACE}"`;
    const fetchMock = mockApi({
      ...baseRoutes([savedSql]),
      [`${QUERIES_URL}/q-1`]: { body: { query: definition() } },
      [`PUT ${QUERIES_URL}/q-1`]: { body: { query: definition() } },
    });
    renderApp(PAGE_PATH);
    await user.click(await screen.findByRole('button', { name: 'Open team/latency' }));
    const editor = await screen.findByDisplayValue(STORED_SQL);

    // Act: the first save has nothing to send
    await user.click(screen.getByRole('button', { name: 'Save' }));
    fireEvent.change(editor, { target: { value: editedSql } });
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText('Query team/latency was saved.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${QUERIES_URL}/q-1`)).toEqual([
      {
        path: 'team/latency',
        expression: editedSql,
        type: 'SQL',
        loaded: { path: 'team/latency', expression: STORED_SQL, type: 'SQL' },
      },
    ]);
  });

  it('should show a change made elsewhere and save over it on purpose', async () => {
    // Arrange
    const user = userEvent.setup();
    const typedSql = `SELECT MIN(Latency) FROM "${NAMESPACE}"`;
    const elsewhereSql = `SELECT SUM(Latency) FROM "${NAMESPACE}"`;
    const fetchMock = mockApi({
      ...baseRoutes([savedSql]),
      ...changedElsewhere({
        read: `${QUERIES_URL}/q-1`,
        save: `PUT ${QUERIES_URL}/q-1`,
        before: { query: definition() },
        after: { query: { ...definition(), expression: elsewhereSql } },
        saved: { status: 200, body: { query: definition() } },
      }),
    });
    renderApp(PAGE_PATH);
    await user.click(await screen.findByRole('button', { name: 'Open team/latency' }));
    const editor = await screen.findByDisplayValue(STORED_SQL);
    fireEvent.change(editor, { target: { value: typedSql } });

    // Act
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('The query changed since you opened this page')).toBeVisible();
    expect(editor).toHaveValue(typedSql);
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText('Query team/latency was saved.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${QUERIES_URL}/q-1`)[1]).toMatchObject({
      expression: typedSql,
      loaded: { expression: elsewhereSql },
    });
    expect(
      screen.queryByText('The query changed since you opened this page'),
    ).not.toBeInTheDocument();
  });

  it('should show why a rename failed in the dialog', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      ...baseRoutes([savedSql]),
      [`${QUERIES_URL}/q-1`]: {
        status: 404,
        body: errorBody('NOT_FOUND', 'The saved query q-1 does not exist.'),
      },
    });
    renderApp(PAGE_PATH);
    await user.click(await screen.findByRole('radio', { name: 'Select team/latency' }));
    await user.click(screen.getByRole('button', { name: 'Rename' }));
    const dialog = within(await screen.findByRole('dialog'));

    // Act
    await user.type(dialog.getByRole('textbox', { name: 'Query name' }), '-p99');
    await user.click(dialog.getByRole('button', { name: 'Rename' }));

    // Assert
    expect(await dialog.findByRole('alert')).toHaveTextContent(
      'The saved query q-1 does not exist.',
    );
  });

  it('should rename and delete a saved query', async () => {
    // Arrange
    const user = userEvent.setup();
    let queries = [savedSql];
    const fetchMock = mockApi({
      ...baseRoutes(),
      [QUERIES_URL]: () => ({ body: { queries } }),
      [`${QUERIES_URL}/q-1`]: { body: { query: definition() } },
      [`PUT ${QUERIES_URL}/q-1`]: { body: { query: definition('team/p99') } },
      [`DELETE ${QUERIES_URL}/q-1`]: () => {
        queries = [];
        return { status: 204 };
      },
    });
    renderApp(PAGE_PATH);

    // Act
    await user.click(await screen.findByRole('radio', { name: 'Select team/latency' }));
    await user.click(screen.getByRole('button', { name: 'Rename' }));
    const renameDialog = await screen.findByRole('dialog');
    const nameField = within(renameDialog).getByRole('textbox', { name: 'Query name' });
    await user.clear(nameField);
    await user.type(nameField, 'team/p99');
    await user.click(within(renameDialog).getByRole('button', { name: 'Rename' }));
    await screen.findByText('Query team/latency was renamed to team/p99.');
    await user.click(screen.getByRole('radio', { name: 'Select team/latency' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const deleteDialog = await screen.findByRole('dialog');
    await user.type(within(deleteDialog).getByRole('textbox'), 'delete');
    await user.click(within(deleteDialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(getRequestBodies(fetchMock, 'PUT', `${QUERIES_URL}/q-1`)).toEqual([
      {
        path: 'team/p99',
        expression: STORED_SQL,
        type: 'SQL',
        loaded: { path: 'team/latency', expression: STORED_SQL, type: 'SQL' },
      },
    ]);
    expect(await screen.findByText('Saved query team/latency was deleted.')).toBeVisible();
    expect(await screen.findByText('No saved queries')).toBeVisible();
  });

  it('should render the empty builder without list key warnings', async () => {
    // Arrange
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mockApi(baseRoutes());

    // Act
    renderApp(PAGE_PATH);
    await screen.findByRole('heading', { level: 1, name: 'Query Studio' });

    // Assert
    const keyWarnings = consoleError.mock.calls.filter((call) =>
      String(call[0]).includes('unique "key" prop'),
    );
    consoleError.mockRestore();
    expect(keyWarnings).toEqual([]);
  });
});
