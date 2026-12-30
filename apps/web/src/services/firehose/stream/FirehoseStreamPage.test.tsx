import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  DATA_STREAM_ARN,
  FUNCTION_ARN,
  HTTP_STREAM,
  ROLE_ARN,
  STREAM,
  STREAM_PATH,
  STREAM_URL,
  STREAMS_URL,
} from '../firehose-test-data';
import type { FirehoseStreamDetails } from '../firehose-types';
import { makeDemoRecords } from './demo-data';
import { buildStreamMetricWidgets } from './stream-metric-widgets';

type Routes = Parameters<typeof mockApi>[0];

const CONFIGURATION_PATH = `${STREAM_PATH}/configuration`;
const RECORDS_URL = `${STREAM_URL}/records`;

function mockStream(stream: FirehoseStreamDetails = STREAM, routes: Routes = {}) {
  return mockApi({
    [`GET ${STREAM_URL}`]: { body: { stream } },
    [`POST ${RECORDS_URL}`]: { body: { result: { failedCount: 0, failure: null } } },
    ...routes,
  });
}

/** The value next to a label of a KeyValuePairs. */
const valueOf = (label: string) =>
  screen.getAllByText(label, { selector: 'dt *' })[0]!.closest('dt')!.nextElementSibling;

describe('the page of a Firehose stream', () => {
  it('should show the summary and open with the metrics', async () => {
    mockStream();
    renderApp(STREAM_PATH);

    expect(await screen.findByRole('heading', { name: 'orders', level: 1 })).toBeInTheDocument();
    expect(valueOf('Source')).toHaveTextContent('Direct PUT');
    expect(valueOf('Destination')).toHaveTextContent('Amazon S3');
    expect(valueOf('Dynamic partitioning')).toHaveTextContent('Not enabled');
    expect(screen.getByRole('tab', { name: 'Monitoring', selected: true })).toBeInTheDocument();
  });

  it('should say when the stream does not exist', async () => {
    mockStream(STREAM, {
      [`GET ${STREAM_URL}`]: {
        status: 404,
        body: errorBody('ResourceNotFoundException', 'Firehose orders not found'),
      },
    });
    renderApp(STREAM_PATH);

    expect(await screen.findByText('Firehose stream not found')).toBeInTheDocument();
  });

  it('should go to the list after the stream was deleted', async () => {
    const user = userEvent.setup();
    mockStream(STREAM, {
      [`DELETE ${STREAM_URL}`]: { status: 204 },
      [`GET ${STREAMS_URL}`]: { body: { streams: [] } },
    });
    renderApp(STREAM_PATH);

    await user.click(await screen.findByRole('button', { name: 'Delete Firehose stream' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete orders?' });
    await user.type(within(dialog).getByRole('textbox'), 'orders');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(await screen.findByText('Firehose stream orders is being deleted.')).toBeInTheDocument();
    expect(await screen.findByText('No Firehose streams')).toBeInTheDocument();
  });

  it('should show why the stream could not be created', async () => {
    mockStream({ ...STREAM, status: 'CREATING_FAILED', failure: 'The key was disabled.' });
    renderApp(CONFIGURATION_PATH);

    expect(await screen.findByText('The key was disabled.')).toBeInTheDocument();
    for (const edit of screen.getAllByRole('link', { name: /^(Edit|Manage tags)$/ })) {
      expect(edit).toHaveAttribute('aria-disabled', 'true');
    }
  });
});

describe('the configuration of a Firehose stream', () => {
  it('should show the settings of a partitioned delivery with a transformation', async () => {
    mockStream({
      ...STREAM,
      destination: {
        ...(STREAM.destination as Extract<FirehoseStreamDetails['destination'], { type: 'S3' }>),
        isPartitioned: true,
        partitioningRetrySeconds: 120,
        partitionQuery: '{team:.team}',
        deaggregation: { type: 'DELIMITED', delimiter: '||' },
        compression: 'GZIP',
      },
      transformation: {
        lambda: { functionArn: FUNCTION_ARN, bufferSizeMb: 0.5, bufferIntervalSeconds: 30 },
        decompressesLogs: false,
        extractsMessages: false,
      },
      tags: { team: 'web' },
    });
    renderApp(CONFIGURATION_PATH);

    expect(await screen.findByRole('link', { name: 'clean' })).toBeInTheDocument();
    expect(valueOf('Buffer size')).toHaveTextContent('0.5 MB');
    expect(valueOf('Inline parsing for JSON')).toHaveTextContent('{team:.team}');
    expect(valueOf('Deaggregation delimiter')).toHaveTextContent('||');
    expect(valueOf('Retry duration')).toHaveTextContent('120 seconds');
    expect(valueOf('Compression for data records')).toHaveTextContent('GZIP');
    expect(screen.getByRole('link', { name: 'delivery' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'web' })).toBeInTheDocument();
  });

  it('should show the endpoint, its parameters and its backup', async () => {
    mockStream(HTTP_STREAM);
    renderApp(CONFIGURATION_PATH);

    expect(await screen.findByText('https://collector.example.com/in')).toBeInTheDocument();
    expect(valueOf('Parameters')).toHaveTextContent('stage: test');
    expect(valueOf('Source record backup in Amazon S3')).toHaveTextContent('Failed data only');
    expect(valueOf('S3 backup bucket')).toHaveTextContent('lake');
  });

  it('should offer no encryption for a stream that reads from Kinesis', async () => {
    mockStream({ ...STREAM, kinesisSource: { streamArn: DATA_STREAM_ARN, roleArn: ROLE_ARN } });
    renderApp(CONFIGURATION_PATH);

    expect(await screen.findByText(/does not support SSE for Firehose stream/)).toBeVisible();
    const hrefs = screen.getAllByRole('link').map((link) => link.getAttribute('href'));
    expect(hrefs).toContain(`${STREAM_PATH}/edit-destination`);
    expect(hrefs).not.toContain(`${STREAM_PATH}/edit-encryption`);
    expect(screen.queryByText('Test with demo data')).not.toBeInTheDocument();
  });

  it('should show only what it knows of another destination', async () => {
    mockStream({
      ...STREAM,
      destination: { type: 'Other', label: 'Splunk' },
      backup: null,
      roleArn: null,
    });
    renderApp(CONFIGURATION_PATH);

    expect(
      await screen.findByText(/has no settings for a stream that delivers to Splunk/),
    ).toBeInTheDocument();
    expect(screen.queryByText('Backup settings')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Manage tags' })).toBeInTheDocument();
  });
});

describe('the demo data', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  async function start() {
    const open = await screen.findByRole('button', { name: /^Test with demo data/ });
    fireEvent.click(open);
    const button = screen.getByRole('button', { name: 'Start sending demo data' });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fireEvent.click(button);
    expect(await screen.findByText(/Records sent: 10/)).toBeInTheDocument();
  }

  const passSeconds = (seconds: number) => act(() => vi.advanceTimersByTimeAsync(seconds * 1000));

  it('should send records every second until it is stopped', async () => {
    const fetchMock = mockStream();
    renderApp(STREAM_PATH);

    await start();
    await passSeconds(2);
    expect(await screen.findByText(/Records sent: 30/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Stop sending demo data' }));
    await passSeconds(3);

    expect(
      await screen.findByText('You have stopped sending demo data to your Firehose stream orders.'),
    ).toBeInTheDocument();
    const bodies = getRequestBodies(fetchMock, 'POST', RECORDS_URL) as { records: string[] }[];
    expect(bodies).toHaveLength(3);
    expect(JSON.parse(bodies[0]!.records[0]!)).toHaveProperty('TICKER_SYMBOL');
  });

  it('should stop when the page is left', async () => {
    const fetchMock = mockStream(STREAM, { [`GET ${STREAMS_URL}`]: { body: { streams: [] } } });
    renderApp(STREAM_PATH);

    await start();
    fireEvent.click(screen.getAllByRole('link', { name: 'Firehose streams' })[0]!);
    expect(await screen.findByText('No Firehose streams')).toBeInTheDocument();
    await passSeconds(3);

    expect(getRequestBodies(fetchMock, 'POST', RECORDS_URL)).toHaveLength(1);
  });

  it('should stop with the reason when records are refused', async () => {
    mockStream(STREAM, {
      [`POST ${RECORDS_URL}`]: {
        body: { result: { failedCount: 10, failure: 'Slow down.' } },
      },
    });
    renderApp(STREAM_PATH);

    fireEvent.click(await screen.findByRole('button', { name: /^Test with demo data/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Start sending demo data' }));

    expect(await screen.findByText('Slow down.')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Start sending demo data' })).toBeEnabled(),
    );
  });

  it('should be off for a stream that decompresses log events', async () => {
    mockStream({
      ...STREAM,
      transformation: { lambda: null, decompressesLogs: true, extractsMessages: false },
    });
    renderApp(STREAM_PATH);

    fireEvent.click(await screen.findByRole('button', { name: /^Test with demo data/ }));

    const button = screen.getByRole('button', { name: 'Start sending demo data' });
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).toHaveAccessibleDescription(/only those of a subscription filter/);
  });

  it('should make ten records with a price near that of the company', () => {
    const records = makeDemoRecords(() => 0).map((record) => JSON.parse(record) as object);

    expect(records).toHaveLength(10);
    expect(records[0]).toEqual({
      TICKER_SYMBOL: 'ABX',
      SECTOR: 'TECHNOLOGY',
      CHANGE: -2.57,
      PRICE: 125.83,
    });
  });
});

describe('buildStreamMetricWidgets', () => {
  const metric = (id: string, value: number) => ({
    id,
    label: id,
    points: [{ timestamp: '2026-12-01T08:30:00.000Z', value }],
  });

  it('should show rates per second and the success in percent', () => {
    const widgets = buildStreamMetricWidgets(
      STREAM,
      [metric('incomingBytes', 1200), metric('deliverySuccess', 0.75)],
      60,
    );

    const valueIn = (id: string) =>
      widgets.find((widget) => widget.id === id)?.series[0]?.points[0]?.value;
    expect(valueIn('incomingBytes')).toBe(20);
    expect(valueIn('deliverySuccess')).toBe(75);
    expect(widgets).toHaveLength(6);
  });

  it('should have only graphs that the emulator has data for', () => {
    const kinesisSource = { streamArn: DATA_STREAM_ARN, roleArn: ROLE_ARN };
    const idsOf = (stream: FirehoseStreamDetails) =>
      buildStreamMetricWidgets(stream, [], 60).map(({ id }) => id);

    expect(idsOf(HTTP_STREAM)).toEqual(['incomingBytes', 'incomingRecords']);
    expect(idsOf({ ...HTTP_STREAM, kinesisSource })).toEqual([]);
    expect(idsOf({ ...STREAM, kinesisSource })).not.toContain('incomingBytes');
  });
});
