import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createStream, STREAM_NAME, STREAMS_URL, streamUrl } from './metric-streams-test-data';

describe('MetricStreamListPage', () => {
  it('should list streams with their state, format and destination', async () => {
    // Arrange
    mockApi({ [STREAMS_URL]: { body: { streams: [createStream({ state: 'stopped' })] } } });

    // Act
    renderApp('/cloudwatch/metric-streams');

    // Assert
    const row = (await screen.findByRole('link', { name: STREAM_NAME })).closest('tr');
    expect(row).not.toBeNull();
    const cells = within(row as HTMLElement);
    expect(cells.getByText('Stopped')).toBeInTheDocument();
    expect(cells.getByText('JSON')).toBeInTheDocument();
    expect(cells.getByText('lc-metrics')).toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: 'Find metric streams' })).toBeInTheDocument();
  });

  it('should show the empty state with a create button', async () => {
    // Arrange
    mockApi({ [STREAMS_URL]: { body: { streams: [] } } });

    // Act
    renderApp('/cloudwatch/metric-streams');

    // Assert
    expect(await screen.findByText('No metric streams')).toBeVisible();
    expect(screen.getAllByRole('button', { name: 'Create metric stream' })).toHaveLength(2);
  });

  it('should stop a running stream', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [STREAMS_URL]: { body: { streams: [createStream()] } },
      [`PUT ${streamUrl(STREAM_NAME)}/state`]: { status: 204 },
    });
    renderApp('/cloudwatch/metric-streams');

    // Act
    await user.click(await screen.findByRole('radio', { name: `Select ${STREAM_NAME}` }));
    expect(screen.getByRole('button', { name: 'Start' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Stop' }));

    // Assert
    expect(await screen.findByText(`Metric stream ${STREAM_NAME} was stopped.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', `${streamUrl(STREAM_NAME)}/state`)).toEqual([
      { running: false },
    ]);
  });

  it('should delete a stream and keep the success message after the list refreshes', async () => {
    // Arrange
    const user = userEvent.setup();
    let streams = [createStream()];
    mockApi({
      [STREAMS_URL]: () => ({ body: { streams } }),
      [`DELETE ${streamUrl(STREAM_NAME)}`]: () => {
        streams = [];
        return { status: 204 };
      },
    });
    renderApp('/cloudwatch/metric-streams');

    // Act
    await user.click(await screen.findByRole('radio', { name: `Select ${STREAM_NAME}` }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText(`Metric stream ${STREAM_NAME} was deleted.`)).toBeVisible();
    expect(await screen.findByText('No metric streams')).toBeVisible();
  });
});
