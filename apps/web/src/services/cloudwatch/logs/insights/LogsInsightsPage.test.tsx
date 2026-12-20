import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  getRequestBodies,
  mockApi,
  renderApp,
  type MockApiResponse,
} from '../../../../test/test-utils';
import { createLogGroupSummary, LAMBDA_GROUP_NAME, logsApiUrls } from '../logs-test-data';
import { DEFAULT_QUERY } from './insights-model';
import type { QueryResult, QuerySummary } from './insights-types';

const PAGE_PATH = '/cloudwatch/logs-insights';
const QUERIES_URL = '/api/cloudwatch/logs/queries';
const QUERY_ID = '00000000-0000-4000-8000-000000000006';
const RESULTS_URL = `${QUERIES_URL}/${QUERY_ID}`;
const ONE_HOUR_MS = 60 * 60 * 1000;
const OTHER_GROUP_NAME = '/lc-logs/orders';

const completeResult: QueryResult = {
  id: QUERY_ID,
  status: 'Complete',
  fields: ['@timestamp', '@message', 'level'],
  records: [
    {
      '@timestamp': '2026-12-08 18:07:08.526',
      '@message': '{"level":"ERROR","msg":"boom"}',
      level: 'ERROR',
    },
    { '@timestamp': '2026-12-08 18:07:06.526', '@message': 'plain text line' },
  ],
  statistics: { recordsMatched: 2, recordsScanned: 3, bytesScanned: 91 },
};

function pageRoutes(extraRoutes: Record<string, MockApiResponse | (() => MockApiResponse)> = {}) {
  return {
    [logsApiUrls.logGroups]: {
      body: {
        logGroups: [
          createLogGroupSummary(LAMBDA_GROUP_NAME),
          createLogGroupSummary(OTHER_GROUP_NAME),
        ],
      },
    },
    [`POST ${QUERIES_URL}`]: { status: 201, body: { queryId: QUERY_ID } },
    [RESULTS_URL]: { body: { query: completeResult } },
    ...extraRoutes,
  };
}

async function waitForRunButton(): Promise<HTMLElement> {
  const button = await screen.findByRole('button', { name: 'Run' });
  // Run waits for the log group list, which "All log groups" needs
  await screen.findByText(/Welcome to Log Analytics/);
  return button;
}

