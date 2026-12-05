import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { mockApi, renderApp } from '../../../../test/test-utils';
import {
  createFilteredEvent,
  LAMBDA_GROUP_NAME,
  LAMBDA_STREAM_NAME,
  logsApiUrls,
} from '../logs-test-data';

const SEARCH_PATH = `/cloudwatch/log-groups/${encodeURIComponent(LAMBDA_GROUP_NAME)}/events`;

const reportEvent = createFilteredEvent(
  'event-1',
  LAMBDA_STREAM_NAME,
  '2026-09-21T11:18:49.300Z',
  'REPORT RequestId: 1 Duration: 4.67 ms',
);
const secondReport = createFilteredEvent(
  'event-2',
  'other-stream',
  '2026-09-21T11:19:29.265Z',
  'REPORT RequestId: 2 Duration: 2.81 ms',
);

describe('SearchLogGroupPage', () => {
  it('should search with the pattern from the address and link each event to its stream', async () => {
    // Arrange
    mockApi({
      [logsApiUrls.filteredEvents(LAMBDA_GROUP_NAME, { filterPattern: 'REPORT' })]: {
        body: { events: [reportEvent], nextToken: null },
      },
    });

    // Act
    renderApp(`${SEARCH_PATH}?filterPattern=REPORT`);

    // Assert
    expect(await screen.findByText(reportEvent.message)).toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: 'Filter events' })).toHaveValue('REPORT');
    expect(screen.getByRole('columnheader', { name: 'Log stream name' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: LAMBDA_STREAM_NAME })).toHaveAttribute(
      'href',
      `/cloudwatch/log-groups/${encodeURIComponent(LAMBDA_GROUP_NAME)}/streams/${encodeURIComponent(
        LAMBDA_STREAM_NAME,
      )}`,
    );
    expect(screen.getByText('1 event loaded')).toBeInTheDocument();
  });

  it('should load the next page from "Load more." until there are no more', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [logsApiUrls.filteredEvents(LAMBDA_GROUP_NAME, {})]: {
        body: { events: [reportEvent], nextToken: 'page-2' },
      },
      [logsApiUrls.filteredEvents(LAMBDA_GROUP_NAME, { nextToken: 'page-2' })]: {
        body: { events: [secondReport], nextToken: null },
      },
    });
    renderApp(SEARCH_PATH);

    // Act
    await user.click(await screen.findByRole('link', { name: 'Load more.' }));

    // Assert
    expect(await screen.findByText(secondReport.message)).toBeInTheDocument();
    expect(screen.getByText('2 events loaded')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Load more.' })).not.toBeInTheDocument();
  });

  it('should show that nothing matched the pattern', async () => {
    mockApi({
      [logsApiUrls.filteredEvents(LAMBDA_GROUP_NAME, { filterPattern: 'nothing' })]: {
        body: { events: [], nextToken: null },
      },
    });

    renderApp(`${SEARCH_PATH}?filterPattern=nothing`);

    expect(await screen.findByText('No events found')).toBeInTheDocument();
  });
});
