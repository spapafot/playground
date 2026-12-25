import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, expectErrorInDialog } from '../../../test/test-utils';
import { createTestBucket, mockS3Api, type MockRoute } from '../s3-test-utils';
import type { BucketProperties } from '../s3-types';
import { BucketPropertiesTab } from './BucketPropertiesTab';
import { createProperties, PROPERTIES_ROUTE } from './properties-test-data';
import { renderSettingsRoute } from './render-settings-route';

const TAGS_ROUTE = 'PUT /api/s3/buckets/demo/tags';
const HTTP_NO_CONTENT = 204;

function renderPropertiesTab() {
  return renderSettingsRoute('/', [
    { path: '/', element: <BucketPropertiesTab bucket={createTestBucket('demo')} /> },
  ]);
}

function mockProperties(properties: BucketProperties, extraRoutes: Record<string, MockRoute> = {}) {
  return mockS3Api({
    [PROPERTIES_ROUTE]: { body: properties },
    ...extraRoutes,
  });
}

describe('BucketPropertiesTab', () => {
  describe('when every section loads', () => {
    it('should show the overview, versioning, encryption and Object Lock values', async () => {
      // Arrange
      mockProperties(createProperties());

      // Act
      renderPropertiesTab();

      // Assert
      expect(await screen.findByText('Enabled')).toBeInTheDocument();
      expect(screen.getByText('arn:aws:s3:::demo')).toBeInTheDocument();
      expect(screen.getByText('US East (N. Virginia) us-east-1')).toBeInTheDocument();
      expect(
        screen.getByText('Server-side encryption with Amazon S3 managed keys (SSE-S3)'),
      ).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Edit Object Lock' })).toBeEnabled();
    });

    it('should list the tags with a counter', async () => {
      // Arrange
      mockProperties(createProperties());

      // Act
      renderPropertiesTab();

      // Assert
      expect(await screen.findByText('checkout')).toBeInTheDocument();
      expect(screen.getByText('stage')).toBeInTheDocument();
      expect(screen.getByText('(2)')).toBeInTheDocument();
    });
  });

  describe('when settings were changed from their defaults', () => {
    it('should show their details', async () => {
      // Arrange
      mockProperties(
        createProperties({
          encryption: {
            status: 'ok',
            value: {
              type: 'aws:kms',
              kmsKeyId: 'alias/photos',
              bucketKeyEnabled: true,
              isSseCBlocked: false,
            },
          },
          accessLogging: {
            status: 'ok',
            value: { targetBucket: 'logs', targetPrefix: 'demo/', keyFormat: 'delivery-time' },
          },
          objectLock: {
            status: 'ok',
            value: {
              enabled: true,
              defaultRetention: { mode: 'COMPLIANCE', period: 1, unit: 'years' },
            },
          },
          website: {
            status: 'ok',
            value: {
              hostingType: 'redirect',
              hostName: 'example.com',
              protocol: 'https',
              endpoint: 'https://127.0.0.1:9297/_aws/s3-website/demo/',
            },
          },
        }),
      );

      // Act
      renderPropertiesTab();

      // Assert
      expect(await screen.findByText('alias/photos')).toBeInTheDocument();
      expect(screen.getByText('s3://logs/demo/')).toBeInTheDocument();
      expect(screen.getByText('Log file delivery time')).toBeInTheDocument();
      expect(screen.getByText('Compliance')).toBeInTheDocument();
      expect(screen.getByText('1 year')).toBeInTheDocument();
      expect(screen.getByText('https://example.com')).toBeInTheDocument();
      expect(
        screen.getByRole('link', { name: /127\.0\.0\.1:9297\/_aws\/s3-website\/demo/ }),
      ).toBeInTheDocument();
    });

    it('should keep Object Lock closed on a bucket without versioning', async () => {
      // Arrange
      mockProperties(
        createProperties({
          versioning: { status: 'ok', value: { status: 'Suspended', mfaDelete: 'Disabled' } },
        }),
      );

      // Act
      renderPropertiesTab();

      // Assert
      const editButton = await screen.findByRole('button', { name: 'Edit Object Lock' });
      expect(editButton).toHaveAttribute('aria-disabled', 'true');
    });
  });

  describe('when deleting event notifications', () => {
    it('should delete the selected one and keep its name in the message', async () => {
      // Arrange
      const user = userEvent.setup();
      const notificationsRoute = 'DELETE /api/s3/buckets/demo/event-notifications';
      let isDeleted = false;
      const api = mockS3Api({
        [PROPERTIES_ROUTE]: () => ({
          body: createProperties({
            notifications: {
              status: 'ok',
              value: {
                eventBridgeEnabled: false,
                eventNotifications: isDeleted
                  ? []
                  : [
                      {
                        name: 'uploads',
                        events: ['s3:ObjectCreated:*', 's3:Replication:*'],
                        prefix: 'in/',
                        suffix: '.txt',
                        destinationType: 'sqs',
                        destinationArn: 'arn:aws:sqs:us-east-1:000000000000:orders',
                      },
                    ],
              },
            },
          }),
        }),
        [notificationsRoute]: () => {
          isDeleted = true;
          return { status: HTTP_NO_CONTENT };
        },
      });
      renderPropertiesTab();

      // Act
      await user.click(
        await screen.findByRole('checkbox', { name: 'Select event notification uploads' }),
      );
      const details = [
        screen.getByText('All object create events'),
        screen.getByText('s3:Replication:*'),
        screen.getByText('in/, .txt'),
        screen.getByText('SQS queue'),
        screen.getByText('orders'),
      ];
      await user.click(screen.getByRole('button', { name: 'Delete event notification' }));
      await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));

      // Assert
      expect(details).toHaveLength(5);
      expect(await screen.findByText('Event notification deleted: uploads.')).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(screen.getByText('No event notifications')).toBeInTheDocument();
      expect(api.requestsTo(notificationsRoute)[0]?.body).toEqual({ names: ['uploads'] });
    });
  });

  describe('when the emulator lacks one section', () => {
    it('should show the unsupported alert for it and the values of the others', async () => {
      // Arrange
      mockProperties(createProperties({ objectLock: { status: 'unsupported' } }));

      // Act
      renderPropertiesTab();

      // Assert
      expect(await screen.findByText('Not supported by the emulator')).toBeInTheDocument();
      expect(screen.getByText('Enabled')).toBeInTheDocument();
      expect(screen.getByText('checkout')).toBeInTheDocument();
    });

    it('should show the message of a section that failed', async () => {
      // Arrange
      mockProperties(
        createProperties({ encryption: { status: 'error', message: 'Encryption exploded' } }),
      );

      // Act
      renderPropertiesTab();

      // Assert
      expect(await screen.findByText('Encryption exploded')).toBeInTheDocument();
      expect(screen.getByText('checkout')).toBeInTheDocument();
    });
  });

  describe('when the properties request fails', () => {
    it('should show the error with a Retry button and keep the overview', async () => {
      // Arrange
      mockS3Api({
        [PROPERTIES_ROUTE]: { status: 500, body: errorBody('InternalError', 'It broke') },
      });

      // Act
      renderPropertiesTab();

      // Assert
      expect(await screen.findByText('It broke')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
      expect(screen.getByText('arn:aws:s3:::demo')).toBeInTheDocument();
    });
  });

  describe('when editing tags', () => {
    it('should send the existing tags plus the new one when a tag is added', async () => {
      // Arrange
      const user = userEvent.setup();
      const api = mockProperties(createProperties(), {
        [TAGS_ROUTE]: { status: HTTP_NO_CONTENT },
      });
      renderPropertiesTab();
      await user.click(await screen.findByRole('button', { name: 'Add new tag' }));
      const dialog = screen.getByRole('dialog');

      // Act
      await user.type(within(dialog).getByPlaceholderText('Enter key'), 'owner');
      await user.type(within(dialog).getByPlaceholderText('Enter value'), 'me');
      await user.click(within(dialog).getByRole('button', { name: 'Add tag' }));

      // Assert
      expect(await screen.findByText('Successfully added tag "owner".')).toBeInTheDocument();
      expect(api.requestsTo(TAGS_ROUTE)[0]?.body).toEqual({
        tags: { team: 'checkout', stage: 'dev', owner: 'me' },
        loaded: { team: 'checkout', stage: 'dev' },
      });
    });

    it('should reject a key that already exists without calling the API', async () => {
      // Arrange
      const user = userEvent.setup();
      const api = mockProperties(createProperties());
      renderPropertiesTab();
      await user.click(await screen.findByRole('button', { name: 'Add new tag' }));
      const dialog = screen.getByRole('dialog');

      // Act
      await user.type(within(dialog).getByPlaceholderText('Enter key'), 'team');
      await user.click(within(dialog).getByRole('button', { name: 'Add tag' }));

      // Assert
      expect(await screen.findByText('A tag with this key already exists.')).toBeInTheDocument();
      expect(api.requestsTo(TAGS_ROUTE)).toHaveLength(0);
    });

    it('should send the remaining tags when a selected tag is deleted', async () => {
      // Arrange
      const user = userEvent.setup();
      const api = mockProperties(createProperties(), {
        [TAGS_ROUTE]: { status: HTTP_NO_CONTENT },
      });
      renderPropertiesTab();
      const deleteButton = await screen.findByRole('button', { name: 'Delete' });
      expect(deleteButton).toBeDisabled();
      await user.click(screen.getByRole('checkbox', { name: 'Select tag stage' }));

      // Act
      await user.click(deleteButton);
      await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText('Successfully deleted tags.')).toBeInTheDocument();
      expect(api.requestsTo(TAGS_ROUTE)[0]?.body).toEqual({
        tags: { team: 'checkout' },
        loaded: { team: 'checkout', stage: 'dev' },
      });
    });

    it('should keep the dialog and what was typed when the save is refused', async () => {
      // Arrange
      const user = userEvent.setup();
      mockProperties(createProperties(), {
        [TAGS_ROUTE]: { status: 400, body: errorBody('TooManyTags', 'Too many tags.') },
      });
      renderPropertiesTab();
      await user.click(await screen.findByRole('button', { name: 'Add new tag' }));
      const dialog = screen.getByRole('dialog');

      // Act
      await user.type(within(dialog).getByPlaceholderText('Enter key'), 'owner');
      await user.click(within(dialog).getByRole('button', { name: 'Add tag' }));

      // Assert
      await expectErrorInDialog('Add new tag', {
        header: 'Failed to edit tags',
        message: 'Too many tags.',
      });
      expect(within(dialog).getByPlaceholderText('Enter key')).toHaveValue('owner');
    });

    it('should not offer to delete a tag that AWS set', async () => {
      // Arrange
      mockProperties(createProperties({ tags: { status: 'ok', value: { 'aws:owner': 'x' } } }));

      // Act
      renderPropertiesTab();

      // Assert
      expect(await screen.findByRole('checkbox', { name: 'Select tag aws:owner' })).toBeDisabled();
    });
  });
});
