import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, mockApi, renderApp } from '../../../../test/test-utils';
import { EVENTS_PAGE_SIZE } from '../logs-queries';
import {
  createFilteredEvent,
  createLogEvent,
  LAMBDA_GROUP_NAME,
  LAMBDA_STREAM_NAME,
  logsApiUrls,
} from '../logs-test-data';

const STREAM_PATH =
  `/cloudwatch/log-groups/${encodeURIComponent(LAMBDA_GROUP_NAME)}` +
  `/streams/${encodeURIComponent(LAMBDA_STREAM_NAME)}`;

const startEvent = createLogEvent(
  '2026-11-14T14:50:45.440Z',
  'START RequestId: 1 Version: $LATEST',
);
const jsonEvent = createLogEvent(
  '2026-11-14T14:50:46.861Z',
  '{"level":"ERROR","message":"boom","code":42}',
);

function eventsPage(
  events: ReturnType<typeof createLogEvent>[],
  tokens = { forward: 'f/1', backward: 'b/1' },
) {
  return { events, nextForwardToken: tokens.forward, nextBackwardToken: tokens.backward };
}

describe('LogStreamEventsPage', () => {
  it('should show the newest events with UTC timestamps and the notices around them', async () => {
    // Arrange
    mockApi({
      [logsApiUrls.streamEvents(LAMBDA_GROUP_NAME, LAMBDA_STREAM_NAME)]: {
        body: eventsPage([startEvent, jsonEvent]),
      },
    });

    // Act
    renderApp(STREAM_PATH);

    // Assert
    expect(await screen.findByText('2026-11-14T14:50:45.440Z')).toBeInTheDocument();
    expect(screen.getByText('START RequestId: 1 Version: $LATEST')).toBeInTheDocument();
    expect(screen.getByText(/No older events at this moment/)).toBeInTheDocument();
    expect(screen.getByText(/No newer events at this moment/)).toBeInTheDocument();
    expect(screen.getByText('2 events loaded')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Log events' })).toBeVisible();
  });

  it('should pretty-print a JSON message when its row is expanded', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [logsApiUrls.streamEvents(LAMBDA_GROUP_NAME, LAMBDA_STREAM_NAME)]: {
        body: eventsPage([jsonEvent]),
      },
    });
    renderApp(STREAM_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Expand this log event' }));

    // Assert
    const detail = await screen.findByLabelText('Log event', { selector: 'pre' });
    expect(detail.textContent).toBe(
      '{\n  "level": "ERROR",\n  "message": "boom",\n  "code": 42\n}',
    );
    expect(screen.getByRole('button', { name: 'Collapse this log event' })).toBeInTheDocument();
  });

  it('should offer older events when the newest page was full and load them in front', async () => {
    // Arrange
    const user = userEvent.setup();
    const fullPage = Array.from({ length: EVENTS_PAGE_SIZE }, (_, index) =>
      createLogEvent(
        new Date(Date.UTC(2026, 10, 14, 15, 0, index)).toISOString(),
        `event ${index}`,
      ),
    );
    mockApi({
      [logsApiUrls.streamEvents(LAMBDA_GROUP_NAME, LAMBDA_STREAM_NAME)]: {
        body: eventsPage(fullPage, { forward: 'f/1', backward: 'b/older' }),
      },
      [logsApiUrls.streamEvents(LAMBDA_GROUP_NAME, LAMBDA_STREAM_NAME, 'b/older')]: {
        body: eventsPage([startEvent], { forward: 'f/0', backward: 'b/0' }),
      },
    });
    renderApp(STREAM_PATH);
    expect(await screen.findByText(/There are older events to load/)).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('link', { name: 'Load more.' }));

    // Assert
    expect(await screen.findByText(startEvent.message)).toBeInTheDocument();
    expect(screen.getByText(/No older events at this moment/)).toBeInTheDocument();
    expect(screen.getByText(`${EVENTS_PAGE_SIZE + 1} events loaded`)).toBeInTheDocument();
  });

  it('should add events written since when Resume is chosen', async () => {
    // Arrange
    const user = userEvent.setup();
    const newEvent = createLogEvent('2026-11-14T14:57:19.086Z', 'INFO: Shutting down');
    mockApi({
      [logsApiUrls.streamEvents(LAMBDA_GROUP_NAME, LAMBDA_STREAM_NAME)]: {
        body: eventsPage([startEvent], { forward: 'f/next', backward: 'b/1' }),
      },
      [logsApiUrls.streamEvents(LAMBDA_GROUP_NAME, LAMBDA_STREAM_NAME, 'f/next')]: {
        body: eventsPage([newEvent], { forward: 'f/next2', backward: 'b/2' }),
      },
    });
    renderApp(STREAM_PATH);

    // Act
    await user.click(await screen.findByRole('link', { name: 'Resume' }));

    // Assert
    expect(await screen.findByText('INFO: Shutting down')).toBeInTheDocument();
    expect(screen.getByText('2 events loaded')).toBeInTheDocument();
  });

  it('should search the stream with the filter pattern when Enter is pressed', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [logsApiUrls.streamEvents(LAMBDA_GROUP_NAME, LAMBDA_STREAM_NAME)]: {
        body: eventsPage([startEvent, jsonEvent]),
      },
      [logsApiUrls.filteredEvents(LAMBDA_GROUP_NAME, {
        filterPattern: 'ERROR',
        logStreamNames: [LAMBDA_STREAM_NAME],
      })]: {
        body: {
          events: [
            createFilteredEvent(
              'event-1',
              LAMBDA_STREAM_NAME,
              jsonEvent.timestamp,
              jsonEvent.message,
            ),
          ],
          nextToken: null,
        },
      },
    });
    renderApp(STREAM_PATH);
    await screen.findByText(startEvent.message);

    // Act
    await user.type(screen.getByRole('searchbox', { name: 'Filter events' }), 'ERROR{Enter}');

    // Assert
    expect(await screen.findByText('1 event loaded')).toBeInTheDocument();
    expect(screen.queryByText(startEvent.message)).not.toBeInTheDocument();
    expect(screen.queryByText(/No older events/)).not.toBeInTheDocument();
  });

  it('should show local times after "Local timezone" is chosen', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [logsApiUrls.streamEvents(LAMBDA_GROUP_NAME, LAMBDA_STREAM_NAME)]: {
        body: eventsPage([startEvent]),
      },
    });
    renderApp(STREAM_PATH);
    await screen.findByText('2026-11-14T14:50:45.440Z');

    // Act
    await user.click(screen.getByRole('button', { name: /Time zone/ }));
    await user.click(await screen.findByRole('option', { name: 'Local timezone' }));

    // Assert
    const table = screen.getByRole('table', { name: 'Log events' });
    expect(within(table).getByText(/^2026-11-14T\d{2}:50:45\.440[+-]\d{2}:\d{2}$/)).toBeVisible();
  });

  it('should say when the stream does not exist', async () => {
    mockApi({
      [logsApiUrls.streamEvents(LAMBDA_GROUP_NAME, LAMBDA_STREAM_NAME)]: {
        status: 404,
        body: errorBody('ResourceNotFoundException', 'The specified log stream does not exist.'),
      },
    });

    renderApp(STREAM_PATH);

    expect(await screen.findByText('Log stream not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: `Go to ${LAMBDA_GROUP_NAME}` })).toHaveAttribute(
      'href',
      `/cloudwatch/log-groups/${encodeURIComponent(LAMBDA_GROUP_NAME)}`,
    );
  });
});
