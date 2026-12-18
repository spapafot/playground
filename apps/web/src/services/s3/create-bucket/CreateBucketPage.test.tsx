import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, renderApp } from '../../../test/test-utils';
import { createPermissions, PERMISSIONS_ROUTE } from '../permissions/permissions-test-data';
import { createProperties, PROPERTIES_ROUTE } from '../properties/properties-test-data';
import { mockS3Api } from '../s3-test-utils';
import { validateBucketName } from './bucket-name-validation';

const CREATE_PATH = '/s3/buckets/create';
const CREATE_ROUTE = 'POST /api/s3/buckets';
const LIST_ROUTE = 'GET /api/s3/buckets';
const DEFAULT_SETTINGS = {
  namespace: 'global',
  ownership: 'BucketOwnerEnforced',
  publicAccessBlock: {
    blockPublicAcls: true,
    ignorePublicAcls: true,
    blockPublicPolicy: true,
    restrictPublicBuckets: true,
  },
  versioning: false,
  objectLock: false,
  encryption: { type: 'AES256', kmsKeyId: null, bucketKeyEnabled: true },
};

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

  it('should reject adjacent periods, IP addresses and the names S3 reserves', () => {
    expect(validateBucketName('my..bucket')).toBe(
      'Bucket name must not contain two adjacent periods.',
    );
    expect(validateBucketName('192.168.5.4')).toBe(
      'Bucket name must not be formatted as an IP address (for example, 192.168.5.4).',
    );
    expect(validateBucketName('xn--bucket')).toBe('Bucket name must not start with "xn--".');
    expect(validateBucketName('sthree-bucket')).toBe('Bucket name must not start with "sthree-".');
    expect(validateBucketName('amzn-s3-demo-bucket')).toBe(
      'Bucket name must not start with "amzn-s3-demo-".',
    );
    for (const suffix of ['-s3alias', '--ol-s3', '.mrap', '--x-s3', '--table-s3']) {
      expect(validateBucketName(`bucket${suffix}`)).toBe(
        `Bucket name must not end with "${suffix}".`,
      );
    }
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
        ...DEFAULT_SETTINGS,
        name: 'new-bucket',
        versioning: true,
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
        ...DEFAULT_SETTINGS,
        name: 'locked-bucket',
        versioning: true,
        objectLock: true,
      });
    });
  });

  describe('when the settings are changed', () => {
    it('should ask to acknowledge public access before it creates the bucket', async () => {
      // Arrange
      const user = userEvent.setup();
      const api = mockS3Api({
        [CREATE_ROUTE]: { status: 201, body: { name: 'website' } },
        [LIST_ROUTE]: { body: { buckets: [] } },
      });
      renderApp(CREATE_PATH);
      await user.type(await findNameInput(), 'website');
      await user.click(screen.getByRole('radio', { name: 'ACLs enabled' }));
      await user.click(screen.getByRole('checkbox', { name: 'Block all public access' }));

      // Act
      await clickCreate(user);
      const errorText = await screen.findByText(
        'Acknowledge the settings before you create the bucket.',
      );
      await user.click(screen.getByRole('checkbox', { name: /^I acknowledge/ }));
      await clickCreate(user);

      // Assert
      expect(errorText).toBeDefined();
      await waitFor(() => expect(api.requestsTo(CREATE_ROUTE)).toHaveLength(1));
      expect(api.requestsTo(CREATE_ROUTE)[0]?.body).toEqual({
        ...DEFAULT_SETTINGS,
        name: 'website',
        ownership: 'BucketOwnerPreferred',
        publicAccessBlock: {
          blockPublicAcls: false,
          ignorePublicAcls: false,
          blockPublicPolicy: false,
          restrictPublicBuckets: false,
        },
      });
    });

    it('should complete the name in the account Regional namespace', async () => {
      const user = userEvent.setup();
      const api = mockS3Api({
        [CREATE_ROUTE]: { status: 201, body: { name: 'x' } },
        [LIST_ROUTE]: { body: { buckets: [] } },
      });
      renderApp(CREATE_PATH);
      await findNameInput();

      await user.click(screen.getByRole('radio', { name: /^Account Regional namespace/ }));
      await clickCreate(user);
      expect(await screen.findByText('Bucket name must not be empty.')).toBeInTheDocument();
      await user.type(screen.getByRole('textbox', { name: 'Bucket name prefix' }), 'data');
      await clickCreate(user);

      expect(
        await screen.findByText('Successfully created bucket "data-000000000000-us-east-1-an"'),
      ).toBeInTheDocument();
      expect(api.requestsTo(CREATE_ROUTE)[0]?.body).toMatchObject({
        name: 'data-000000000000-us-east-1-an',
        namespace: 'account-regional',
      });
    });

    it('should copy the settings of an existing bucket into the form', async () => {
      // Arrange
      const user = userEvent.setup();
      const api = mockS3Api({
        [CREATE_ROUTE]: { status: 201, body: { name: 'copy' } },
        [LIST_ROUTE]: { body: { buckets: [] } },
        'GET /api/s3/s3-buckets': { body: { buckets: [{ name: 'demo', createdAt: null }] } },
        'GET /api/kms/keys': { body: { keys: [] } },
        [PROPERTIES_ROUTE]: {
          body: createProperties({
            tags: { status: 'ok', value: { team: 'checkout', 'aws:stack': 'shop' } },
            encryption: {
              status: 'ok',
              value: {
                type: 'aws:kms',
                kmsKeyId: 'alias/photos',
                bucketKeyEnabled: false,
                isSseCBlocked: true,
              },
            },
          }),
        },
        [PERMISSIONS_ROUTE]: {
          body: createPermissions({ ownership: { status: 'ok', value: 'ObjectWriter' } }),
        },
      });
      renderApp(CREATE_PATH);
      await user.type(await findNameInput(), 'copy');

      // Act
      await user.click(screen.getByRole('button', { name: 'Choose bucket' }));
      const dialog = await screen.findByRole('dialog');
      await user.click(await within(dialog).findByRole('radio', { name: 'demo' }));
      await user.click(within(dialog).getByRole('button', { name: 'Choose' }));
      expect(await screen.findByDisplayValue('checkout')).toBeInTheDocument();
      await clickCreate(user);

      // Assert
      await waitFor(() => expect(api.requestsTo(CREATE_ROUTE)).toHaveLength(1));
      expect(api.requestsTo(CREATE_ROUTE)[0]?.body).toMatchObject({
        name: 'copy',
        ownership: 'ObjectWriter',
        versioning: true,
        tags: { team: 'checkout' },
        encryption: { type: 'aws:kms', kmsKeyId: 'alias/photos', bucketKeyEnabled: false },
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
