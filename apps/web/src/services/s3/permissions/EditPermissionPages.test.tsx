import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';

import { errorBody } from '../../../test/test-utils';
import { LocationProbe, renderSettingsRoute } from '../properties/render-settings-route';
import { s3Paths, type BucketSettingId } from '../s3-paths';
import { bucketRoute, mockS3Api, type MockRoute } from '../s3-test-utils';
import type { BucketPermissions } from '../s3-types';
import { EditBucketAclPage } from './EditBucketAclPage';
import { EditBucketPolicyPage } from './EditBucketPolicyPage';
import { EditCorsPage } from './EditCorsPage';
import { EditObjectOwnershipPage } from './EditObjectOwnershipPage';
import { EditPublicAccessPage } from './EditPublicAccessPage';
import { createPermissions, OWNER_ONLY_ACL, PERMISSIONS_ROUTE } from './permissions-test-data';

const NO_CONTENT: MockRoute = { status: 204 };
const aclsEnabled = createPermissions({ ownership: { status: 'ok', value: 'ObjectWriter' } });

function setup(
  settingId: BucketSettingId,
  page: ReactElement,
  permissions: BucketPermissions,
  routes: Record<string, MockRoute> = {},
) {
  const api = mockS3Api({
    ...bucketRoute('demo'),
    [PERMISSIONS_ROUTE]: { body: permissions },
    ...routes,
  });
  renderSettingsRoute(s3Paths.editSetting('demo', settingId), [
    { path: s3Paths.editSettingPattern(settingId), element: page },
    { path: s3Paths.bucketPattern, element: <LocationProbe /> },
  ]);
  return { api, user: userEvent.setup() };
}

function saveButton(): HTMLElement {
  return screen.getByRole('button', { name: 'Save changes' });
}

async function expectPermissionsTab(): Promise<void> {
  await waitFor(() =>
    expect(screen.getByTestId('location')).toHaveTextContent('/s3/buckets/demo?tab=permissions'),
  );
}

describe('EditPublicAccessPage', () => {
  const ROUTE = 'PUT /api/s3/buckets/demo/public-access-block';

  it('should unlock the four settings and save them after the typed confirmation', async () => {
    // Arrange
    const { api, user } = setup('bpa', <EditPublicAccessPage />, createPermissions(), {
      [ROUTE]: NO_CONTENT,
    });
    await user.click(await screen.findByRole('checkbox', { name: /Block all public access/ }));
    await user.click(screen.getByRole('checkbox', { name: /granted through any access control/ }));

    // Act
    await user.click(saveButton());
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByPlaceholderText('confirm'), 'confirm');
    await user.click(within(dialog).getByRole('button', { name: 'Confirm' }));

    // Assert
    await expectPermissionsTab();
    expect(api.requestsTo(ROUTE)[0]?.body).toEqual({
      blockPublicAcls: false,
      ignorePublicAcls: true,
      blockPublicPolicy: false,
      restrictPublicBuckets: false,
    });
  });
});

