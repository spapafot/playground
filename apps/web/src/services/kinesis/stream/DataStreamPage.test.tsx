import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { CONSUMER, STREAM, STREAM_PATH, STREAM_URL } from '../kinesis-test-data';
import type { DataStreamDetails, StreamConsumer } from '../kinesis-types';
import { buildStreamMetricWidgets } from './stream-metric-widgets';

type Routes = Parameters<typeof mockApi>[0];

function mockStream(stream: DataStreamDetails = STREAM, routes: Routes = {}) {
  return mockApi({
    [`GET ${STREAM_URL}`]: { body: { stream } },
    [`GET ${STREAM_URL}/consumers`]: { body: { consumers: [] } },
    [`GET ${STREAM_URL}/policy`]: { body: { policy: null } },
    ...routes,
  });
}

describe('the page of a data stream', () => {
  it('should show the summary and open with the consumers', async () => {
    mockStream();
    renderApp(STREAM_PATH);

    expect(await screen.findByRole('heading', { name: 'clicks', level: 1 })).toBeInTheDocument();
    expect(screen.getByText(STREAM.arn)).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Consumers', selected: true })).toBeInTheDocument();
    expect(
      await screen.findByText('No consumers using enhanced fan-out to display.'),
    ).toBeInTheDocument();
  });

  it('should say when the stream does not exist', async () => {
    mockStream(STREAM, {
      [`GET ${STREAM_URL}`]: {
        status: 404,
        body: errorBody('ResourceNotFoundException', 'Stream clicks not found'),
      },
    });
    renderApp(STREAM_PATH);

    expect(await screen.findByText('Data stream not found')).toBeInTheDocument();
  });

  it('should go to the list after the stream was deleted', async () => {
    const user = userEvent.setup();
    mockStream(STREAM, {
      [`DELETE ${STREAM_URL}`]: { status: 204 },
      'GET /api/kinesis/streams': { body: { streams: [] } },
    });
    renderApp(STREAM_PATH);

    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete stream clicks?' });
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(await screen.findByText('Data stream clicks was deleted.')).toBeInTheDocument();
    expect(await screen.findByText('No data streams')).toBeInTheDocument();
  });

  it('should show every setting on the configuration tab', async () => {
    mockStream({
      ...STREAM,
      retentionHours: 168,
      encryptionKeyId: 'alias/streams',
      shardLevelMetrics: ['IncomingBytes', 'OutgoingBytes'],
      tags: { team: 'web' },
    });
    renderApp(`${STREAM_PATH}/configuration`);

    expect(await screen.findByText('2,000 records/second')).toBeInTheDocument();
    expect(screen.getByText('4 MiB/second')).toBeInTheDocument();
    expect(screen.getByText('168 hours (7 days)')).toBeInTheDocument();
    expect(screen.getByText('alias/streams')).toBeInTheDocument();
    expect(screen.getByText('IncomingBytes, OutgoingBytes')).toBeInTheDocument();
    expect(screen.getByRole('row', { name: 'team web' })).toBeInTheDocument();
    expect(screen.queryByText('Record distribution strategy')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Edit provisioned shards' })).toHaveAttribute(
      'href',
      `${STREAM_PATH}/edit-provisioned-shards`,
    );
  });

  it('should turn the edit buttons on once the stream is active again', async () => {
    let status = 'UPDATING';
    mockStream(STREAM, {
      [`GET ${STREAM_URL}`]: () => ({ body: { stream: { ...STREAM, status } } }),
    });
    renderApp(`${STREAM_PATH}/configuration`);

    expect(await screen.findByText('Updating')).toBeInTheDocument();
    const editCapacity = () => screen.getByText('Edit capacity mode').closest('a, button');
    expect(editCapacity()).toHaveAttribute('aria-disabled', 'true');
    status = 'ACTIVE';

    expect(await screen.findByText('Active', {}, { timeout: 3000 })).toBeInTheDocument();
    expect(editCapacity()).not.toHaveAttribute('aria-disabled', 'true');
  });
});

