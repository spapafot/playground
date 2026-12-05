import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody } from '../../../test/test-utils';
import { createTestBucket, mockS3Api, type MockRoute } from '../s3-test-utils';
import type { BucketProperties } from '../s3-types';
import { BucketPropertiesTab } from './BucketPropertiesTab';
import { renderSettingsRoute } from './render-settings-route';

const PROPERTIES_ROUTE = 'GET /api/s3/buckets/demo/properties';
const TAGS_ROUTE = 'PUT /api/s3/buckets/demo/tags';
const HTTP_NO_CONTENT = 204;

function createProperties(overrides: Partial<BucketProperties> = {}): BucketProperties {
  return {
    versioning: { status: 'ok', value: { status: 'Enabled', mfaDelete: 'Disabled' } },
    tags: { status: 'ok', value: { team: 'checkout', stage: 'dev' } },
    encryption: { status: 'ok', value: null },
    objectLock: { status: 'ok', value: { enabled: false } },
    ...overrides,
  };
}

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
      expect(screen.getByRole('button', { name: 'Edit Object Lock' })).toBeDisabled();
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
      expect(api.requestsTo(TAGS_ROUTE)[0]?.body).toEqual({ tags: { team: 'checkout' } });
    });
  });
});
