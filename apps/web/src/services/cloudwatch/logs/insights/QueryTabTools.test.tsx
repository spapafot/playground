import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { createLogGroupSummary, LAMBDA_GROUP_NAME, logsApiUrls } from '../logs-test-data';
import { DEFAULT_QUERY, SAMPLE_QUERIES } from './insights-model';
import type { QueryResult } from './insights-types';

const PAGE_PATH = '/cloudwatch/logs-insights';
const QUERIES_URL = '/api/cloudwatch/logs/queries';
const QUERY_ID = '00000000-0000-4000-8000-000000000009';
const RESULTS_URL = `${QUERIES_URL}/${QUERY_ID}`;
const TOP_N_QUERY = [
  'filter ispresent(level)',
  '| stats count(*) as events by level',
  '| sort events desc',
  '| limit 5',
].join('\n');

const topNResult: QueryResult = {
  id: QUERY_ID,
  status: 'Complete',
  fields: ['level', 'events'],
  records: [
    { level: 'INFO', events: '7' },
    { level: 'ERROR', events: '2' },
  ],
  statistics: { recordsMatched: 9, recordsScanned: 9, bytesScanned: 400 },
};

function pageRoutes() {
  return {
    [logsApiUrls.logGroups]: { body: { logGroups: [createLogGroupSummary(LAMBDA_GROUP_NAME)] } },
    [`POST ${QUERIES_URL}`]: { status: 201, body: { queryId: QUERY_ID } },
    [RESULTS_URL]: { body: { query: topNResult } },
  };
}

describe('Query editor Undo and Redo', () => {
  it('should take back a sample query and typing, and redo them', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(pageRoutes());
    renderApp(PAGE_PATH);
    const sample = SAMPLE_QUERIES[0];
    await user.click(await screen.findByRole('button', { name: sample?.title ?? '' }));
    fireEvent.change(screen.getByLabelText('Query'), { target: { value: 'fields @message' } });
    const editor = screen.getByLabelText('Query');

    // Act
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    const afterFirstUndo = (editor as HTMLTextAreaElement).value;
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    const afterSecondUndo = (editor as HTMLTextAreaElement).value;
    await user.click(screen.getByRole('button', { name: 'Redo' }));

    // Assert
    expect(afterFirstUndo).toBe(sample?.query);
    expect(afterSecondUndo).toBe(DEFAULT_QUERY);
    expect(editor).toHaveValue(sample?.query);
    expect(screen.getByRole('button', { name: 'Undo' })).toBeEnabled();
  });

  it('should start with nothing to undo or redo', async () => {
    // Arrange
    mockApi(pageRoutes());

    // Act
    renderApp(PAGE_PATH);

    // Assert
    expect(await screen.findByRole('button', { name: 'Undo' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Redo' })).toBeDisabled();
  });
});

describe('Top N tabs', () => {
  async function openTopNTab(user: ReturnType<typeof userEvent.setup>) {
    await screen.findByText(/Welcome to Log Analytics/);
    await user.click(screen.getByRole('button', { name: 'New tab' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Top N' }));
    return within(screen.getByRole('tabpanel', { name: 'Top N 2' }));
  }

  it('should rank the values of a field and draw them', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(pageRoutes());
    renderApp(PAGE_PATH);
    const panel = await openTopNTab(user);
    const field = panel.getByRole('textbox', { name: 'Contributor field' });

    // Act
    await user.clear(field);
    await user.type(field, 'level');
    const limit = panel.getByRole('spinbutton', { name: 'Number of contributors' });
    await user.clear(limit);
    await user.type(limit, '5');
    await user.click(panel.getByRole('button', { name: 'Run' }));

    // Assert
    expect(screen.getByRole('button', { name: 'Top N 2' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(await panel.findByRole('tab', { name: 'Visualization' })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', QUERIES_URL)).toEqual([
      expect.objectContaining({ queryString: TOP_N_QUERY, logGroupNames: [LAMBDA_GROUP_NAME] }),
    ]);
  });

  it('should check the settings before running', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(pageRoutes());
    renderApp(PAGE_PATH);
    const panel = await openTopNTab(user);

    // Act
    await user.clear(panel.getByRole('textbox', { name: 'Contributor field' }));
    await user.click(panel.getByRole('button', { name: 'Run' }));

    // Assert
    expect(panel.getByText('Enter a field name.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', QUERIES_URL)).toEqual([]);
  });

  it('should open the ranking query in a new query tab', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(pageRoutes());
    renderApp(PAGE_PATH);
    const panel = await openTopNTab(user);

    // Act
    await user.click(panel.getByRole('button', { name: 'Open as query' }));

    // Assert
    expect(screen.getByRole('button', { name: 'Query 3' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    const queryPanel = within(screen.getByRole('tabpanel', { name: 'Query 3' }));
    expect(queryPanel.getByLabelText('Query')).toHaveValue(
      [
        'filter ispresent(@logStream)',
        '| stats count(*) as events by @logStream',
        '| sort events desc',
        '| limit 10',
      ].join('\n'),
    );
  });
});
