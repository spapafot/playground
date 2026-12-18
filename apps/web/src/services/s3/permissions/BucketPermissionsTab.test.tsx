import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody } from '../../../test/test-utils';
import { LocationProbe, renderSettingsRoute } from '../properties/render-settings-route';
import { s3Paths } from '../s3-paths';
import { createTestBucket, mockS3Api, type MockRoute } from '../s3-test-utils';
import type { BucketPermissions } from '../s3-types';
import { BucketPermissionsTab } from './BucketPermissionsTab';
import { formatJsonDocument } from '../json-document';
import { createPermissions, OWNER_ONLY_ACL, PERMISSIONS_ROUTE } from './permissions-test-data';

const DELETE_POLICY_ROUTE = 'DELETE /api/s3/buckets/demo/policy';
const policy = { Version: '2012-10-17', Statement: [] };
const withPolicy = createPermissions({ policy: { status: 'ok', value: JSON.stringify(policy) } });

function mockPermissions(permissions: BucketPermissions, routes: Record<string, MockRoute> = {}) {
  return mockS3Api({ [PERMISSIONS_ROUTE]: { body: permissions }, ...routes });
}

function renderPermissionsTab() {
  return renderSettingsRoute('/', [
    { path: '/', element: <BucketPermissionsTab bucket={createTestBucket('demo')} /> },
    { path: s3Paths.editSettingPattern('policy'), element: <LocationProbe /> },
  ]);
}

async function confirmPolicyDelete(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  await user.click(await screen.findByRole('button', { name: 'Delete Bucket policy' }));
  const dialog = screen.getByRole('dialog');
  await user.type(within(dialog).getByPlaceholderText('delete'), 'delete');
  await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
}

describe('BucketPermissionsTab', () => {
  describe('when all four public access settings are on', () => {
    it('should show Block all public access as On and the bucket as not public', async () => {
      // Arrange
      mockPermissions(createPermissions());

      // Act
      renderPermissionsTab();

      // Assert
      expect(await screen.findByText('On')).toBeInTheDocument();
      expect(screen.queryByText('Off')).not.toBeInTheDocument();
      expect(screen.getByText('Bucket and objects not public')).toBeInTheDocument();
    });

    it('should show the policy pretty-printed with 4 spaces and the ownership rule', async () => {
      // Arrange
      mockPermissions(withPolicy);

      // Act
      renderPermissionsTab();

      // Assert
      const policyBox = await screen.findByRole('textbox', { name: 'Bucket policy' });
      expect(policyBox).toHaveValue('{\n    "Version": "2012-10-17",\n    "Statement": []\n}');
      expect(screen.getByText('Bucket owner enforced')).toBeInTheDocument();
    });

    it('should leave the CORS box empty and its copy button disabled', async () => {
      // Arrange
      mockPermissions(withPolicy);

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
      mockPermissions(
        createPermissions({ access: 'public', publicAccessBlock: { status: 'ok', value: null } }),
      );

      // Act
      renderPermissionsTab();

      // Assert
      expect(await screen.findByText('Off')).toBeInTheDocument();
      expect(screen.getByText('Public')).toBeInTheDocument();
    });
  });

  describe('access control list', () => {
    it('should list the grantees and rule out editing while ACLs are disabled', async () => {
      // Arrange
      mockPermissions(createPermissions());

      // Act
      renderPermissionsTab();

      // Assert
      const table = await screen.findByRole('table', { name: 'Access control list' });
      const ownerRow = within(table).getByRole('row', { name: /Bucket owner/ });
      expect(ownerRow).toHaveTextContent('List, Write');
      expect(ownerRow).toHaveTextContent('Canonical ID: owner-id');
      expect(within(table).getByRole('row', { name: /S3 log delivery group/ })).toBeVisible();
      expect(
        screen.getByRole('button', { name: 'Edit Access control list (ACL)' }),
      ).toHaveAttribute('aria-disabled', 'true');
    });

    it('should offer Edit and list other accounts once ACLs are enabled', async () => {
      // Arrange
      const acl = {
        ...OWNER_ONLY_ACL,
        grants: [
          { grantee: 'account' as const, canonicalId: 'other-id', permissions: ['READ' as const] },
        ],
      };
      mockPermissions(
        createPermissions({
          ownership: { status: 'ok', value: 'ObjectWriter' },
          acl: { status: 'ok', value: acl },
        }),
      );

      // Act
      renderPermissionsTab();

      // Assert
      expect(await screen.findByText('Canonical ID: other-id')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Edit Access control list (ACL)' })).toBeEnabled();
    });
  });

  describe('bucket policy actions', () => {
    it('should open the edit page', async () => {
      // Arrange
      const user = userEvent.setup();
      mockPermissions(createPermissions());
      renderPermissionsTab();

      // Act
      await user.click(await screen.findByRole('button', { name: 'Edit Bucket policy' }));

      // Assert
      expect(screen.getByTestId('location')).toHaveTextContent(
        '/s3/buckets/demo/property/policy/edit',
      );
    });

    it('should disable Delete when the bucket has no policy', async () => {
      // Arrange
      mockPermissions(createPermissions());

      // Act
      renderPermissionsTab();

      // Assert
      expect(await screen.findByRole('button', { name: 'Delete Bucket policy' })).toBeDisabled();
    });

    it('should delete the policy after the typed confirmation', async () => {
      // Arrange
      const user = userEvent.setup();
      const api = mockPermissions(withPolicy, { [DELETE_POLICY_ROUTE]: { status: 204 } });
      renderPermissionsTab();

      // Act
      await confirmPolicyDelete(user);

      // Assert
      expect(await screen.findByText('Successfully deleted bucket policy.')).toBeInTheDocument();
      expect(api.requestsTo(DELETE_POLICY_ROUTE)).toHaveLength(1);
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });

    it('should report why the policy could not be deleted', async () => {
      // Arrange
      const user = userEvent.setup();
      mockPermissions(withPolicy, {
        [DELETE_POLICY_ROUTE]: { status: 500, body: errorBody('InternalError', 'Policy is stuck') },
      });
      renderPermissionsTab();

      // Act
      await confirmPolicyDelete(user);

      // Assert
      expect(await screen.findByText('Policy is stuck')).toBeInTheDocument();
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
