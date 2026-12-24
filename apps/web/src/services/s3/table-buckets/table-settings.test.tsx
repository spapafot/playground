import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import type { TableReplication } from './table-buckets-types';
import { BUCKET, BUCKET_PATH, LIST_PATH, TABLE, TABLE_PATH } from './table-test-fixtures';

const COPY_ARN = 'arn:aws:s3tables:us-east-1:000000000000:bucket/copy';
const ROLE_ARN = 'arn:aws:iam::000000000000:role/replication';
const OTHER_BUCKET = { ...BUCKET, name: 'copy', arn: COPY_ARN };
const AWS_MANAGED_BUCKET = {
  ...BUCKET,
  name: 'aws-s3',
  arn: 'arn:aws:s3tables:us-east-1:000000000000:bucket/aws-s3',
  isAwsManaged: true,
};

describe('Table bucket replication', () => {
  it('should create a configuration with a destination and a role', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [BUCKET_PATH]: { body: { bucket: BUCKET } },
      [LIST_PATH]: { body: { buckets: [BUCKET, OTHER_BUCKET, AWS_MANAGED_BUCKET] } },
      [`${BUCKET_PATH}/replication`]: { body: { replication: null } },
      [`PUT ${BUCKET_PATH}/replication`]: { status: 204 },
    });
    renderApp('/s3/table-buckets/analytics?tab=management');

    await user.click(
      await screen.findByRole('button', {
        name: 'Create table bucket replication configuration',
      }),
    );
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /Destination table bucket 1/ }));
    const options = await within(dialog).findAllByRole('option');
    await user.click(within(dialog).getByRole('option', { name: 'copy' }));
    await user.click(within(dialog).getByRole('checkbox', { name: /Publish metrics/ }));
    await user.type(within(dialog).getByRole('textbox', { name: 'IAM role ARN' }), ROLE_ARN);
    await user.click(
      within(dialog).getByRole('button', { name: 'Create replication configuration' }),
    );

    expect(options).toHaveLength(1);
    await waitFor(() => {
      expect(getRequestBodies(fetchMock, 'PUT', `${BUCKET_PATH}/replication`)).toEqual([
        {
          roleArn: ROLE_ARN,
          destinations: [{ bucketArn: COPY_ARN, publishMetrics: true }],
          loaded: null,
        },
      ]);
    });
  });

  it('should show a stored destination that the list does not offer', async () => {
    const user = userEvent.setup();
    const bucketArn = 'arn:aws:s3tables:eu-west-1:111111111111:bucket/far';
    const replication = { roleArn: ROLE_ARN, destinations: [{ bucketArn, publishMetrics: false }] };
    mockApi({
      [BUCKET_PATH]: { body: { bucket: BUCKET } },
      [LIST_PATH]: { body: { buckets: [BUCKET, OTHER_BUCKET] } },
      [`${BUCKET_PATH}/replication`]: {
        body: { replication: { ...replication, versionToken: 'v1' } },
      },
    });
    renderApp('/s3/table-buckets/analytics?tab=management');

    await user.click(await screen.findByRole('button', { name: 'Edit' }));

    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByRole('button', { name: /Destination table bucket 1/ }),
    ).toHaveTextContent('far');
    expect(await within(dialog).findByText(bucketArn)).toBeInTheDocument();
  });

  it('should ask for a destination and a role ARN', async () => {
    const user = userEvent.setup();
    mockApi({
      [BUCKET_PATH]: { body: { bucket: BUCKET } },
      [LIST_PATH]: { body: { buckets: [BUCKET] } },
      [`${BUCKET_PATH}/replication`]: { body: { replication: null } },
    });
    renderApp('/s3/table-buckets/analytics?tab=management');

    await user.click(
      await screen.findByRole('button', {
        name: 'Create table bucket replication configuration',
      }),
    );
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox', { name: 'IAM role ARN' }), 'replication');
    await user.click(
      within(dialog).getByRole('button', { name: 'Create replication configuration' }),
    );

    expect(
      await within(dialog).findByText('Choose a destination table bucket.'),
    ).toBeInTheDocument();
    expect(within(dialog).getByText(/^Enter the ARN of an IAM role/)).toBeInTheDocument();
  });

  it('should show the status of each replica of a table', async () => {
    const replication: TableReplication = {
      configuration: null,
      destinations: [
        {
          bucketArn: COPY_ARN,
          tableArn: null,
          status: 'pending',
          lastReplicated: null,
          failureMessage: null,
        },
      ],
    };
    mockApi({
      [TABLE_PATH]: { body: { table: TABLE } },
      [`${TABLE_PATH}/replication`]: { body: { replication } },
    });
    renderApp('/s3/table-buckets/analytics/tables/sales/orders?tab=management');

    expect(await screen.findByText('Pending')).toBeInTheDocument();
    expect(
      screen.getByText('This table has no replication configuration of its own.'),
    ).toBeInTheDocument();
  });

  it('should delete the replication of a table after the confirmation', async () => {
    const user = userEvent.setup();
    const replication: TableReplication = {
      configuration: {
        roleArn: ROLE_ARN,
        destinations: [{ bucketArn: COPY_ARN, publishMetrics: false }],
        versionToken: 'v1',
      },
      destinations: [],
    };
    const fetchMock = mockApi({
      [TABLE_PATH]: { body: { table: TABLE } },
      [`${TABLE_PATH}/replication`]: { body: { replication } },
      [`DELETE ${TABLE_PATH}/replication`]: { status: 204 },
    });
    renderApp('/s3/table-buckets/analytics/tables/sales/orders?tab=management');

    expect(await screen.findByText(COPY_ARN)).toBeInTheDocument();
    // The table's own Delete button comes first in the page header
    await user.click(screen.getAllByRole('button', { name: 'Delete' }).at(-1) as HTMLElement);
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox'), 'confirm');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.filter(([, init]) => init?.method === 'DELETE').map(([url]) => url),
      ).toEqual([expect.stringContaining('/tables/sales/orders/replication')]);
    });
  });
});

