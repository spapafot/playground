import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';

const NAME = 'demo--use1-az4--x-s3';
const DETAIL_PATH = `/api/s3/directory-buckets/${NAME}`;
const METRICS_PATH = `${DETAIL_PATH}/metrics`;
const BUCKET = {
  name: NAME,
  arn: `arn:aws:s3express:us-east-1:000000000000:bucket/${NAME}`,
  region: 'us-east-1',
  availabilityZoneId: 'use1-az4',
  creationDate: null,
  encryption: { type: 'AES256', kmsKeyId: null },
  policy: null,
  tags: {},
};

function mockFilters() {
  return mockApi({
    [DETAIL_PATH]: { body: { bucket: BUCKET } },
    [METRICS_PATH]: { body: { filters: [{ name: 'all', prefix: null, accessPointArn: null }] } },
    [`PUT ${METRICS_PATH}/logs`]: { status: 204 },
    [`DELETE ${METRICS_PATH}/all`]: { status: 204 },
  });
}

describe('Directory bucket request metrics', () => {
  it('should create a filter for one directory', async () => {
    const user = userEvent.setup();
    const fetchMock = mockFilters();
    renderApp(`/s3/directory-buckets/${NAME}?tab=metrics`);

    expect(await screen.findByText('Entire bucket')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Create filter' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox', { name: 'Filter name' }), 'logs');
    await user.click(
      within(dialog).getByRole('radio', {
        name: 'Limit the scope of this filter using a directory',
      }),
    );
    await user.type(within(dialog).getByRole('textbox', { name: 'Directory' }), 'logs/');
    await user.click(within(dialog).getByRole('button', { name: 'Create filter' }));

    await waitFor(() => {
      expect(getRequestBodies(fetchMock, 'PUT', `${METRICS_PATH}/logs`)).toEqual([
        { prefix: 'logs/' },
      ]);
    });
  });

  it('should name the access point that a filter is limited to', async () => {
    const accessPointArn = `arn:aws:s3express:us-east-1:000000000000:accesspoint/reports--use1-az4--xa-s3`;
    mockApi({
      [DETAIL_PATH]: { body: { bucket: BUCKET } },
      [METRICS_PATH]: { body: { filters: [{ name: 'reports', prefix: null, accessPointArn }] } },
    });

    renderApp(`/s3/directory-buckets/${NAME}?tab=metrics`);

    expect(await screen.findByText('Access point reports--use1-az4--xa-s3')).toBeInTheDocument();
  });

  it('should not send a filter whose name is taken', async () => {
    const user = userEvent.setup();
    const fetchMock = mockFilters();
    renderApp(`/s3/directory-buckets/${NAME}?tab=metrics`);

    await user.click(await screen.findByRole('button', { name: 'Create filter' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox', { name: 'Filter name' }), 'all');
    await user.click(within(dialog).getByRole('button', { name: 'Create filter' }));

    expect(
      await within(dialog).findByText('Another filter of this bucket has this name.'),
    ).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'PUT')).toBe(false);
  });

  it('should delete the selected filter after the confirmation', async () => {
    const user = userEvent.setup();
    const fetchMock = mockFilters();
    renderApp(`/s3/directory-buckets/${NAME}?tab=metrics`);

    await user.click(await screen.findByRole('radio', { name: 'Select all' }));
    // The bucket's own Delete button comes first in the header
    await user.click(screen.getAllByRole('button', { name: 'Delete' }).at(-1) as HTMLElement);
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox'), 'all');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.filter(([, init]) => init?.method === 'DELETE').map(([url]) => url),
      ).toEqual([expect.stringContaining('/metrics/all')]);
    });
  });
});
