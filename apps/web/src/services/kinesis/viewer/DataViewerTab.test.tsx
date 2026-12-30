import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  getRequestBodies,
  type MockApiResponse,
  mockApi,
  renderApp,
} from '../../../test/test-utils';
import { STREAM, STREAM_PATH, STREAM_URL } from '../kinesis-test-data';
import type { RecordsPage, StreamRecord } from '../kinesis-types';

const SHARD = 'shardId-000000000001';
const CLOSED_SHARD = 'shardId-000000000000';
const READ_URL = `${STREAM_URL}/records/read`;

function record(sequenceNumber: string, text: string): StreamRecord {
  return {
    partitionKey: `key-${sequenceNumber}`,
    sequenceNumber,
    arrivedAt: '2026-12-01T10:00:00.000Z',
    data: btoa(text),
  };
}

function page(records: StreamRecord[], nextIterator: string | null): MockApiResponse {
  const body: RecordsPage = { records, nextIterator };
  return { body };
}

/** The answers to the reads, in their order. The last one repeats. */
function mockReads(...answers: MockApiResponse[]) {
  let count = 0;
  return mockApi({
    [`GET ${STREAM_URL}`]: { body: { stream: STREAM } },
    [`GET ${STREAM_URL}/consumers`]: { body: { consumers: [] } },
    [`GET ${STREAM_URL}/shards`]: {
      body: {
        shards: [
          { id: CLOSED_SHARD, isClosed: true },
          { id: SHARD, isClosed: false },
        ],
      },
    },
    [`POST ${READ_URL}`]: () => {
      const answer = answers[Math.min(count, answers.length - 1)]!;
      count += 1;
      return answer;
    },
  });
}

async function chooseShard(shardId = SHARD) {
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: /^Shard/ }));
  await user.click(await screen.findByRole('option', { name: new RegExp(shardId) }));
  return user;
}

async function choosePosition(user: ReturnType<typeof userEvent.setup>, position: string) {
  await user.click(screen.getByRole('button', { name: /^Starting position/ }));
  await user.click(await screen.findByRole('option', { name: position }));
}

const getRecords = () => screen.getByRole('button', { name: 'Get records' });
const nextRecords = () => screen.getByRole('button', { name: 'Next records' });
const dataLinks = () => screen.queryAllByRole('button', { name: /^Open the data/ });

