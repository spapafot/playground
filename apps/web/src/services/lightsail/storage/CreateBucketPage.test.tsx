import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { catalogRoutes } from '../lightsail-test-data';
import {
  BUCKET_BUNDLES_API,
  BUCKETS_API,
  bucketApi,
  objectsApi,
  testBucket,
  testBucketBundles,
  testListing,
} from './storage-test-data';

const PAGE = '/lightsail/storage/buckets/create';
const NAME = 'lc-ls-st-photos';

function mockCreateForm(extra: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    ...catalogRoutes,
    [BUCKET_BUNDLES_API]: { body: { bundles: testBucketBundles } },
    [BUCKETS_API]: { body: { buckets: [testBucket({ name: 'lc-ls-st-taken' })] } },
    [`POST ${BUCKETS_API}`]: { status: 201, body: { bucket: testBucket({ name: NAME }) } },
    [bucketApi(NAME)]: { body: { bucket: testBucket({ name: NAME }) } },
    [objectsApi(NAME)]: { body: testListing({ folders: [], objects: [] }) },
    ...extra,
  });
}

async function openForm() {
  renderApp(PAGE);
  await screen.findByRole('heading', { level: 1, name: 'Create a new bucket' });
  await screen.findByText('You are creating this bucket in Virginia, all zones (us-east-1)');
}

describe('CreateBucketPage', () => {
  it('should start on the cheapest plan with a random name and the emulator URL', async () => {
    // Arrange
    mockCreateForm();

    // Act
    await openForm();

    // Assert
    expect(screen.queryByRole('button', { name: 'Change AWS Region' })).toBeNull();
    expect(screen.getByRole('radio', { name: /^5 GB/ })).toBeChecked();
    const nameInput = screen.getByRole('textbox', { name: 'Bucket name' });
    expect(nameInput).toHaveAttribute('placeholder', 'Bucket-1');
    expect((nameInput as HTMLInputElement).value).toMatch(/^bucket-[a-z]{6}$/);
    expect(
      screen.getByText(`https://127.0.0.1:9297/${(nameInput as HTMLInputElement).value}`),
    ).toBeInTheDocument();
    expect(screen.getByText('$ 1 USD')).toBeInTheDocument();
    expect(screen.getByText('5 GB storage')).toBeInTheDocument();
    expect(screen.getByText('25 GB data transfer')).toBeInTheDocument();
  });

  it('should create the bucket with the chosen plan and open its page', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateForm();
    await openForm();
    await user.click(screen.getByRole('radio', { name: /^100 GB/ }));
    const nameInput = screen.getByRole('textbox', { name: 'Bucket name' });
    await user.clear(nameInput);
    await user.type(nameInput, NAME);

    // Act
    await user.click(screen.getByRole('button', { name: 'Create bucket' }));

    // Assert
    expect(await screen.findByText(`Created the bucket ${NAME}.`)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', BUCKETS_API)).toEqual([
      { bucketName: NAME, bundleId: 'medium_1_0', tags: [] },
    ]);
    expect(await screen.findByRole('heading', { level: 1, name: NAME })).toBeInTheDocument();
  });

  it.each([
    ['an upper-case name', 'Bucket-1', /must be 3 to 54 lower-case letters/],
    ['a taken name', 'lc-ls-st-taken', /A bucket named lc-ls-st-taken already exists/],
  ])('should refuse %s without calling the API', async (_case, name, message) => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateForm();
    await openForm();
    await waitFor(() => expect(getRequestBodies(fetchMock, 'GET', BUCKETS_API)).toHaveLength(1));
    const nameInput = screen.getByRole('textbox', { name: 'Bucket name' });
    await user.clear(nameInput);
    await user.type(nameInput, name);

    // Act
    await user.click(screen.getByRole('button', { name: 'Create bucket' }));

    // Assert
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', BUCKETS_API)).toHaveLength(0);
  });

  it('should show the emulator message when the create fails', async () => {
    // Arrange
    const user = userEvent.setup();
    mockCreateForm({
      [`POST ${BUCKETS_API}`]: {
        status: 409,
        body: errorBody('InvalidInputException', 'bucketName is already in use by a bucket'),
      },
    });
    await openForm();

    // Act
    await user.click(screen.getByRole('button', { name: 'Create bucket' }));

    // Assert
    expect(await screen.findByText('bucketName is already in use by a bucket')).toBeInTheDocument();
  });
});
