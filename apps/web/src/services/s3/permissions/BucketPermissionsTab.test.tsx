import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderSettingsRoute } from '../properties/render-settings-route';
import { createTestBucket, mockS3Api } from '../s3-test-utils';
import type { BucketPermissions } from '../s3-types';
import { BucketPermissionsTab } from './BucketPermissionsTab';
import { formatJsonDocument } from './json-document';

const PERMISSIONS_ROUTE = 'GET /api/s3/buckets/demo/permissions';

const policy = { Version: '2012-10-17', Statement: [] };

function createPermissions(overrides: Partial<BucketPermissions> = {}): BucketPermissions {
  return {
    publicAccessBlock: {
      status: 'ok',
      value: {
        blockPublicAcls: true,
        ignorePublicAcls: true,
        blockPublicPolicy: true,
        restrictPublicBuckets: true,
      },
    },
    policy: { status: 'ok', value: JSON.stringify(policy) },
    ownership: { status: 'ok', value: 'BucketOwnerEnforced' },
    cors: { status: 'ok', value: null },
    ...overrides,
  };
}

function mockPermissions(permissions: BucketPermissions) {
  return mockS3Api({ [PERMISSIONS_ROUTE]: { body: permissions } });
}

function renderPermissionsTab() {
  return renderSettingsRoute('/', [
    { path: '/', element: <BucketPermissionsTab bucket={createTestBucket('demo')} /> },
  ]);
}

describe('BucketPermissionsTab', () => {
  describe('when all four public access settings are on', () => {
    it('should show Block all public access as On', async () => {
      // Arrange
      mockPermissions(createPermissions());

      // Act
      renderPermissionsTab();

      // Assert
      expect(await screen.findByText('On')).toBeInTheDocument();
      expect(screen.queryByText('Off')).not.toBeInTheDocument();
    });

    it('should show the policy pretty-printed with 4 spaces and the ownership rule', async () => {
      // Arrange
      mockPermissions(createPermissions());

      // Act
      renderPermissionsTab();

      // Assert
      const policyBox = await screen.findByRole('textbox', { name: 'Bucket policy' });
      expect(policyBox).toHaveValue('{\n    "Version": "2012-10-17",\n    "Statement": []\n}');
      expect(screen.getByText('Bucket owner enforced')).toBeInTheDocument();
    });

    it('should leave the CORS box empty and its copy button disabled', async () => {
      // Arrange
      mockPermissions(createPermissions());

      // Act
      renderPermissionsTab();

      // Assert
      expect(await screen.findByPlaceholderText('No configurations to display')).toHaveValue('');
      expect(
        screen.getByRole('button', { name: 'Copy Cross-origin resource sharing (CORS)' }),
      ).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Copy Bucket policy' })).toBeEnabled();
    });
  });

  describe('when public access is not fully blocked', () => {
    it('should show Off when the bucket has no configuration', async () => {
      // Arrange
      mockPermissions(createPermissions({ publicAccessBlock: { status: 'ok', value: null } }));

      // Act
      renderPermissionsTab();

      // Assert
      expect(await screen.findByText('Off')).toBeInTheDocument();
    });
  });

  describe('when the emulator lacks one section', () => {
    it('should show the unsupported alert for it and the values of the others', async () => {
      // Arrange
      mockPermissions(createPermissions({ cors: { status: 'unsupported' } }));

      // Act
      renderPermissionsTab();

      // Assert
      expect(await screen.findByText('Not supported by the emulator')).toBeInTheDocument();
      expect(screen.getByText('On')).toBeInTheDocument();
    });
  });
});

describe('formatJsonDocument', () => {
  it('should return an empty string when there is no document', () => {
    expect(formatJsonDocument(null)).toBe('');
  });

  it('should return the text unchanged when it is not valid JSON', () => {
    expect(formatJsonDocument('<CORSConfiguration/>')).toBe('<CORSConfiguration/>');
  });
});
