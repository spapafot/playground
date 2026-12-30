import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, mockApi, renderApp } from '../../../test/test-utils';
import {
  DATA_STREAM_ARN,
  FUNCTION_ARN,
  HTTP_DESTINATION,
  ROLE_ARN,
  STREAM,
  STREAMS_URL,
} from '../firehose-test-data';
import type { FirehoseStream } from '../firehose-types';

const FROM_KINESIS: FirehoseStream = {
  ...STREAM,
  name: 'clicks-to-endpoint',
  kinesisSource: { streamArn: DATA_STREAM_ARN, roleArn: ROLE_ARN },
  destination: HTTP_DESTINATION,
  transformation: {
    lambda: { functionArn: FUNCTION_ARN, bufferSizeMb: 1, bufferIntervalSeconds: 60 },
    decompressesLogs: false,
    extractsMessages: false,
  },
};

function mockList(streams: FirehoseStream[], routes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({ [`GET ${STREAMS_URL}`]: { body: { streams } }, ...routes });
}

describe('FirehoseStreamsPage', () => {
  it('should show the source, the transformation and the destination of each stream', async () => {
    mockList([STREAM, FROM_KINESIS]);

    renderApp('/firehose');

    const toS3 = (await screen.findByRole('rowheader', { name: 'orders' })).closest('tr')!;
    expect(within(toS3).getByText('Direct PUT')).toBeInTheDocument();
    expect(within(toS3).getByText('Not enabled')).toBeInTheDocument();
    expect(within(toS3).getByRole('link', { name: 'lake' })).toHaveAttribute(
      'href',
      '/s3/buckets/lake',
    );
    const toEndpoint = screen.getByRole('rowheader', { name: 'clicks-to-endpoint' }).closest('tr')!;
    expect(within(toEndpoint).getByText('Amazon Kinesis Data Streams')).toBeInTheDocument();
    expect(within(toEndpoint).getByText('Enabled')).toBeInTheDocument();
    expect(within(toEndpoint).getByText('https://collector.example.com/in')).toBeInTheDocument();
  });

  it('should say so when there is none', async () => {
    mockList([]);

    renderApp('/firehose/streams');

    expect(await screen.findByText('No Firehose streams')).toBeInTheDocument();
  });

  it('should offer another try after an error', async () => {
    mockApi({
      [`GET ${STREAMS_URL}`]: { status: 400, body: errorBody('InvalidArgument', 'Broken') },
    });

    renderApp('/firehose/streams');

    expect(await screen.findByText(/Broken/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });

  it('should delete the chosen stream after its name was typed', async () => {
    let isDeleted = false;
    mockList([], {
      [`GET ${STREAMS_URL}`]: () => ({
        body: { streams: isDeleted ? [{ ...STREAM, status: 'DELETING' }] : [STREAM] },
      }),
      [`DELETE ${STREAMS_URL}/orders`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
    });
    const user = userEvent.setup();
    renderApp('/firehose/streams');

    await user.click(await screen.findByRole('radio', { name: /orders/ }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete orders?' });
    const confirm = within(dialog).getByRole('button', { name: 'Delete' });
    expect(confirm).toBeDisabled();
    await user.type(within(dialog).getByRole('textbox'), 'orders');
    await user.click(confirm);

    expect(await screen.findByText('Firehose stream orders is being deleted.')).toBeInTheDocument();
    expect(await screen.findByText('Deleting')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled());
  });
});