describe('LogsInsightsPage', () => {
  it('should open with the default query, the welcome samples and Log Analytics active', async () => {
    // Arrange
    mockApi(pageRoutes());

    // Act
    renderApp(PAGE_PATH);

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: 'Log Analytics' })).toBeVisible();
    // With tab actions, Cloudscape renders each tab as a button that is expanded while active
    expect(screen.getByRole('button', { name: 'Query 1' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(screen.getByLabelText('Query')).toHaveValue(DEFAULT_QUERY);
    expect(
      await screen.findByRole('button', { name: '25 most recently added log events' }),
    ).toBeInTheDocument();
    const sideNavigation = within(screen.getByRole('navigation', { name: 'Service navigation' }));
    expect(sideNavigation.getByRole('link', { name: 'Log Analytics' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(document.title).toBe('Log Analytics | CloudWatch | us-east-1');
  });

  it('should run the query on the log group from the URL and show the records', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(pageRoutes());
    renderApp(`${PAGE_PATH}?logGroup=${encodeURIComponent(LAMBDA_GROUP_NAME)}`);
    const runButton = await waitForRunButton();
    await user.click(screen.getByRole('button', { name: '1h' }));

    // Act
    await user.click(runButton);

    // Assert
    const table = within(await screen.findByRole('table', { name: 'Query results' }));
    expect(await table.findByText('plain text line')).toBeInTheDocument();
    expect(table.getByText('2026-12-08T18:07:08.526Z')).toBeInTheDocument();
    expect(screen.getByText('Showing 2 of 2 records matched')).toBeInTheDocument();
    expect(screen.getByText('3 records (91 B) scanned')).toBeInTheDocument();
    const [body] = getRequestBodies(fetchMock, 'POST', QUERIES_URL) as Array<{
      queryString: string;
      logGroupNames: string[];
      startTime: number;
      endTime: number;
    }>;
    expect(body).toMatchObject({ queryString: DEFAULT_QUERY, logGroupNames: [LAMBDA_GROUP_NAME] });
    expect((body?.endTime ?? 0) - (body?.startTime ?? 0)).toBe(ONE_HOUR_MS);
  });

  it('should show the fields and the pretty-printed message of an expanded record', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(pageRoutes());
    renderApp(PAGE_PATH);
    await user.click(await waitForRunButton());
    const table = within(await screen.findByRole('table', { name: 'Query results' }));

    // Act
    await user.click((await table.findAllByRole('button', { name: 'Expand this record' }))[0]!);

    // Assert
    expect(screen.getByLabelText('Log event')).toHaveTextContent('"msg": "boom"');
    expect(screen.getByLabelText('Fields of this record')).toHaveTextContent('levelERROR');
    expect(screen.getByRole('button', { name: /Discovered fields \(3\)/ })).toBeInTheDocument();
  });

  it('should run every log group with Ctrl+Enter and poll until the query completes', async () => {
    // Arrange
    let resultCalls = 0;
    const fetchMock = mockApi(
      pageRoutes({
        [RESULTS_URL]: () => {
          resultCalls += 1;
          return resultCalls === 1
            ? { body: { query: { ...completeResult, status: 'Running', records: [], fields: [] } } }
            : { body: { query: completeResult } };
        },
      }),
    );
    renderApp(PAGE_PATH);
    await waitForRunButton();

    // Act
    fireEvent.keyDown(screen.getByLabelText('Query'), { key: 'Enter', ctrlKey: true });

    // Assert
    expect(await screen.findByText('Running query')).toBeInTheDocument();
    expect(await screen.findByText('plain text line')).toBeInTheDocument();
    expect(resultCalls).toBeGreaterThanOrEqual(2);
    expect(getRequestBodies(fetchMock, 'POST', QUERIES_URL)).toEqual([
      expect.objectContaining({ logGroupNames: [LAMBDA_GROUP_NAME, OTHER_GROUP_NAME] }),
    ]);
  });

  it('should show the emulator message without its request details for a malformed query', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(
      pageRoutes({
        [`POST ${QUERIES_URL}`]: {
          status: 400,
          body: errorBody(
            'MalformedQueryException',
            'unexpected symbol found <EOF> at line 1 and position 94 (Service: AWSLogs; Status Code: 400; Request ID: abc; Proxy: null)',
          ),
        },
      }),
    );
    renderApp(PAGE_PATH);
    const runButton = await waitForRunButton();
    fireEvent.change(screen.getByLabelText('Query'), { target: { value: 'fields @message | |' } });

    // Act
    await user.click(runButton);

    // Assert
    expect(
      await screen.findByText('unexpected symbol found <EOF> at line 1 and position 94'),
    ).toBeInTheDocument();
  });

  it('should show why a query failed when it ends without results', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(
      pageRoutes({ [RESULTS_URL]: { body: { query: { ...completeResult, status: 'Timeout' } } } }),
    );
    renderApp(PAGE_PATH);

    // Act
    await user.click(await waitForRunButton());

    // Assert
    expect(await screen.findByText('The query timed out.')).toBeInTheDocument();
  });

  it('should put a sample query into the editor', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(pageRoutes());
    renderApp(PAGE_PATH);

    // Act
    await user.click(
      await screen.findByRole('button', { name: 'List of log events that are not exceptions' }),
    );

    // Assert
    expect(screen.getByLabelText('Query')).toHaveValue(
      'fields @timestamp, @message\n| filter @message not like /Exception/\n| sort @timestamp desc\n| limit 20',
    );
  });

  it('should open a query from Query history with its log group in the filter', async () => {
    // Arrange
    const user = userEvent.setup();
    const history: QuerySummary[] = [
      {
        id: QUERY_ID,
        queryString: `SOURCE "${OTHER_GROUP_NAME}" START=1796749629000 END=1796753289999 | stats count(*)`,
        status: 'Complete',
        createTime: '2026-12-08T18:07:10.000Z',
        logGroupName: OTHER_GROUP_NAME,
      },
    ];
    mockApi(pageRoutes({ [QUERIES_URL]: { body: { queries: history } } }));
    renderApp(PAGE_PATH);
    await user.click(await screen.findByRole('button', { name: 'Query history' }));
    const dialog = await screen.findByRole('dialog', { name: 'Query history' });

    // Act
    await user.click(await within(dialog).findByRole('radio', { name: 'stats count(*)' }));
    await user.click(within(dialog).getByRole('button', { name: 'Open in editor' }));

    // Assert
    expect(screen.getByLabelText('Query')).toHaveValue('stats count(*)');
    expect(screen.getByText(OTHER_GROUP_NAME)).toBeInTheDocument();
  });

  it('should show a query over several log groups without its prefix, naming each group', async () => {
    // Arrange: DescribeQueries names no single log group for such a query
    const user = userEvent.setup();
    const history: QuerySummary[] = [
      {
        id: QUERY_ID,
        queryString: `SOURCE "/aws/lambda/one", "/lc/two" START=1796749629000 END=1796753289999 | stats count(*)`,
        status: 'Complete',
        createTime: '2026-12-08T18:07:10.000Z',
        logGroupName: null,
      },
    ];
    mockApi(pageRoutes({ [QUERIES_URL]: { body: { queries: history } } }));
    renderApp(PAGE_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Query history' }));

    // Assert
    const dialog = await screen.findByRole('dialog', { name: 'Query history' });
    const row = await within(dialog).findByRole('row', { name: /stats count/ });
    expect(within(row).getByText('stats count(*)')).toBeInTheDocument();
    expect(within(row).getByText('/aws/lambda/one, /lc/two')).toBeInTheDocument();
    expect(within(dialog).queryByText(/START=/)).not.toBeInTheDocument();
  });

  it('should add a query tab and close it again', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(pageRoutes());
    renderApp(PAGE_PATH);
    await user.click(await screen.findByRole('button', { name: 'New tab' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Query' }));
    expect(screen.getByRole('button', { name: 'Query 2' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Tab actions for Query 2' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Close' }));

    // Assert
    expect(screen.queryByRole('button', { name: 'Query 2' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Query 1' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  });

  it('should cancel a running query', async () => {
    // Arrange
    const user = userEvent.setup();
    let status: QueryResult['status'] = 'Running';
    const fetchMock = mockApi(
      pageRoutes({
        [RESULTS_URL]: () => ({
          body: { query: { ...completeResult, status, records: [], statistics: null } },
        }),
        [`POST ${RESULTS_URL}/stop`]: () => {
          status = 'Cancelled';
          return { status: 204 };
        },
      }),
    );
    renderApp(PAGE_PATH);
    await user.click(await waitForRunButton());

    // Act
    await user.click(await screen.findByRole('button', { name: 'Cancel' }));

    // Assert
    expect(await screen.findByText('The query was cancelled.')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      `${RESULTS_URL}/stop`,
      expect.objectContaining({ method: 'POST' }),
    );
    expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument();
  });
});
