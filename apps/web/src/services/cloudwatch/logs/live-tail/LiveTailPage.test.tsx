import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { mockApi, renderApp } from '../../../../test/test-utils';
import { filterLogEventsApiUrl } from '../logs-api';
import {
  createFilteredEvent,
  createLogGroupSummary,
  LAMBDA_GROUP_NAME,
  LAMBDA_STREAM_NAME,
  logsApiUrls,
} from '../logs-test-data';
import { LIVE_TAIL_PAGE_SIZE, SESSION_START_SLACK_MS } from './live-tail-model';

const PAGE_PATH = '/cloudwatch/logs-insights/live-tail';
const NOW = Date.parse('2026-12-18T10:00:00.000Z');

const errorEvent = createFilteredEvent(
  'event-1',
  LAMBDA_STREAM_NAME,
  '2026-12-18T09:59:59.000Z',
  'ERROR order 42 failed: timeout',
);

function tailUrl(options: { logStreamNames?: string[]; filterPattern?: string } = {}): string {
  return `/api${filterLogEventsApiUrl(LAMBDA_GROUP_NAME, {
    startTime: NOW - SESSION_START_SLACK_MS,
    limit: LIVE_TAIL_PAGE_SIZE,
    ...options,
  })}`;
}

function pageRoutes(extraRoutes = {}) {
  return {
    [logsApiUrls.logGroups]: { body: { logGroups: [createLogGroupSummary(LAMBDA_GROUP_NAME)] } },
    ...extraRoutes,
  };
}

beforeEach(() => {
  // Only the clock is fixed, so the session start (and the polled URL) is known
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('LiveTailPage', () => {
  it('should start at once with the filters from the address and show arriving events', async () => {
    // Arrange
    mockApi(
      pageRoutes({
        [tailUrl({ logStreamNames: [LAMBDA_STREAM_NAME], filterPattern: 'ERROR' })]: {
          body: { events: [errorEvent], nextToken: null },
        },
      }),
    );

    // Act
    renderApp(
      `${PAGE_PATH}?logGroup=${encodeURIComponent(LAMBDA_GROUP_NAME)}` +
        `&logStream=${encodeURIComponent(LAMBDA_STREAM_NAME)}&filterPattern=ERROR`,
    );

    // Assert
    expect(await screen.findByText(errorEvent.message)).toBeInTheDocument();
    expect(screen.getByText('Tailing since 2026-12-18T10:00:00.000Z')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Live tail' })).toBeVisible();
    expect(document.title).toBe('Live tail | CloudWatch | us-east-1');
    expect(screen.getByRole('button', { name: 'Stop' })).toBeInTheDocument();
  });

  it('should highlight the terms in the messages', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(pageRoutes({ [tailUrl()]: { body: { events: [errorEvent], nextToken: null } } }));
    renderApp(`${PAGE_PATH}?logGroup=${encodeURIComponent(LAMBDA_GROUP_NAME)}`);
    await screen.findByText(errorEvent.message);

    // Act
    await user.type(screen.getByRole('textbox', { name: /Highlight terms/ }), 'timeout, order');

    // Assert
    const table = within(screen.getByRole('table', { name: 'Live tail events' }));
    const marks = table.getAllByText((_content, element) => element?.tagName === 'MARK');
    expect(marks.map((mark) => mark.textContent)).toEqual(['order', 'timeout']);
  });

  it('should ask for a log group before starting', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(pageRoutes());
    renderApp(PAGE_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Start' }));

    // Assert
    expect(screen.getByText('Choose at least one log group.')).toBeInTheDocument();
    expect(screen.getByText('Not started')).toBeInTheDocument();
  });

  it('should stop the session and free the filters', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(pageRoutes({ [tailUrl()]: { body: { events: [], nextToken: null } } }));
    renderApp(`${PAGE_PATH}?logGroup=${encodeURIComponent(LAMBDA_GROUP_NAME)}`);
    await screen.findByText('Waiting for new log events.');

    // Act
    await user.click(screen.getByRole('button', { name: 'Stop' }));

    // Assert
    expect(screen.getByText('Stopped')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /Filter pattern/ })).toBeEnabled();
  });
});
