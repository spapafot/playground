import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { mockApi, renderApp } from '../../../../test/test-utils';
import {
  createFilteredEvent,
  createLogEvent,
  LAMBDA_GROUP_NAME,
  LAMBDA_STREAM_NAME,
  logsApiUrls,
} from '../logs-test-data';

const GROUP_PATH = `/cloudwatch/log-groups/${encodeURIComponent(LAMBDA_GROUP_NAME)}`;
const STREAM_PATH = `${GROUP_PATH}/streams/${encodeURIComponent(LAMBDA_STREAM_NAME)}`;
const SEARCH_PATH = `${GROUP_PATH}/events`;

const startEvent = createLogEvent('2026-11-14T14:50:45.440Z', 'START RequestId: 1');
const reportEvent = createLogEvent('2026-11-14T14:50:46.861Z', 'REPORT RequestId: 1, "done"');

function streamRoutes() {
  return {
    [logsApiUrls.streamEvents(LAMBDA_GROUP_NAME, LAMBDA_STREAM_NAME)]: {
      body: {
        events: [startEvent, reportEvent],
        nextForwardToken: 'f/1',
        nextBackwardToken: 'b/1',
      },
    },
  };
}

afterEach(() => {
  // jsdom has no object URLs; the download test stands them in for this file only
  Reflect.deleteProperty(URL, 'createObjectURL');
  Reflect.deleteProperty(URL, 'revokeObjectURL');
});

describe('log events tools', () => {
  it('should link Start tailing to live tail of this stream', async () => {
    // Arrange
    mockApi(streamRoutes());

    // Act
    renderApp(STREAM_PATH);

    // Assert
    await screen.findByText(startEvent.message);
    expect(screen.getByRole('link', { name: 'Start tailing' })).toHaveAttribute(
      'href',
      `/cloudwatch/logs-insights/live-tail?logGroup=${encodeURIComponent(
        LAMBDA_GROUP_NAME,
      )}&logStream=${encodeURIComponent(LAMBDA_STREAM_NAME)}`,
    );
    // A disabled button with a reason stays focusable, so Cloudscape marks it aria-disabled
    expect(screen.getByRole('button', { name: 'Create metric filter' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('should link Create metric filter to the form with the applied pattern', async () => {
    // Arrange
    mockApi({
      [logsApiUrls.filteredEvents(LAMBDA_GROUP_NAME, { filterPattern: 'REPORT' })]: {
        body: {
          events: [createFilteredEvent('e-1', LAMBDA_STREAM_NAME, reportEvent.timestamp, 'x')],
          nextToken: null,
        },
      },
    });

    // Act
    renderApp(`${SEARCH_PATH}?filterPattern=REPORT`);

    // Assert
    expect(await screen.findByRole('link', { name: 'Create metric filter' })).toHaveAttribute(
      'href',
      `${GROUP_PATH}/metric-filters/create?filterPattern=REPORT`,
    );
  });

  it('should download the loaded events as CSV from the Actions menu', async () => {
    // Arrange
    const user = userEvent.setup();
    const blobs: Blob[] = [];
    URL.createObjectURL = (blob: Blob | MediaSource) => {
      blobs.push(blob as Blob);
      return 'blob:events';
    };
    URL.revokeObjectURL = vi.fn();
    mockApi(streamRoutes());
    renderApp(STREAM_PATH);
    await screen.findByText(startEvent.message);

    // Act
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Download search results (CSV)' }));

    // Assert
    expect(await blobs[0]?.text()).toBe(
      [
        'Timestamp,Message',
        '2026-11-14T14:50:45.440Z,START RequestId: 1',
        '2026-11-14T14:50:46.861Z,"REPORT RequestId: 1, ""done"""',
      ].join('\r\n'),
    );
  });

  it('should copy the loaded events as a text table and confirm it briefly', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(streamRoutes());
    renderApp(STREAM_PATH);
    await screen.findByText(startEvent.message);

    // Act
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Copy search results (ASCII)' }));

    // Assert
    expect(await screen.findByText('Search results copied.')).toBeInTheDocument();
    expect(await navigator.clipboard.readText()).toContain('Timestamp                | Message');
  });

  it('should show the events as plain text with wrapped lines from the Display menu', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(streamRoutes());
    renderApp(STREAM_PATH);
    await screen.findByText(startEvent.message);

    // Act
    await user.click(screen.getByRole('button', { name: 'Display' }));
    await user.click(screen.getByRole('menuitemcheckbox', { name: 'View in plain text' }));
    await user.click(screen.getByRole('button', { name: 'Display' }));
    await user.click(screen.getByRole('menuitemcheckbox', { name: 'Wrap lines' }));

    // Assert
    const text = screen.getByLabelText('Log events');
    expect(text).toHaveTextContent('2026-11-14T14:50:45.440Z START RequestId: 1');
    expect(text).toHaveClass('lc-logs-events-text-wrapped');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('should search the log group over a custom range', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [logsApiUrls.filteredEvents(LAMBDA_GROUP_NAME, {})]: {
        body: { events: [], nextToken: null },
      },
      [logsApiUrls.filteredEvents(LAMBDA_GROUP_NAME, {
        startTime: Date.parse('2026-11-14T14:00:00Z'),
        endTime: Date.parse('2026-11-14T15:00:00Z'),
      })]: {
        body: {
          events: [
            createFilteredEvent('e-1', LAMBDA_STREAM_NAME, reportEvent.timestamp, 'in range'),
          ],
          nextToken: null,
        },
      },
    });
    renderApp(SEARCH_PATH);
    await screen.findByText('0 events loaded');

    // Act
    await user.click(screen.getByRole('button', { name: /^Custom time range/ }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.type(dialog.getByLabelText('Start date'), '2026/11/14');
    await user.type(dialog.getByLabelText('Start time'), '14:00:00');
    await user.type(dialog.getByLabelText('End date'), '2026/11/14');
    await user.type(dialog.getByLabelText('End time'), '15:00:00');
    await user.click(dialog.getByRole('button', { name: 'Apply' }));

    // Assert
    expect(await screen.findByText('in range')).toBeInTheDocument();
  });
});
