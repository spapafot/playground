import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, renderApp } from '../../../test/test-utils';
import { mockS3Api } from '../s3-test-utils';
import { validateBucketName } from './bucket-name-validation';

const CREATE_PATH = '/s3/buckets/create';
const CREATE_ROUTE = 'POST /api/s3/buckets';
const LIST_ROUTE = 'GET /api/s3/buckets';

async function findNameInput(): Promise<HTMLElement> {
  return screen.findByPlaceholderText('amzn-s3-demo-bucket');
}

function clickCreate(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  return user.click(screen.getByRole('button', { name: 'Create bucket' }));
}

describe('validateBucketName', () => {
  it('should accept names that follow the rules', () => {
    expect(validateBucketName('my-bucket.01')).toBeNull();
    expect(validateBucketName('abc')).toBeNull();
  });

  it('should reject names that are too short or too long', () => {
    expect(validateBucketName('')).toBe('Bucket name must not be empty.');
    expect(validateBucketName('ab')).toBe('Bucket name must be 3 to 63 characters long.');
    expect(validateBucketName('a'.repeat(64))).toBe('Bucket name must be 3 to 63 characters long.');
  });

  it('should reject characters outside a-z, 0-9, periods and hyphens', () => {
    expect(validateBucketName('My_Bucket')).toBe(
      'Bucket name can contain only a-z, 0-9, periods (.), and hyphens (-).',
    );
  });

  it('should reject names that do not begin and end with a letter or number', () => {
    expect(validateBucketName('-bucket')).toBe(
      'Bucket name must begin and end with a letter or number.',
    );
    expect(validateBucketName('bucket.')).toBe(
      'Bucket name must begin and end with a letter or number.',
    );
  });
});

describe('CreateBucketPage', () => {
  describe('when the bucket name breaks the rules', () => {
    it('should show the rule under the field and not call the API', async () => {
      // Arrange
      const user = userEvent.setup();
      const api = mockS3Api({});
      renderApp(CREATE_PATH);
      await user.type(await findNameInput(), 'Bad_Name');

      // Act
      await clickCreate(user);

      // Assert
      expect(
        await screen.findByText(
          'Bucket name can contain only a-z, 0-9, periods (.), and hyphens (-).',
        ),
      ).toBeInTheDocument();
      expect(api.requestsTo(CREATE_ROUTE)).toHaveLength(0);
    });
  });

  describe('when the form is valid', () => {
    it('should send the name, versioning and tags, then confirm on the list', async () => {
      // Arrange
      const user = userEvent.setup();
      const api = mockS3Api({
        [CREATE_ROUTE]: { status: 201, body: { name: 'new-bucket' } },
        [LIST_ROUTE]: { body: { buckets: [] } },
      });
      renderApp(CREATE_PATH);
      await user.type(await findNameInput(), 'new-bucket');
      const versioning = screen.getByRole('radiogroup', { name: 'Bucket Versioning' });
      await user.click(within(versioning).getByRole('radio', { name: 'Enable' }));
      await user.click(screen.getByRole('button', { name: 'Add new tag' }));
      await user.type(screen.getByLabelText('Tag key 1'), 'team');
      await user.type(screen.getByLabelText('Tag value 1'), 'storage');

      // Act
      await clickCreate(user);

      // Assert
      expect(
        await screen.findByText('Successfully created bucket "new-bucket"'),
      ).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'View details of new-bucket' })).toBeVisible();
      expect(await screen.findByText('No buckets')).toBeInTheDocument();
      expect(api.requestsTo(CREATE_ROUTE)[0]?.body).toEqual({
        name: 'new-bucket',
        versioning: true,
        objectLock: false,
        tags: { team: 'storage' },
      });
    });

    it('should enable versioning in the payload when Object Lock is enabled', async () => {
      // Arrange
      const user = userEvent.setup();
      const api = mockS3Api({
        [CREATE_ROUTE]: { status: 201, body: { name: 'locked-bucket' } },
        [LIST_ROUTE]: { body: { buckets: [] } },
      });
      renderApp(CREATE_PATH);
      await user.type(await findNameInput(), 'locked-bucket');
      await user.click(screen.getByRole('button', { name: 'Advanced settings' }));
      const objectLock = screen.getByRole('radiogroup', { name: 'Object Lock' });
      await user.click(within(objectLock).getByRole('radio', { name: /^Enable/ }));

      // Act
      await clickCreate(user);

      // Assert
      await waitFor(() => expect(api.requestsTo(CREATE_ROUTE)).toHaveLength(1));
      expect(api.requestsTo(CREATE_ROUTE)[0]?.body).toEqual({
        name: 'locked-bucket',
        versioning: true,
        objectLock: true,
      });
    });
  });

  describe('when the API rejects the name', () => {
    it('should show the API error under the bucket name field', async () => {
      // Arrange
      const user = userEvent.setup();
      mockS3Api({
        [CREATE_ROUTE]: {
          status: 409,
          body: errorBody('BucketAlreadyExists', 'The requested bucket name is not available.'),
        },
      });
      renderApp(CREATE_PATH);
      await user.type(await findNameInput(), 'taken-name');

      // Act
      await clickCreate(user);

      // Assert
      expect(
        await screen.findByText('The requested bucket name is not available.'),
      ).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 1, name: /Create bucket/ })).toBeVisible();
    });
  });
});
