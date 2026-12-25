import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { s3Paths } from '../s3-paths';
import type { DirectoryBucketDetail } from './directory-buckets-queries';

const NAME = 'demo--use1-az4--x-s3';
const BUCKET: DirectoryBucketDetail = {
  name: NAME,
  arn: `arn:aws:s3express:us-east-1:000000000000:bucket/${NAME}`,
  region: 'us-east-1',
  availabilityZoneId: 'use1-az4',
  creationDate: '2026-12-01T10:00:00.000Z',
  encryption: { type: 'AES256', kmsKeyId: null },
  policy: null,
  tags: {},
};
const LIST_PATH = '/api/s3/directory-buckets';
const DETAIL_PATH = `${LIST_PATH}/${NAME}`;

describe('Directory buckets tab', () => {
  it('should empty the selected bucket and report how many objects went', async () => {
    const user = userEvent.setup();
    mockApi({
      '/api/s3/buckets': { body: { buckets: [] } },
      [LIST_PATH]: { body: { buckets: [BUCKET] } },
      [`POST ${DETAIL_PATH}/empty`]: { body: { deletedCount: 3 } },
    });
    renderApp('/s3/buckets');

    await user.click(await screen.findByRole('tab', { name: 'Directory buckets' }));
    await user.click(await screen.findByRole('radio', { name: `Select ${NAME}` }));
    await user.click(screen.getByRole('button', { name: 'Empty' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox'), 'permanently delete');
    await user.click(within(dialog).getByRole('button', { name: 'Empty' }));

    expect(
      await screen.findByText(`Successfully emptied bucket "${NAME}". Objects deleted: 3.`),
    ).toBeInTheDocument();
  });

  it('should keep the delete dialog open when the bucket is not empty', async () => {
    const user = userEvent.setup();
    mockApi({
      [LIST_PATH]: { body: { buckets: [BUCKET] } },
      [`DELETE ${DETAIL_PATH}`]: {
        status: 409,
        body: errorBody('BucketNotEmpty', 'The bucket you tried to delete is not empty'),
      },
    });
    renderApp('/s3/directory-buckets');

    await user.click(await screen.findByRole('radio', { name: `Select ${NAME}` }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox'), NAME);
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(
      await within(dialog).findByText('The bucket you tried to delete is not empty'),
    ).toBeInTheDocument();
  });
});

describe('Create directory bucket', () => {
  it('should open from the "Directory" tile and create the bucket in the chosen zone', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [LIST_PATH]: { body: { buckets: [BUCKET] } },
      [`POST ${LIST_PATH}`]: { status: 201, body: { bucket: BUCKET } },
    });
    renderApp('/s3/buckets/create');

    await user.click(await screen.findByRole('radio', { name: /Directory/ }));
    await user.click(await screen.findByRole('button', { name: /Availability Zone/ }));
    expect(screen.getByLabelText('Info: Create bucket')).toBeInTheDocument();
    await user.click(await screen.findByRole('option', { name: 'use1-az4' }));
    await user.type(screen.getByRole('textbox', { name: 'Bucket base name' }), 'demo');
    expect(screen.getByText(`Bucket name: ${NAME}`)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Create bucket' }));
    expect(await screen.findByText('Acknowledge the data redundancy.')).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: /I acknowledge/ }));
    await user.click(screen.getByRole('button', { name: 'Create bucket' }));

    expect(await screen.findByText(`Successfully created bucket "${NAME}"`)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', LIST_PATH)).toEqual([
      { baseName: 'demo', availabilityZoneId: 'use1-az4', encryption: { type: 'AES256' } },
    ]);
  });
});

describe('Directory bucket page', () => {
  it('should list objects and link to the pages that act on them', async () => {
    mockApi({
      [DETAIL_PATH]: { body: { bucket: BUCKET } },
      [`/api/s3/buckets/${NAME}/objects?prefix=`]: {
        body: {
          folders: [{ prefix: 'logs/' }],
          objects: [
            {
              key: 'a.txt',
              size: 5,
              lastModified: '2026-12-01T10:00:00.000Z',
              etag: '"1"',
              storageClass: 'EXPRESS_ONEZONE',
            },
          ],
          nextContinuationToken: null,
        },
      },
    });
    renderApp(`/s3/directory-buckets/${NAME}`);

    expect(await screen.findByText('Express One Zone')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /logs/ })).toHaveAttribute(
      'href',
      s3Paths.folder(NAME, 'logs/'),
    );
    expect(s3Paths.folder(NAME, 'logs/')).toBe(`/s3/directory-buckets/${NAME}?prefix=logs%2F`);
  });

  it('should require a key before it saves SSE-KMS', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [DETAIL_PATH]: { body: { bucket: BUCKET } },
      [`PUT ${DETAIL_PATH}/encryption`]: { status: 204 },
    });
    renderApp(`/s3/directory-buckets/${NAME}?tab=properties`);

    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('radio', { name: /SSE-KMS/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    expect(await within(dialog).findByText('Choose an AWS KMS key.')).toBeInTheDocument();
    await user.type(within(dialog).getByRole('combobox', { name: 'AWS KMS key' }), 'key-1');
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PUT', `${DETAIL_PATH}/encryption`)).toEqual([
        { type: 'aws:kms', kmsKeyId: 'key-1', loaded: BUCKET.encryption },
      ]),
    );
  });
});
