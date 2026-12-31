import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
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

const CREATE_PATH = '/cloudwatch/metric-streams/create';

describe('CreateMetricStreamPage', () => {
  it('should create a stream for chosen namespaces with an existing role and open it', async () => {
    // Arrange
    const user = userEvent.setup();
    const stream = createStream();
    const fetchMock = mockApi({
      [STREAMS_URL]: { body: { streams: [] } },
      [cloudwatchApiUrls.metrics]: { body: { metrics: [] } },
      [ROLES_URL]: {
        body: {
          roles: [
            {
              name: 'lc-metric-stream',
              arn: ROLE_ARN,
              servicePrincipals: ['streams.metrics.cloudwatch.amazonaws.com'],
              createdAt: null,
            },
          ],
        },
      },
      [`POST ${STREAMS_URL}`]: { status: 201, body: { stream } },
      [streamUrl(STREAM_NAME)]: { body: { stream } },
    });
    renderApp(CREATE_PATH);

    // Act
    await user.click(await screen.findByRole('radio', { name: /Include namespaces/ }));
    await user.click(screen.getByRole('button', { name: 'Add namespace' }));
    await user.type(screen.getByRole('combobox', { name: 'Namespace' }), 'AWS/Lambda');
    await user.type(
      screen.getByRole('textbox', { name: 'Metric names - optional' }),
      'Errors, Duration',
    );
    await user.click(screen.getByRole('button', { name: 'Add additional statistics' }));
    const [, statisticsNamespace] = screen.getAllByRole('combobox', { name: 'Namespace' });
    await user.type(statisticsNamespace as HTMLElement, 'AWS/Lambda');
    await user.type(screen.getByRole('textbox', { name: 'Metric name' }), 'Duration');
    await user.type(screen.getByRole('textbox', { name: 'Statistics' }), 'p99, p50');
    await user.type(screen.getByRole('combobox', { name: 'Firehose stream ARN' }), FIREHOSE_ARN);
    await user.click(screen.getByRole('radio', { name: 'Use an existing service role' }));
    await user.click(screen.getByRole('button', { name: /Choose a service role/ }));
    await user.click(await screen.findByRole('option', { name: /lc-metric-stream/ }));
    await user.type(screen.getByRole('textbox', { name: 'Metric stream name' }), STREAM_NAME);
    await user.click(screen.getByRole('button', { name: 'Create metric stream' }));

    // Assert
    expect(await screen.findByText(`Metric stream ${STREAM_NAME} was created.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', STREAMS_URL)).toEqual([
      {
        name: STREAM_NAME,
        firehoseArn: FIREHOSE_ARN,
        role: { roleArn: ROLE_ARN },
        outputFormat: 'json',
        filterMode: 'include',
        filters: [{ namespace: 'AWS/Lambda', metricNames: ['Errors', 'Duration'] }],
        additionalStatistics: [
          { namespace: 'AWS/Lambda', metricName: 'Duration', statistics: ['p99', 'p50'] },
        ],
      },
    ]);
    expect(await screen.findByRole('heading', { level: 1, name: STREAM_NAME })).toBeVisible();
  });

  it('should send to a Firehose stream from the list', async () => {
    // Arrange
    const user = userEvent.setup();
    const stream = createStream();
    const fetchMock = mockApi({
      [STREAMS_URL]: { body: { streams: [] } },
      [cloudwatchApiUrls.metrics]: { body: { metrics: [] } },
      '/api/firehose/streams': {
        body: { streams: [{ name: 'lc-metrics', arn: FIREHOSE_ARN, status: 'ACTIVE' }] },
      },
      [`POST ${STREAMS_URL}`]: { status: 201, body: { stream } },
      [streamUrl(STREAM_NAME)]: { body: { stream } },
    });
    renderApp(CREATE_PATH);

    // Act
    await user.click(await screen.findByRole('combobox', { name: 'Firehose stream ARN' }));
    await user.click(await screen.findByRole('option', { name: /^lc-metrics/ }));
    await user.type(screen.getByRole('textbox', { name: 'Metric stream name' }), STREAM_NAME);
    await user.click(screen.getByRole('button', { name: 'Create metric stream' }));

    // Assert
    expect(await screen.findByText(`Metric stream ${STREAM_NAME} was created.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', STREAMS_URL)).toMatchObject([
      { firehoseArn: FIREHOSE_ARN },
    ]);
  });

  it('should take a typed stream while the list cannot be loaded', async () => {
    // Arrange
    const user = userEvent.setup();
    const stream = createStream();
    const fetchMock = mockApi({
      [STREAMS_URL]: { body: { streams: [] } },
      [cloudwatchApiUrls.metrics]: { body: { metrics: [] } },
      '/api/firehose/streams': { status: 503, body: errorBody('EMULATOR_UNREACHABLE', 'Gone.') },
      [`POST ${STREAMS_URL}`]: { status: 201, body: { stream } },
      [streamUrl(STREAM_NAME)]: { body: { stream } },
    });
    renderApp(CREATE_PATH);
    await screen.findByText(/The Firehose streams couldn't be loaded: Gone\./);

    // Act
    await user.type(screen.getByRole('combobox', { name: 'Firehose stream ARN' }), FIREHOSE_ARN);
    await user.type(screen.getByRole('textbox', { name: 'Metric stream name' }), STREAM_NAME);
    await user.click(screen.getByRole('button', { name: 'Create metric stream' }));

    // Assert
    expect(await screen.findByText(`Metric stream ${STREAM_NAME} was created.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', STREAMS_URL)).toMatchObject([
      { firehoseArn: FIREHOSE_ARN },
    ]);
  });

  it('should check the form before sending and put a taken name on the name field', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [STREAMS_URL]: { body: { streams: [] } },
      [cloudwatchApiUrls.metrics]: { body: { metrics: [] } },
      [`POST ${STREAMS_URL}`]: {
        status: 409,
        body: errorBody(
          'ResourceAlreadyExistsException',
          `A metric stream named ${STREAM_NAME} already exists.`,
        ),
      },
    });
    renderApp(CREATE_PATH);

    // Act
    await user.type(
      await screen.findByRole('combobox', { name: 'Firehose stream ARN' }),
      'arn:aws:firehose:us-east-1:000000000000:lc-metrics',
    );
    await user.click(screen.getByRole('button', { name: 'Create metric stream' }));

    // Assert
    expect(screen.getByText('Enter a metric stream name.')).toBeVisible();
    expect(screen.getByText(/Enter a Firehose stream ARN, such as/)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', STREAMS_URL)).toEqual([]);

    // Act
    const firehoseField = screen.getByRole('combobox', { name: 'Firehose stream ARN' });
    await user.clear(firehoseField);
    await user.type(firehoseField, FIREHOSE_ARN);
    await user.type(screen.getByRole('textbox', { name: 'Metric stream name' }), STREAM_NAME);
    await user.click(screen.getByRole('button', { name: 'Create metric stream' }));

    // Assert
    expect(await screen.findByText('A metric stream with this name already exists.')).toBeVisible();
    const [body] = getRequestBodies(fetchMock, 'POST', STREAMS_URL) as [{ role: unknown }];
    expect(body.role).toEqual({
      newRoleName: expect.stringMatching(/^MetricStreams-FirehosePutRecords_/),
    });
  });

  it('should put a taken role name on the role name field', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [STREAMS_URL]: { body: { streams: [] } },
      [cloudwatchApiUrls.metrics]: { body: { metrics: [] } },
      [`POST ${STREAMS_URL}`]: {
        status: 400,
        body: errorBody(
          'RoleNameTakenException',
          'A role named taken already exists. Choose it as an existing role or enter another name.',
        ),
      },
    });
    renderApp(CREATE_PATH);
    await user.type(
      await screen.findByRole('combobox', { name: 'Firehose stream ARN' }),
      FIREHOSE_ARN,
    );
    await user.type(screen.getByRole('textbox', { name: 'Metric stream name' }), STREAM_NAME);

    // Act
    await user.click(screen.getByRole('button', { name: 'Create metric stream' }));

    // Assert
    expect(
      await screen.findByText(
        'A role with this name already exists. Enter another name or use the existing role.',
      ),
    ).toBeVisible();
    expect(screen.queryByText('A metric stream with this name already exists.')).toBeNull();
    expect(getRequestBodies(fetchMock, 'POST', STREAMS_URL)).toHaveLength(1);
  });
});