describe('the consumers of a data stream', () => {
  async function selectConsumer() {
    const user = userEvent.setup();
    await user.click(await screen.findByRole('radio', { name: 'Select reports' }));
    return user;
  }

  it('should register a consumer and show it', async () => {
    const user = userEvent.setup();
    let consumers: StreamConsumer[] = [];
    const fetchMock = mockStream(STREAM, {
      [`GET ${STREAM_URL}/consumers`]: () => ({ body: { consumers } }),
      [`POST ${STREAM_URL}/consumers`]: () => {
        consumers = [CONSUMER];
        return { status: 201, body: { consumer: { name: 'reports' } } };
      },
    });
    renderApp(STREAM_PATH);

    await user.click(
      (await screen.findAllByRole('button', { name: 'Configure enhanced fan-out' }))[0]!,
    );
    const dialog = await screen.findByRole('dialog', { name: 'Configure enhanced fan-out' });
    await user.click(within(dialog).getByRole('button', { name: 'Register consumer' }));
    expect(await within(dialog).findByText('Enter a name for the consumer.')).toBeInTheDocument();
    await user.type(within(dialog).getByRole('textbox', { name: 'Consumer name' }), 'reports');
    await user.click(within(dialog).getByRole('button', { name: 'Register consumer' }));

    expect(await screen.findByText('Consumer reports is being registered.')).toBeInTheDocument();
    expect(await screen.findByRole('rowheader', { name: 'reports' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${STREAM_URL}/consumers`)).toEqual([
      { name: 'reports' },
    ]);
  });

  it('should deregister the chosen consumer by the end of its ARN', async () => {
    let consumers = [CONSUMER];
    mockStream(STREAM, {
      [`GET ${STREAM_URL}/consumers`]: () => ({ body: { consumers } }),
      [`DELETE ${STREAM_URL}/consumers/reports%3A1764577800`]: () => {
        consumers = [];
        return { status: 204 };
      },
    });
    renderApp(STREAM_PATH);

    const user = await selectConsumer();
    await user.click(screen.getByRole('button', { name: 'Deregister consumer' }));
    const dialog = await screen.findByRole('dialog', { name: 'Deregister consumer reports?' });
    await user.click(within(dialog).getByRole('button', { name: 'Deregister' }));

    expect(await screen.findByText('Consumer reports was deregistered.')).toBeInTheDocument();
    expect(await screen.findByText('No consumers')).toBeInTheDocument();
  });

  it('should save a policy for the chosen consumer', async () => {
    const policyUrl = `${STREAM_URL}/consumers/reports%3A1764577800/policy`;
    const fetchMock = mockStream(STREAM, {
      [`GET ${STREAM_URL}/consumers`]: { body: { consumers: [CONSUMER] } },
      [`GET ${policyUrl}`]: { body: { policy: null } },
      [`PUT ${policyUrl}`]: { status: 204 },
    });
    renderApp(STREAM_PATH);

    const user = await selectConsumer();
    await user.click(screen.getByRole('link', { name: 'Create sharing policy' }));
    expect(
      await screen.findByRole('heading', { name: 'Create consumer sharing policy' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('The sharing policy of reports was saved.')).toBeInTheDocument();
    const [body] = getRequestBodies(fetchMock, 'PUT', policyUrl) as [{ policy: string }];
    expect(JSON.parse(body.policy)).toMatchObject({
      Statement: [
        {
          Principal: { AWS: 'arn:aws:iam::000000000000:root' },
          Resource: CONSUMER.arn,
        },
      ],
    });
  });
});

describe('the sharing policy of a data stream', () => {
  const POLICY_URL = `${STREAM_URL}/policy`;
  const policy = JSON.stringify({ Version: '2012-10-17', Statement: [] });

  it('should show the policy and delete it after a question', async () => {
    const user = userEvent.setup();
    let stored: string | null = policy;
    mockStream(STREAM, {
      [`GET ${POLICY_URL}`]: () => ({ body: { policy: stored } }),
      [`DELETE ${POLICY_URL}`]: () => {
        stored = null;
        return { status: 204 };
      },
    });
    renderApp(`${STREAM_PATH}/sharing`);

    expect(await screen.findByLabelText('Data stream sharing policy')).toHaveTextContent(
      '2012-10-17',
    );
    await user.click(screen.getByRole('button', { name: 'Delete policy' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Delete data stream sharing policy?',
    });
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(await screen.findByText('The sharing policy of clicks was deleted.')).toBeVisible();
    expect(await screen.findByText('No policies')).toBeInTheDocument();
  });

  it('should not send text that is no JSON', async () => {
    const user = userEvent.setup();
    const fetchMock = mockStream();
    renderApp(`${STREAM_PATH}/sharing-policy`);

    fireEvent.change(await screen.findByLabelText('Sharing policy'), { target: { value: '{' } });
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText(/^Invalid JSON/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', POLICY_URL)).toEqual([]);
  });

  it('should show the stored policy after a change elsewhere, and save on the second try', async () => {
    const user = userEvent.setup();
    const changed = JSON.stringify({ Version: '2012-10-17', Id: 'from-elsewhere', Statement: [] });
    const fetchMock = mockStream(
      STREAM,
      changedElsewhere({
        read: `GET ${POLICY_URL}`,
        save: `PUT ${POLICY_URL}`,
        before: { policy },
        after: { policy: changed },
      }),
    );
    renderApp(`${STREAM_PATH}/sharing-policy`);

    await screen.findByRole('heading', { name: 'Edit data stream sharing policy' });
    const mine = '{"Version":"2012-10-17","Id":"mine","Statement":[]}';
    fireEvent.change(screen.getByLabelText('Sharing policy'), { target: { value: mine } });
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText(/changed since you opened this page/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('The sharing policy of clicks was saved.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', POLICY_URL)).toEqual([
      { policy: mine, loaded: policy },
      { policy: mine, loaded: changed },
    ]);
  });
});

describe('the metrics of a data stream', () => {
  it('should show bytes as MiB per second and leave counts alone', () => {
    const timestamp = '2026-12-01T10:00:00.000Z';
    const widgets = buildStreamMetricWidgets(
      [
        {
          id: 'incomingBytes',
          label: 'IncomingBytes',
          points: [{ timestamp, value: 60 * 1024 * 1024 }],
        },
        { id: 'incomingRecords', label: 'IncomingRecords', points: [{ timestamp, value: 42 }] },
      ],
      60,
    );

    const valueOf = (id: string) =>
      widgets.find((widget) => widget.id === id)?.series[0]?.points[0]?.value;
    expect(valueOf('incomingBytes')).toBe(1);
    expect(valueOf('incomingRecords')).toBe(42);
    expect(widgets.find(({ id }) => id === 'putRecordBytes')?.series).toEqual([]);
  });

  it('should show why the metrics could not be read', async () => {
    const fetchMock = mockStream();
    const answer = fetchMock.getMockImplementation()!;
    // The address of the metrics ends with the time of the request
    fetchMock.mockImplementation((input: string, init?: RequestInit) => {
      if (!input.includes('/metrics?')) return answer(input, init) as Promise<Response>;
      const body = errorBody('InternalFailure', 'No metrics today');
      return Promise.resolve(new Response(JSON.stringify(body), { status: 500 }));
    });
    renderApp(`${STREAM_PATH}/monitoring`);

    expect(await screen.findByText(/No metrics today/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeEnabled();
  });
});
