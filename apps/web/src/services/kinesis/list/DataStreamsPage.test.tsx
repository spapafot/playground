import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, lateRoute, mockApi, renderApp } from '../../../test/test-utils';
import { LIST_ITEM, STREAM_URL } from '../kinesis-test-data';
import type { DataStreamListItem } from '../kinesis-types';

const LIST_URL = '/api/kinesis/streams';

function mockList(...streams: DataStreamListItem[]) {
  return { [`GET ${LIST_URL}`]: { body: { streams } } };
}

async function openActions(name: string) {
  const user = userEvent.setup();
  await user.click(await screen.findByRole('radio', { name: `Select ${name}` }));
  await user.click(screen.getByRole('button', { name: 'Actions' }));
  return user;
}

describe('DataStreamsPage', () => {
  it('should show the settings of each stream in the words of the console', async () => {
    mockApi(
      mockList(LIST_ITEM, {
        ...LIST_ITEM,
        name: 'visits',
        capacityMode: 'ON_DEMAND',
        openShardCount: 4,
        recordDistribution: 'AUTO',
        retentionHours: 36,
        encryptionKeyId: 'alias/aws/kinesis',
        consumerCount: 3,
        hasSharingPolicy: true,
      }),
    );
    renderApp('/kinesis');

    const provisioned = await screen.findByRole('row', { name: /clicks/ });
    const onDemand = screen.getByRole('row', { name: /visits/ });
    const cells = (row: HTMLElement) =>
      within(row)
        .getAllByRole('cell')
        .slice(1)
        .map((cell) => cell.textContent);
    expect(cells(provisioned)).toEqual([
      'Active',
      'Provisioned',
      '1024 KiB',
      '-',
      '2',
      'No',
      '1 day',
      'Disabled',
      '0',
    ]);
    expect(cells(onDemand)).toEqual([
      'Active',
      'On-demand',
      '1024 KiB',
      'Auto',
      '-',
      'Yes',
      '36 hours',
      'Enabled',
      '3',
    ]);
  });

  it('should offer to create a stream when there is none', async () => {
    mockApi(mockList());
    renderApp('/kinesis/data-streams');

    expect(await screen.findByText('No data streams')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Create data stream' })).toHaveLength(2);
  });

  it('should show why the list could not be read, and read it again', async () => {
    let isBroken = true;
    mockApi({
      [`GET ${LIST_URL}`]: () =>
        isBroken
          ? { status: 500, body: errorBody('InternalFailure', 'Something broke') }
          : { body: { streams: [LIST_ITEM] } },
    });
    renderApp('/kinesis/data-streams');

    expect(await screen.findByText(/Something broke/)).toBeInTheDocument();
    isBroken = false;
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByRole('link', { name: 'clicks' })).toBeInTheDocument();
  });

  it('should leave the edit actions off while the stream is changing', async () => {
    mockApi(mockList({ ...LIST_ITEM, status: 'UPDATING' }));
    renderApp('/kinesis/data-streams');

    await openActions('clicks');

    expect(screen.getByRole('menuitem', { name: /Edit capacity mode/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByRole('menuitem', { name: 'Delete' })).not.toHaveAttribute('aria-disabled');
  });

  it('should offer the strategy only for an on-demand stream, and name an existing policy', async () => {
    mockApi(mockList({ ...LIST_ITEM, hasSharingPolicy: true }));
    renderApp('/kinesis/data-streams');

    await openActions('clicks');

    expect(
      screen.getByRole('menuitem', { name: /Edit record distribution strategy/ }),
    ).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('menuitem', { name: 'Edit sharing policy' })).toBeInTheDocument();
  });

  it('should delete a stream with its consumers and say so', async () => {
    let streams = [{ ...LIST_ITEM, consumerCount: 2 }];
    mockApi({
      [`GET ${LIST_URL}`]: () => ({ body: { streams } }),
      [`DELETE ${STREAM_URL}`]: () => {
        streams = [];
        return { status: 204 };
      },
      '/api/services': lateRoute({ body: { services: [] } }),
    });
    renderApp('/kinesis/data-streams');

    const user = await openActions('clicks');
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete stream clicks?' });
    expect(dialog).toHaveTextContent('2 consumers with enhanced fan-out, which are deleted too');
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(await screen.findByText('Data stream clicks was deleted.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText('No data streams')).toBeInTheDocument();
  });

  it('should keep the dialog open with the reason when the deletion fails', async () => {
    mockApi({
      ...mockList(LIST_ITEM),
      [`DELETE ${STREAM_URL}`]: {
        status: 409,
        body: errorBody('ResourceInUseException', 'Stream clicks is in use'),
      },
    });
    renderApp('/kinesis/data-streams');

    const user = await openActions('clicks');
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete stream clicks?' });
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(await within(dialog).findByText('Stream clicks is in use')).toBeInTheDocument();
  });
});