describe('Table bucket metrics, logging and storage class', () => {
  it('should turn request metrics on', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [BUCKET_PATH]: { body: { bucket: BUCKET } },
      [`${BUCKET_PATH}/request-metrics`]: { body: { isEnabled: false } },
      [`PUT ${BUCKET_PATH}/request-metrics`]: { status: 204 },
    });
    renderApp('/s3/table-buckets/analytics?tab=metrics');

    expect(await screen.findByText('Disabled')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Edit request metrics' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('radio', { name: 'Enabled' }));
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(getRequestBodies(fetchMock, 'PUT', `${BUCKET_PATH}/request-metrics`)).toEqual([
        { isEnabled: true },
      ]);
    });
  });

  it('should show logging and change the default storage class', async () => {
    const user = userEvent.setup();
    const logging = {
      targetBucket: 'logs',
      targetPrefix: 'tables/',
      partitionDateSource: 'DeliveryTime',
    };
    const fetchMock = mockApi({
      [BUCKET_PATH]: { body: { bucket: BUCKET } },
      [`${BUCKET_PATH}/logging`]: { body: { logging } },
      [`PUT ${BUCKET_PATH}/storage-class`]: { status: 204 },
    });
    renderApp('/s3/table-buckets/analytics?tab=properties');

    expect(await screen.findByText('s3://logs/tables/')).toBeInTheDocument();
    expect(screen.getByText('Log file delivery time')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Edit default storage class' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('radio', { name: /Intelligent-Tiering/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(getRequestBodies(fetchMock, 'PUT', `${BUCKET_PATH}/storage-class`)).toEqual([
        { storageClass: 'INTELLIGENT_TIERING' },
      ]);
    });
  });

  it('should send nothing when the default storage class was not changed', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [BUCKET_PATH]: { body: { bucket: BUCKET } },
      [`${BUCKET_PATH}/logging`]: { body: { logging: null } },
      [`PUT ${BUCKET_PATH}/storage-class`]: { status: 204 },
    });
    renderApp('/s3/table-buckets/analytics?tab=properties');
    await user.click(await screen.findByRole('button', { name: 'Edit default storage class' }));
    const dialog = await screen.findByRole('dialog');

    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(getRequestBodies(fetchMock, 'PUT', `${BUCKET_PATH}/storage-class`)).toEqual([]);
  });
});