describe('EditBucketPolicyPage', () => {
  const ROUTE = 'PUT /api/s3/buckets/demo/policy';

  it('should save the edited policy and return to the Permissions tab', async () => {
    // Arrange
    const { api, user } = setup('policy', <EditBucketPolicyPage />, createPermissions(), {
      [ROUTE]: NO_CONTENT,
    });
    fireEvent.change(await screen.findByLabelText('Policy'), { target: { value: '{"a":1}' } });

    // Act
    await user.click(saveButton());

    // Assert
    await expectPermissionsTab();
    expect(screen.getByText('Successfully edited bucket policy.')).toBeInTheDocument();
    expect(api.requestsTo(ROUTE)[0]?.body).toEqual({ policy: '{"a":1}' });
  });

  it('should keep Save disabled while the policy is empty or not valid JSON', async () => {
    // Arrange
    setup('policy', <EditBucketPolicyPage />, createPermissions());
    const editor = await screen.findByLabelText('Policy');

    // Assert
    expect(saveButton()).toBeDisabled();
    fireEvent.change(editor, { target: { value: '{"a":' } });
    expect(saveButton()).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Add new statement' })).toBeDisabled();
  });

  it('should add an empty statement to the policy', async () => {
    // Arrange
    const { user } = setup('policy', <EditBucketPolicyPage />, createPermissions());

    // Act
    await user.click(await screen.findByRole('button', { name: 'Add new statement' }));

    // Assert
    const editor = screen.getByLabelText<HTMLTextAreaElement>('Policy');
    expect(JSON.parse(editor.value)).toEqual({
      Version: '2012-10-17',
      Statement: [{ Sid: 'Statement1', Principal: {}, Effect: 'Allow', Action: [], Resource: [] }],
    });
  });

  it('should show the reason S3 refuses a policy and stay on the page', async () => {
    // Arrange
    const { user } = setup('policy', <EditBucketPolicyPage />, createPermissions(), {
      [ROUTE]: { status: 403, body: errorBody('AccessDenied', 'Public policies are blocked') },
    });
    fireEvent.change(await screen.findByLabelText('Policy'), { target: { value: '{}' } });

    // Act
    await user.click(saveButton());

    // Assert
    expect(await screen.findByText('Public policies are blocked')).toBeInTheDocument();
    expect(saveButton()).toBeEnabled();
  });
});

describe('EditObjectOwnershipPage', () => {
  const ROUTE = 'PUT /api/s3/buckets/demo/ownership';

  it('should ask to acknowledge that ACLs are restored before saving', async () => {
    // Arrange
    const { api, user } = setup('oo', <EditObjectOwnershipPage />, createPermissions(), {
      [ROUTE]: NO_CONTENT,
    });
    await user.click(await screen.findByRole('radio', { name: /ACLs enabled/ }));
    await user.click(screen.getByRole('radio', { name: /Object writer/ }));
    expect(saveButton()).toBeDisabled();
    await user.click(screen.getByRole('checkbox', { name: /I acknowledge that ACLs/ }));

    // Act
    await user.click(saveButton());

    // Assert
    await expectPermissionsTab();
    expect(api.requestsTo(ROUTE)[0]?.body).toEqual({ ownership: 'ObjectWriter' });
  });

  it('should not ask again on a bucket whose ACLs are enabled', async () => {
    // Arrange
    setup('oo', <EditObjectOwnershipPage />, aclsEnabled);

    // Act
    await screen.findByRole('radio', { name: /Object writer/ });

    // Assert
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(saveButton()).toBeEnabled();
  });
});