describe('the data viewer', () => {
  it('should need a shard first', async () => {
    mockReads(page([], 'iterator-1'));
    renderApp(`${STREAM_PATH}/data-viewer`);

    expect(await screen.findByRole('button', { name: /^Starting position/ })).toBeDisabled();
    expect(getRecords()).toBeDisabled();
    expect(nextRecords()).toBeDisabled();
  });

  it('should read from the oldest record and add the next ones', async () => {
    const fetchMock = mockReads(
      page([record('10', 'first')], 'iterator-1'),
      page([record('11', 'second')], 'iterator-2'),
      page([], 'iterator-3'),
    );
    renderApp(`${STREAM_PATH}/data-viewer`);

    const user = await chooseShard();
    await choosePosition(user, 'Trim horizon');
    await user.click(getRecords());
    expect(await screen.findByText('first')).toBeInTheDocument();
    expect(screen.getByText('Starting position: Trim horizon')).toBeInTheDocument();
    await user.click(nextRecords());
    expect(await screen.findByText('second')).toBeInTheDocument();
    expect(screen.getByText('first')).toBeInTheDocument();
    await user.click(nextRecords());

    expect(await screen.findByText(/^No new records at/)).toBeInTheDocument();
    expect(dataLinks()).toHaveLength(2);
    expect(getRequestBodies(fetchMock, 'POST', READ_URL)).toEqual([
      { shardId: SHARD, startingPosition: 'TRIM_HORIZON' },
      { iterator: 'iterator-1' },
      { iterator: 'iterator-2' },
    ]);
  });

  it('should go on after the last record when the iterator has expired', async () => {
    const fetchMock = mockReads(
      page([record('10', 'first')], 'iterator-1'),
      { status: 400, body: errorBody('ExpiredIteratorException', 'Iterator expired') },
      page([record('12', 'later')], 'iterator-2'),
    );
    renderApp(`${STREAM_PATH}/data-viewer`);

    const user = await chooseShard();
    await choosePosition(user, 'Trim horizon');
    await user.click(getRecords());
    await screen.findByText('first');
    await user.click(nextRecords());

    expect(await screen.findByText('later')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', READ_URL).at(-1)).toEqual({
      shardId: SHARD,
      startingPosition: 'AFTER_SEQUENCE_NUMBER',
      sequenceNumber: '10',
    });
  });

  it('should go on from the time of the first read when "Latest" brought nothing yet', async () => {
    const fetchMock = mockReads(
      page([], 'iterator-1'),
      { status: 400, body: errorBody('ExpiredIteratorException', 'Iterator expired') },
      page([record('12', 'later')], 'iterator-2'),
    );
    renderApp(`${STREAM_PATH}/data-viewer`);

    const user = await chooseShard();
    await user.click(getRecords());
    await screen.findByText(/^No new records at/);
    await user.click(nextRecords());

    expect(await screen.findByText('later')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', READ_URL).at(-1)).toMatchObject({
      startingPosition: 'AT_TIMESTAMP',
      timestamp: expect.any(String),
    });
  });

  it('should stop at the end of a closed shard', async () => {
    mockReads(page([record('10', 'last one')], null));
    renderApp(`${STREAM_PATH}/data-viewer`);

    const user = await chooseShard(CLOSED_SHARD);
    await user.click(getRecords());

    expect(await screen.findByText(/This is the end of the shard/)).toBeInTheDocument();
    expect(nextRecords()).toBeDisabled();
  });

  it('should ask for the sequence number and send it', async () => {
    const fetchMock = mockReads(page([record('10', 'first')], 'iterator-1'));
    renderApp(`${STREAM_PATH}/data-viewer`);

    const user = await chooseShard();
    await choosePosition(user, 'After sequence number');
    await user.click(getRecords());
    expect(await screen.findByText(/It has only digits/)).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: 'Sequence number' }), '9');
    await user.click(getRecords());

    await screen.findByText('first');
    expect(getRequestBodies(fetchMock, 'POST', READ_URL)).toEqual([
      { shardId: SHARD, startingPosition: 'AFTER_SEQUENCE_NUMBER', sequenceNumber: '9' },
    ]);
  });

  it('should open a record as text and as JSON', async () => {
    mockReads(page([record('10', '{"id":1}')], 'iterator-1'));
    renderApp(`${STREAM_PATH}/data-viewer`);

    const user = await chooseShard();
    await user.click(getRecords());
    await user.click(await screen.findByText('{"id":1}'));
    const dialog = await screen.findByRole('dialog', { name: 'Record data' });
    expect(within(dialog).getByRole('textbox', { name: 'Data' })).toHaveValue('{"id":1}');
    await user.click(within(dialog).getByRole('button', { name: 'JSON' }));

    expect(within(dialog).getByRole('textbox', { name: 'Data' })).toHaveValue('{\n  "id": 1\n}');
    await user.click(within(dialog).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('should show bytes that are no text as base64', async () => {
    mockReads(page([record('10', '\u0000\u00ff\u0001')], 'iterator-1'));
    renderApp(`${STREAM_PATH}/data-viewer`);

    const user = await chooseShard();
    await user.click(getRecords());
    await user.click(await screen.findByText(btoa('\u0000\u00ff\u0001')));

    const dialog = await screen.findByRole('dialog', { name: 'Record data' });
    expect(within(dialog).getByText(/shown as base64/)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'JSON' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('should keep the records while another tab is open', async () => {
    mockReads(page([record('10', 'first')], 'iterator-1'));
    renderApp(`${STREAM_PATH}/data-viewer`);

    const user = await chooseShard();
    await user.click(getRecords());
    await screen.findByText('first');
    await user.click(screen.getByRole('tab', { name: 'Consumers' }));
    await user.click(screen.getByRole('tab', { name: 'Data viewer' }));

    expect(screen.getByText('first')).toBeVisible();
  });

  it('should show why Kinesis refused the read', async () => {
    mockReads({
      status: 400,
      body: errorBody('InvalidArgumentException', 'The sequence number is of another shard'),
    });
    renderApp(`${STREAM_PATH}/data-viewer`);

    const user = await chooseShard();
    await user.click(getRecords());

    expect(await screen.findByText('The sequence number is of another shard')).toBeInTheDocument();
  });
});
