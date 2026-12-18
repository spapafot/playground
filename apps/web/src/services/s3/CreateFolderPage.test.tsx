import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { renderApp } from '../../test/test-utils';
import { bucketRoute, mockS3Api } from './s3-test-utils';

const CREATE_FOLDER_PATH = '/s3/buckets/demo/object/create_folder?prefix=docs%2F';
const PUT_FOLDER_ROUTE = 'PUT /api/s3/buckets/demo/object?key=docs%2Freports%2F';
const DOCS_LISTING_ROUTE = 'GET /api/s3/buckets/demo/objects?prefix=docs%2F';

describe('CreateFolderPage', () => {
  it('should reject a folder name that contains a slash', async () => {
    // Arrange
    const user = userEvent.setup();
    const api = mockS3Api(bucketRoute('demo'));
    renderApp(CREATE_FOLDER_PATH);
    const nameInput = await screen.findByPlaceholderText('Enter folder name');
    await user.type(nameInput, 'a/b');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create folder' }));

    // Assert
    await waitFor(() => expect(nameInput).toBeInvalid());
    expect(screen.getByRole('heading', { level: 1, name: /Create folder/ })).toBeInTheDocument();
    expect(api.requests.filter((request) => request.method === 'PUT')).toHaveLength(0);
  });

  it('should refuse the name of a folder that is already there', async () => {
    // Arrange
    const user = userEvent.setup();
    const api = mockS3Api({
      ...bucketRoute('demo'),
      [DOCS_LISTING_ROUTE]: {
        body: { folders: [{ prefix: 'docs/reports/' }], objects: [], nextContinuationToken: null },
      },
    });
    renderApp(CREATE_FOLDER_PATH);
    await user.type(await screen.findByPlaceholderText('Enter folder name'), 'reports');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create folder' }));

    // Assert
    expect(
      await screen.findByText('A folder named "reports" already exists here.'),
    ).toBeInTheDocument();
    expect(api.requests.filter((request) => request.method === 'PUT')).toHaveLength(0);
  });

  it('should create the key with a trailing slash and return to the folder', async () => {
    // Arrange
    const user = userEvent.setup();
    let folders: Array<{ prefix: string }> = [];
    const api = mockS3Api({
      ...bucketRoute('demo'),
      [PUT_FOLDER_ROUTE]: () => {
        folders = [{ prefix: 'docs/reports/' }];
        return { status: 201, body: { key: 'docs/reports/' } };
      },
      [DOCS_LISTING_ROUTE]: () => ({
        body: { folders, objects: [], nextContinuationToken: null },
      }),
    });
    renderApp(CREATE_FOLDER_PATH);
    await user.type(await screen.findByPlaceholderText('Enter folder name'), 'reports');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create folder' }));

    // Assert
    expect(await screen.findByText('Successfully created folder "reports".')).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'reports/' })).toBeInTheDocument();
    await waitFor(() => expect(api.requestsTo(PUT_FOLDER_ROUTE)).toHaveLength(1));
    expect(api.requestsTo(PUT_FOLDER_ROUTE)[0]?.body).toBeUndefined();
  });

  it('should encrypt the folder object with the chosen key type', async () => {
    const user = userEvent.setup();
    const settings = {
      encryption: { type: 'AES256', kmsKeyId: null, bucketKeyEnabled: true },
    };
    const route = `${PUT_FOLDER_ROUTE}&settings=${encodeURIComponent(JSON.stringify(settings))}`;
    const api = mockS3Api({
      ...bucketRoute('demo'),
      [route]: { status: 201, body: { key: 'docs/reports/' } },
    });
    renderApp(CREATE_FOLDER_PATH);
    await user.type(await screen.findByPlaceholderText('Enter folder name'), 'reports');

    await user.click(screen.getByRole('radio', { name: 'Specify an encryption key' }));
    await user.click(screen.getByRole('button', { name: 'Create folder' }));

    expect(await screen.findByText('Successfully created folder "reports".')).toBeInTheDocument();
    expect(api.requestsTo(route)).toHaveLength(1);
  });

  it('should offer no encryption choice for a folder of a directory bucket', async () => {
    // Arrange
    const bucketName = 'logs--use1-az4--x-s3';
    mockS3Api(bucketRoute(bucketName));

    // Act
    renderApp(`/s3/buckets/${bucketName}/object/create_folder`);

    // Assert
    expect(await screen.findByPlaceholderText('Enter folder name')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Server-side encryption' })).toBeNull();
    expect(screen.queryByRole('radio', { name: 'Specify an encryption key' })).toBeNull();
  });
});
