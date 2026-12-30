import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import type { EditPageId } from '../kinesis-paths';
import { LIMITS, STREAM, STREAM_PATH, STREAM_URL } from '../kinesis-test-data';
import type { DataStreamDetails } from '../kinesis-types';

type Routes = Parameters<typeof mockApi>[0];

function mockStream(stream: DataStreamDetails = STREAM, routes: Routes = {}) {
  return mockApi({
    [`GET ${STREAM_URL}`]: { body: { stream } },
    'GET /api/kinesis/limits': { body: { limits: LIMITS } },
    'GET /api/kms/keys?manager=customer': { body: { keys: [] } },
    ...routes,
  });
}

function open(page: EditPageId) {
  renderApp(`${STREAM_PATH}/${page}`);
  return userEvent.setup();
}

async function save(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Save changes' }));
}

/** The configuration tab with the success message, which every edit page leads to. */
async function expectSaved(message: string) {
  expect(await screen.findByText(message)).toBeInTheDocument();
  expect(await screen.findByRole('tab', { name: 'Configuration', selected: true })).toBeVisible();
}

describe('the edit pages of a data stream', () => {
  it('should save the capacity mode', async () => {
    const fetchMock = mockStream(STREAM, { [`PUT ${STREAM_URL}/capacity-mode`]: { status: 204 } });
    const user = open('edit-capacity-mode');

    await user.click(await screen.findByRole('radio', { name: /^On-demand/ }));
    expect(screen.getByText(/does not scale an on-demand stream/)).toHaveTextContent(
      'This one keeps its 2 shards.',
    );
    await save(user);

    await expectSaved('The capacity mode of clicks was saved.');
    expect(getRequestBodies(fetchMock, 'PUT', `${STREAM_URL}/capacity-mode`)).toEqual([
      { value: 'ON_DEMAND', loaded: 'PROVISIONED' },
    ]);
  });

  it('should save the shards within double and half of now', async () => {
    const fetchMock = mockStream(STREAM, { [`PUT ${STREAM_URL}/shard-count`]: { status: 204 } });
    const user = open('edit-provisioned-shards');

    const field = await screen.findByRole('spinbutton', { name: 'Provisioned shards' });
    expect(await screen.findByText(/Maximum available: 4, Account quota/)).toBeInTheDocument();
    await user.clear(field);
    await user.type(field, '5');
    await save(user);
    expect(await screen.findByText('Enter a whole number from 1 to 4.')).toBeInTheDocument();
    await user.clear(field);
    await user.type(field, '4');
    await save(user);

    await expectSaved('The number of shards of clicks was saved.');
    expect(getRequestBodies(fetchMock, 'PUT', `${STREAM_URL}/shard-count`)).toEqual([
      { value: 4, loaded: 2 },
    ]);
  });

  it('should say when a setting belongs to the other capacity mode', async () => {
    mockStream();
    open('edit-record-distribution-strategy');

    expect(await screen.findByText(/Only a data stream in on-demand mode/)).toBeInTheDocument();
  });

  it('should save the record distribution strategy of an on-demand stream', async () => {
    const stream: DataStreamDetails = {
      ...STREAM,
      capacityMode: 'ON_DEMAND',
      recordDistribution: 'USER_PARTITION_KEY',
    };
    const fetchMock = mockStream(stream, {
      [`PUT ${STREAM_URL}/record-distribution`]: { status: 204 },
    });
    const user = open('edit-record-distribution-strategy');

    await user.click(await screen.findByRole('radio', { name: /^Auto/ }));
    await save(user);

    await expectSaved('The record distribution strategy of clicks was saved.');
    expect(getRequestBodies(fetchMock, 'PUT', `${STREAM_URL}/record-distribution`)).toEqual([
      { value: 'AUTO', loaded: 'USER_PARTITION_KEY' },
    ]);
  });

  it('should save a custom retention period in days', async () => {
    const fetchMock = mockStream(STREAM, {
      [`PUT ${STREAM_URL}/retention-period`]: { status: 204 },
    });
    const user = open('edit-data-retention-period');

    await user.click(await screen.findByRole('radio', { name: /^Custom retention period/ }));
    const amount = screen.getByRole('spinbutton', { name: 'Custom retention period' });
    await user.clear(amount);
    await user.type(amount, '366');
    await save(user);
    expect(await screen.findByText(/number of days from 1 to 365/)).toBeInTheDocument();
    await user.clear(amount);
    await user.type(amount, '3');
    await save(user);

    await expectSaved('The data retention period of clicks was saved.');
    expect(getRequestBodies(fetchMock, 'PUT', `${STREAM_URL}/retention-period`)).toEqual([
      { value: 72, loaded: 24 },
    ]);
  });

  it('should turn encryption on with a key of the account, and need the key', async () => {
    const fetchMock = mockStream(STREAM, { [`PUT ${STREAM_URL}/encryption`]: { status: 204 } });
    const user = open('edit-encryption');

    await user.click(await screen.findByRole('checkbox', { name: /Enable server-side/ }));
    await user.click(screen.getByRole('radio', { name: /customer-managed/ }));
    await save(user);
    expect(await screen.findByText('Choose or enter an AWS KMS key.')).toBeInTheDocument();
    await user.type(screen.getByRole('combobox', { name: 'AWS KMS key' }), 'alias/streams');
    await save(user);

    await expectSaved('The encryption of clicks was saved.');
    expect(getRequestBodies(fetchMock, 'PUT', `${STREAM_URL}/encryption`)).toEqual([
      { value: 'alias/streams', loaded: null },
    ]);
  });

  it('should turn encryption off', async () => {
    const fetchMock = mockStream(
      { ...STREAM, encryptionKeyId: 'alias/aws/kinesis' },
      { [`PUT ${STREAM_URL}/encryption`]: { status: 204 } },
    );
    const user = open('edit-encryption');

    await user.click(await screen.findByRole('checkbox', { name: /Enable server-side/ }));
    await save(user);

    await expectSaved('The encryption of clicks was saved.');
    expect(getRequestBodies(fetchMock, 'PUT', `${STREAM_URL}/encryption`)).toEqual([
      { value: null, loaded: 'alias/aws/kinesis' },
    ]);
  });

  it('should save the chosen shard-level metrics', async () => {
    const fetchMock = mockStream(
      { ...STREAM, shardLevelMetrics: ['IncomingBytes'] },
      { [`PUT ${STREAM_URL}/shard-level-metrics`]: { status: 204 } },
    );
    const user = open('edit-enhanced-metrics');

    await user.click(
      await screen.findByRole('button', { name: /Enhanced \(shard-level\) metrics/ }),
    );
    await user.click(await screen.findByRole('option', { name: 'OutgoingBytes' }));
    await save(user);

    await expectSaved('The enhanced (shard-level) metrics of clicks was saved.');
    expect(getRequestBodies(fetchMock, 'PUT', `${STREAM_URL}/shard-level-metrics`)).toEqual([
      { value: ['IncomingBytes', 'OutgoingBytes'], loaded: ['IncomingBytes'] },
    ]);
  });

  it('should save the tags and leave those of AWS alone', async () => {
    const fetchMock = mockStream(
      { ...STREAM, tags: { team: 'web', 'aws:cloudformation:stack-name': 'site' } },
      { [`PUT ${STREAM_URL}/tags`]: { status: 204 } },
    );
    const user = open('manage-tags');

    const value = await screen.findByRole('textbox', { name: /^Value/ });
    expect(screen.getByText('aws:cloudformation:stack-name')).toBeInTheDocument();
    await user.clear(value);
    await user.type(value, 'data');
    await save(user);

    await expectSaved('The tags of clicks were saved.');
    expect(getRequestBodies(fetchMock, 'PUT', `${STREAM_URL}/tags`)).toEqual([
      { tags: { team: 'data' }, loaded: { team: 'web' } },
    ]);
  });

  it('should name the stored value that a second save replaces', async () => {
    const url = `${STREAM_URL}/max-record-size`;
    const fetchMock = mockStream(
      STREAM,
      changedElsewhere({
        read: `GET ${STREAM_URL}`,
        save: `PUT ${url}`,
        before: { stream: STREAM },
        after: { stream: { ...STREAM, maxRecordSizeKib: 4096 } },
      }),
    );
    const user = open('edit-maximum-record-size');

    const size = await screen.findByRole('spinbutton', { name: 'Maximum record size' });
    await user.clear(size);
    await user.type(size, '2048');
    await save(user);
    expect(await screen.findByText(/changed since you opened this page/)).toBeInTheDocument();
    expect(screen.getByText('Maximum record size: 4096 KiB')).toBeInTheDocument();
    expect(size).toHaveValue(2048);
    await save(user);

    await expectSaved('The maximum record size of clicks was saved.');
    expect(getRequestBodies(fetchMock, 'PUT', url)).toEqual([
      { value: 2048, loaded: 1024 },
      { value: 2048, loaded: 4096 },
    ]);
  });

  it('should show why Kinesis refused the change and keep the form', async () => {
    mockStream(STREAM, {
      [`PUT ${STREAM_URL}/capacity-mode`]: {
        status: 400,
        body: errorBody('LimitExceededException', 'Rate exceeded for stream clicks'),
      },
    });
    const user = open('edit-capacity-mode');

    await user.click(await screen.findByRole('radio', { name: /^On-demand/ }));
    await save(user);

    expect(await screen.findByText(/Rate exceeded for stream clicks/)).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /^On-demand/ })).toBeChecked();
  });

  it('should wait with the save until the stream is active again', async () => {
    let status = 'UPDATING';
    mockStream(STREAM, {
      [`GET ${STREAM_URL}`]: () => ({ body: { stream: { ...STREAM, status } } }),
    });
    open('edit-maximum-record-size');

    expect(await screen.findByText(/Another change of this data stream/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
    status = 'ACTIVE';

    await waitFor(
      () => expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled(),
      { timeout: 3000 },
    );
  });

  it('should say when there is no such stream', async () => {
    mockStream(STREAM, {
      [`GET ${STREAM_URL}`]: {
        status: 404,
        body: errorBody('ResourceNotFoundException', 'Stream clicks not found'),
      },
    });
    open('manage-tags');

    expect(await screen.findByText('Data stream not found')).toBeInTheDocument();
    expect(within(screen.getByRole('main')).queryByRole('form')).not.toBeInTheDocument();
  });
});
