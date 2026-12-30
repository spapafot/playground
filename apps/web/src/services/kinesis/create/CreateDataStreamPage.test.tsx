import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { LIMITS, STREAM, STREAM_URL } from '../kinesis-test-data';

const CREATE_PATH = '/kinesis/data-streams/create';
const LIST_URL = '/api/kinesis/streams';

const ROUTES = {
  'GET /api/kinesis/limits': { body: { limits: LIMITS } },
  [`POST ${LIST_URL}`]: { status: 201, body: { stream: { name: 'clicks' } } },
  [`GET ${STREAM_URL}`]: { body: { stream: STREAM } },
  [`GET ${STREAM_URL}/consumers`]: { body: { consumers: [] } },
};

async function typeName(name: string) {
  const user = userEvent.setup();
  await user.type(await screen.findByRole('textbox', { name: 'Data stream name' }), name);
  return user;
}

const createButton = () => screen.getByRole('button', { name: 'Create data stream' });

describe('CreateDataStreamPage', () => {
  it('should create an on-demand stream and open its page', async () => {
    const fetchMock = mockApi(ROUTES);
    renderApp(CREATE_PATH);

    const user = await typeName('clicks');
    await user.click(screen.getByRole('radio', { name: /^Auto/ }));
    await user.click(createButton());

    expect(await screen.findByText('Data stream clicks is being created.')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'clicks', level: 1 })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', LIST_URL)).toEqual([
      {
        name: 'clicks',
        capacityMode: 'ON_DEMAND',
        recordDistribution: 'AUTO',
        maxRecordSizeKib: 1024,
        tags: {},
      },
    ]);
  });

  it('should send the shards of the estimator, the record size and the tags', async () => {
    const fetchMock = mockApi(ROUTES);
    renderApp(CREATE_PATH);

    const user = await typeName('clicks');
    await user.click(screen.getByRole('radio', { name: /^Provisioned/ }));
    expect(
      await screen.findByText('Minimum: 1, Maximum available: 990, Account quota limit: 1000.'),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Shard estimator' }));
    const dialog = await screen.findByRole('dialog', { name: /Shard estimator/ });
    const records = within(dialog).getByRole('spinbutton', { name: /records written per second/ });
    await user.clear(records);
    await user.type(records, '3');
    await user.click(within(dialog).getByRole('button', { name: 'Use this shard count' }));
    expect(screen.getByRole('spinbutton', { name: 'Provisioned shards' })).toHaveValue(3);
    expect(screen.getByText('3 MiB/second and 3,000 records/second')).toBeInTheDocument();
    const size = screen.getByRole('spinbutton', { name: 'Maximum record size' });
    await user.clear(size);
    await user.type(size, '2048');
    await user.click(screen.getByRole('button', { name: 'Add new tag' }));
    await user.type(screen.getByRole('textbox', { name: 'Key' }), 'team');
    await user.type(screen.getByRole('textbox', { name: /^Value/ }), 'web');
    await user.click(createButton());

    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', LIST_URL)).toEqual([
        {
          name: 'clicks',
          capacityMode: 'PROVISIONED',
          shardCount: 3,
          maxRecordSizeKib: 2048,
          tags: { team: 'web' },
        },
      ]),
    );
  });

  it('should show the errors at the fields and send nothing', async () => {
    const fetchMock = mockApi(ROUTES);
    renderApp(CREATE_PATH);

    const user = await typeName('my stream');
    await user.click(screen.getByRole('radio', { name: /^Provisioned/ }));
    await screen.findByText(/Maximum available: 990/);
    await user.type(screen.getByRole('spinbutton', { name: 'Provisioned shards' }), '000');
    await user.click(createButton());

    expect(await screen.findByText(/Use only letters, numbers/)).toBeInTheDocument();
    expect(screen.getByText('Enter a whole number from 1 to 990.')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole('textbox', { name: 'Data stream name' })).toHaveFocus(),
    );
    expect(getRequestBodies(fetchMock, 'POST', LIST_URL)).toEqual([]);
  });

  it('should keep the form with the reason when Kinesis refuses the stream', async () => {
    mockApi({
      ...ROUTES,
      [`POST ${LIST_URL}`]: {
        status: 409,
        body: errorBody('ResourceInUseException', 'Stream clicks already exists'),
      },
    });
    renderApp(CREATE_PATH);

    const user = await typeName('clicks');
    await user.click(createButton());

    expect(await screen.findByText(/Stream clicks already exists/)).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Data stream name' })).toHaveValue('clicks');
  });
});
