import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { changedElsewhere } from '../../../test/changed-elsewhere';
import { cloudwatchApiUrls } from '../cloudwatch-test-data';
import {
  createStream,
  FIREHOSE_ARN,
  ROLE_ARN,
  ROLES_URL,
  STREAM_NAME,
  STREAMS_URL,
  streamUrl,
} from './metric-streams-test-data';

const DETAIL_PATH = `/cloudwatch/metric-streams/${STREAM_NAME}`;
const OPENED_SETTINGS = {
  firehoseArn: FIREHOSE_ARN,
  role: { roleArn: ROLE_ARN },
  outputFormat: 'json',
  filterMode: 'include',
  filters: createStream().filters,
  additionalStatistics: createStream().additionalStatistics,
};

describe('MetricStreamDetailPage', () => {
  it('should show the settings, namespaces, statistics and tags', async () => {
    // Arrange
    mockApi({ [streamUrl(STREAM_NAME)]: { body: { stream: createStream() } } });

    // Act
    renderApp(DETAIL_PATH);

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: STREAM_NAME })).toBeVisible();
    expect(screen.getByText('Running')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: FIREHOSE_ARN })).toHaveAttribute(
      'href',
      '/firehose/streams/details/lc-metrics',
    );
    expect(screen.getByText(ROLE_ARN)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Included namespaces/ })).toBeInTheDocument();
    expect(screen.getByText('Errors, Duration')).toBeInTheDocument();
    expect(screen.getByText('p99, p50')).toBeInTheDocument();
    expect(screen.getByText('web')).toBeInTheDocument();
  });

  it('should show a not-found state for a missing stream', async () => {
    // Arrange
    mockApi({
      [streamUrl('gone')]: {
        status: 404,
        body: errorBody('ResourceNotFoundException', 'The metric stream gone does not exist.'),
      },
    });

    // Act
    renderApp('/cloudwatch/metric-streams/gone');

    // Assert
    expect(await screen.findByText('Metric stream not found')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Go to metric streams' })).toBeInTheDocument();
  });

  it('should start a stopped stream and replace its tags', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [streamUrl(STREAM_NAME)]: { body: { stream: createStream({ state: 'stopped' }) } },
      [`PUT ${streamUrl(STREAM_NAME)}/state`]: { status: 204 },
      [`PUT ${streamUrl(STREAM_NAME)}/tags`]: { status: 204 },
    });
    renderApp(DETAIL_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Start' }));
    await screen.findByText(`Metric stream ${STREAM_NAME} was started.`);
    await user.click(screen.getByRole('button', { name: 'Manage tags' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Add new tag' }));
    const keys = within(dialog).getAllByRole('textbox', { name: /Key/ });
    await user.type(keys[keys.length - 1] as HTMLElement, 'env');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText(`Tags for metric stream ${STREAM_NAME} were updated.`),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', `${streamUrl(STREAM_NAME)}/state`)).toEqual([
      { running: true },
    ]);
    expect(getRequestBodies(fetchMock, 'PUT', `${streamUrl(STREAM_NAME)}/tags`)).toEqual([
      { tags: { team: 'web', env: '' }, loaded: { team: 'web' } },
    ]);
  });

  it('should edit the settings and keep a stream and a role that are in no list', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [streamUrl(STREAM_NAME)]: { body: { stream: createStream() } },
      [`PUT ${streamUrl(STREAM_NAME)}`]: { body: { stream: createStream() } },
      [STREAMS_URL]: { body: { streams: [] } },
      [cloudwatchApiUrls.metrics]: { body: { metrics: [] } },
      [ROLES_URL]: { body: { roles: [] } },
      '/api/firehose/streams': { body: { streams: [] } },
    });
    renderApp(`${DETAIL_PATH}/edit`);

    // Act
    await user.click(await screen.findByRole('radio', { name: /All metrics/ }));
    expect(await screen.findByRole('button', { name: 'Refresh Firehose streams' })).toBeEnabled();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText(`Metric stream ${STREAM_NAME} was updated.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', streamUrl(STREAM_NAME))).toEqual([
      {
        ...OPENED_SETTINGS,
        filterMode: 'all',
        filters: [],
        loaded: OPENED_SETTINGS,
      },
    ]);
  });

  it('should keep the typed values after a change made elsewhere and save them again', async () => {
    // Arrange
    const user = userEvent.setup();
    const url = streamUrl(STREAM_NAME);
    const changed = createStream({
      outputFormat: 'opentelemetry1.0',
      filters: [{ namespace: 'AWS/SQS', metricNames: [] }],
    });
    const fetchMock = mockApi({
      ...changedElsewhere({
        read: `GET ${url}`,
        save: `PUT ${url}`,
        before: { stream: createStream() },
        after: { stream: changed },
        saved: { status: 200, body: { stream: changed } },
      }),
      [STREAMS_URL]: { body: { streams: [] } },
      [cloudwatchApiUrls.metrics]: { body: { metrics: [] } },
      [ROLES_URL]: { body: { roles: [] } },
    });
    renderApp(`${DETAIL_PATH}/edit`);

    // Act
    await user.click(await screen.findByRole('radio', { name: /All metrics/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(
      await screen.findByText('The metric stream changed since you opened this page'),
    ).toBeVisible();
    expect(screen.getByRole('radio', { name: /All metrics/ })).toBeChecked();
    expect(screen.getByText('Metrics to stream: include AWS/SQS')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert: the second save keeps the output format that was chosen elsewhere
    expect(await screen.findByText(`Metric stream ${STREAM_NAME} was updated.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', url)[1]).toEqual({
      ...OPENED_SETTINGS,
      outputFormat: 'opentelemetry1.0',
      filterMode: 'all',
      filters: [],
      loaded: { ...OPENED_SETTINGS, outputFormat: 'opentelemetry1.0', filters: changed.filters },
    });
  });

  it('should send nothing when nothing was changed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [streamUrl(STREAM_NAME)]: { body: { stream: createStream() } },
      [STREAMS_URL]: { body: { streams: [] } },
      [cloudwatchApiUrls.metrics]: { body: { metrics: [] } },
      [ROLES_URL]: { body: { roles: [] } },
    });
    renderApp(`${DETAIL_PATH}/edit`);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByRole('button', { name: 'Manage tags' })).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', streamUrl(STREAM_NAME))).toEqual([]);
  });

  it('should delete the stream, open the list and not ask for the deleted stream again', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [streamUrl(STREAM_NAME)]: { body: { stream: createStream() } },
      [`DELETE ${streamUrl(STREAM_NAME)}`]: { status: 204 },
      [STREAMS_URL]: { body: { streams: [] } },
    });
    renderApp(DETAIL_PATH);
    await screen.findByRole('heading', { level: 1, name: STREAM_NAME });

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText(`Metric stream ${STREAM_NAME} was deleted.`)).toBeVisible();
    expect(await screen.findByRole('heading', { name: /Metric streams/ })).toBeVisible();
    expect(getRequestBodies(fetchMock, 'GET', streamUrl(STREAM_NAME))).toHaveLength(1);
  });
});