describe('EditBucketAclPage', () => {
  const ROUTE = 'PUT /api/s3/buckets/demo/acl';
  const OTHER_ACCOUNT_ID = 'c'.repeat(64);

  it('should ask to acknowledge public access, then save every grant', async () => {
    // Arrange
    const { api, user } = setup('acl', <EditBucketAclPage />, aclsEnabled, { [ROUTE]: NO_CONTENT });
    await user.click(
      await screen.findByRole('checkbox', { name: 'Everyone (public access): Objects List' }),
    );
    expect(saveButton()).toBeDisabled();
    await user.click(screen.getByRole('checkbox', { name: /I understand the effects/ }));
    await user.click(screen.getByRole('button', { name: 'Add grantee' }));
    await user.type(screen.getByLabelText('Canonical ID of account 1'), OTHER_ACCOUNT_ID);
    await user.click(screen.getByRole('checkbox', { name: 'Account 1: Bucket ACL Read' }));

    // Act
    await user.click(saveButton());

    // Assert
    await expectPermissionsTab();
    expect(api.requestsTo(ROUTE)[0]?.body).toEqual({
      grants: [
        ...OWNER_ONLY_ACL.grants,
        { grantee: 'everyone', canonicalId: null, permissions: ['READ'] },
        { grantee: 'account', canonicalId: OTHER_ACCOUNT_ID, permissions: ['READ_ACP'] },
      ],
    });
  });

  it('should refuse a malformed canonical ID and a row without permissions', async () => {
    // Arrange
    const { api, user } = setup('acl', <EditBucketAclPage />, aclsEnabled);
    await user.click(await screen.findByRole('button', { name: 'Add grantee' }));
    await user.type(screen.getByLabelText('Canonical ID of account 1'), 'not-a-canonical-id');
    await user.click(screen.getByRole('checkbox', { name: 'Account 1: Objects List' }));
    await user.click(screen.getByRole('button', { name: 'Add grantee' }));
    await user.type(screen.getByLabelText('Canonical ID of account 2'), OTHER_ACCOUNT_ID);

    // Act
    await user.click(saveButton());

    // Assert
    expect(
      screen.getByText('Enter the 64 hexadecimal characters of a canonical user ID.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Choose at least one permission for this account.'),
    ).toBeInTheDocument();
    expect(api.requestsTo(ROUTE)).toHaveLength(0);
  });

  it('should name an account row without a canonical ID and not save', async () => {
    // Arrange
    const { api, user } = setup('acl', <EditBucketAclPage />, aclsEnabled);
    await user.click(await screen.findByRole('button', { name: 'Add grantee' }));

    // Act
    await user.click(saveButton());

    // Assert
    expect(screen.getByText('Enter the canonical user ID of the account.')).toBeInTheDocument();
    expect(api.requestsTo(ROUTE)).toHaveLength(0);
  });

  it('should explain that ACLs are disabled instead of showing a form', async () => {
    // Arrange
    setup('acl', <EditBucketAclPage />, createPermissions());

    // Assert
    expect(await screen.findByText('ACLs are disabled for this bucket')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument();
  });
});

describe('EditCorsPage', () => {
  const ROUTE = 'PUT /api/s3/buckets/demo/cors';
  const EDITOR_NAME = 'Cross-origin resource sharing (CORS)';
  const rule = { AllowedMethods: ['GET'], AllowedOrigins: ['*'] };

  it('should save the rules', async () => {
    // Arrange
    const { api, user } = setup('cors', <EditCorsPage />, createPermissions(), {
      [ROUTE]: NO_CONTENT,
    });
    const editor = await screen.findByLabelText(EDITOR_NAME);
    fireEvent.change(editor, { target: { value: JSON.stringify([rule]) } });

    // Act
    await user.click(saveButton());

    // Assert
    await expectPermissionsTab();
    expect(api.requestsTo(ROUTE)[0]?.body).toEqual({ rules: [rule] });
  });

  it('should send no rules when the editor is cleared', async () => {
    // Arrange
    const permissions = createPermissions({
      cors: { status: 'ok', value: JSON.stringify([rule]) },
    });
    const { api, user } = setup('cors', <EditCorsPage />, permissions, { [ROUTE]: NO_CONTENT });
    fireEvent.change(await screen.findByLabelText(EDITOR_NAME), { target: { value: '' } });

    // Act
    await user.click(saveButton());

    // Assert
    await expectPermissionsTab();
    expect(api.requestsTo(ROUTE)[0]?.body).toEqual({ rules: [] });
  });

  it('should say in plain words which rule misses AllowedOrigins', async () => {
    // Arrange
    const { api } = setup('cors', <EditCorsPage />, createPermissions(), { [ROUTE]: NO_CONTENT });
    const editor = await screen.findByLabelText(EDITOR_NAME);

    // Act
    fireEvent.change(editor, { target: { value: JSON.stringify([{ AllowedMethods: ['GET'] }]) } });

    // Assert
    expect(
      screen.getByText(
        'Rule 1 needs "AllowedOrigins", a list such as ["https://www.example.com"].',
      ),
    ).toBeInTheDocument();
    expect(saveButton()).toBeDisabled();
    expect(api.requestsTo(ROUTE)).toHaveLength(0);
  });

  it('should refuse JSON that is not a list of rules', async () => {
    // Arrange
    setup('cors', <EditCorsPage />, createPermissions());

    // Act
    fireEvent.change(await screen.findByLabelText(EDITOR_NAME), { target: { value: '{}' } });

    // Assert
    expect(
      screen.getByText('The CORS configuration must be a JSON array of rules.'),
    ).toBeInTheDocument();
    expect(saveButton()).toBeDisabled();
  });
});
