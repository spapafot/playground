import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, mockApi, renderApp } from '../../../test/test-utils';
import { TABLE, TABLE_PATH } from '../table-buckets/table-test-fixtures';

const DIRECTORY_BUCKET = 'demo--use1-az4--x-s3';
const DIRECTORY_PATH = `/api/s3/directory-buckets/${DIRECTORY_BUCKET}`;
const DIRECTORY_PAGE = `/s3/directory-buckets/${DIRECTORY_BUCKET}`;
const GROUP_PATH = '/api/s3/storage-lens-groups/logs';
const BUCKET = {
  name: DIRECTORY_BUCKET,
  arn: `arn:aws:s3express:us-east-1:000000000000:bucket/${DIRECTORY_BUCKET}`,
  region: 'us-east-1',
  availabilityZoneId: 'use1-az4',
  creationDate: null,
  encryption: { type: 'AES256', kmsKeyId: null },
  policy: null,
  tags: {},
};
const RULE = {
  id: 'logs',
  isEnabled: true,
  prefix: 'logs/',
  objectSizeGreaterThan: null,
  objectSizeLessThan: null,
  expirationDays: 7,
  abortIncompleteUploadDays: null,
};
const GROUP = {
  name: 'logs',
  arn: 'arn:aws:s3:us-east-1:000000000000:storage-lens-group/logs',
  filter: {
    operator: 'and',
    prefixes: ['logs/'],
    suffixes: [],
    tags: [],
    objectAge: null,
    objectSize: null,
  },
  tags: {},
};
const REPLICATION = {
  configuration: {
    roleArn: 'arn:aws:iam::000000000000:role/replication',
    destinations: [
      { bucketArn: 'arn:aws:s3tables:us-east-1:000000000000:bucket/copy', publishMetrics: false },
    ],
    versionToken: 'v1',
  },
  destinations: [],
};

interface Delete {
  resource: string;
  page: string;
  reads: Parameters<typeof mockApi>[0];
  request: string;
  /** The radio button of the row to delete, where the page has a table. */
  row?: string;
  /** What the page shows once it is loaded, where it has no table. */
  heading?: string;
  confirmation: string;
}

const DELETES: Delete[] = [
  {
    resource: 'a lifecycle rule of a directory bucket',
    page: `${DIRECTORY_PAGE}?tab=management`,
    reads: { [`GET ${DIRECTORY_PATH}/lifecycle`]: { body: { rules: [RULE] } } },
    request: `PUT ${DIRECTORY_PATH}/lifecycle`,
    row: 'Select logs',
    confirmation: 'logs',
  },
  {
    resource: 'a request metrics filter of a directory bucket',
    page: `${DIRECTORY_PAGE}?tab=metrics`,
    reads: {
      [`GET ${DIRECTORY_PATH}/metrics`]: {
        body: { filters: [{ name: 'all', prefix: null, accessPointArn: null }] },
      },
    },
    request: `DELETE ${DIRECTORY_PATH}/metrics/all`,
    row: 'Select all',
    confirmation: 'all',
  },
  {
    resource: 'the replication of a table',
    page: '/s3/table-buckets/analytics/tables/sales/orders?tab=management',
    reads: {
      [TABLE_PATH]: { body: { table: TABLE } },
      [`GET ${TABLE_PATH}/replication`]: { body: { replication: REPLICATION } },
    },
    request: `DELETE ${TABLE_PATH}/replication`,
    heading: 'Table replication configuration',
    confirmation: 'confirm',
  },
  {
    resource: 'a Storage Lens group',
    page: '/s3/lens-groups/group/logs',
    reads: { [`GET ${GROUP_PATH}`]: { body: { group: GROUP } } },
    request: `DELETE ${GROUP_PATH}`,
    heading: 'logs',
    confirmation: 'logs',
  },
];

describe.each(DELETES)(
  'The dialog that deletes $resource',
  ({ page, reads, request, row, heading, confirmation }) => {
    it('should open again without the error of the last try', async () => {
      const user = userEvent.setup();
      mockApi({
        [DIRECTORY_PATH]: { body: { bucket: BUCKET } },
        ...reads,
        [request]: { status: 400, body: errorBody('InvalidRequest', 'It is still in use.') },
      });
      renderApp(page);
      if (row) await user.click(await screen.findByRole('radio', { name: row }));
      else await screen.findByRole('heading', { name: heading });

      async function openDialog(): Promise<HTMLElement> {
        // The Delete button of the page itself comes first, in the page header
        const buttons = await screen.findAllByRole('button', { name: 'Delete' });
        await user.click(buttons.at(-1)!);
        return screen.findByRole('dialog');
      }
      const dialog = await openDialog();
      await user.type(within(dialog).getByRole('textbox'), confirmation);
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
      await within(dialog).findByText('It is still in use.');

      await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      const reopened = await openDialog();

      expect(within(reopened).getByRole('textbox')).toHaveValue('');
      expect(within(reopened).queryByText('It is still in use.')).not.toBeInTheDocument();
    });
  },
);
