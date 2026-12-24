import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { errorBody } from '../../../test/test-utils';
import { LocationProbe, renderSettingsRoute } from '../properties/render-settings-route';
import { s3Paths, type BucketSettingId } from '../s3-paths';
import { bucketRoute, mockS3Api, type MockRoute } from '../s3-test-utils';
import type { AccessControlList, BucketPermissions } from '../s3-types';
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

/** Somebody else changes the permissions while the page is open, so its first save is refused. */
function setupChangedElsewhere(
  settingId: BucketSettingId,
  page: ReactElement,
  saveRoute: string,
  { before, after }: { before: BucketPermissions; after: BucketPermissions },
) {
  const routes = changedElsewhere({ read: PERMISSIONS_ROUTE, save: saveRoute, before, after });
  return setup(settingId, page, before, routes as Record<string, MockRoute>);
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
    // The setting that stayed on is left out, so the save can't undo a change of it
    expect(api.requestsTo(ROUTE)[0]?.body).toEqual({
      blockPublicAcls: false,
      blockPublicPolicy: false,
      restrictPublicBuckets: false,
    });
  });

  it('should return to the tab without a request when nothing was changed', async () => {
    // Arrange
    const { api, user } = setup('bpa', <EditPublicAccessPage />, createPermissions(), {
      [ROUTE]: NO_CONTENT,
    });
    await screen.findByRole('checkbox', { name: /Block all public access/ });

    // Act
    await user.click(saveButton());

    // Assert
    await expectPermissionsTab();
    expect(api.requestsTo(ROUTE)).toHaveLength(0);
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
    expect(api.requestsTo(ROUTE)[0]?.body).toEqual({ policy: '{"a":1}', loaded: null });
  });

  it('should show the policy somebody else saved and replace it with the second save', async () => {
    // Arrange
    const { api, user } = setupChangedElsewhere('policy', <EditBucketPolicyPage />, ROUTE, {
      before: createPermissions({ policy: { status: 'ok', value: '{"a":1}' } }),
      after: createPermissions({ policy: { status: 'ok', value: '{"b":2}' } }),
    });
    fireEvent.change(await screen.findByLabelText('Policy'), { target: { value: '{"c":3}' } });

    // Act
    await user.click(saveButton());

    // Assert
    expect(await screen.findByText(/changed since you opened/)).toBeInTheDocument();
    expect(screen.getByLabelText('Policy')).toHaveValue('{"c":3}');
    await user.click(saveButton());
    await expectPermissionsTab();
    expect(api.requestsTo(ROUTE).map(({ body }) => body)).toEqual([
      { policy: '{"c":3}', loaded: '{"a":1}' },
      { policy: '{"c":3}', loaded: '{"b":2}' },
    ]);
  });

  it('should send nothing when the policy holds the same as before', async () => {
    // Arrange
    const policy = { status: 'ok', value: '{"a":1,"b":2}' } as const;
    const { api, user } = setup('policy', <EditBucketPolicyPage />, createPermissions({ policy }), {
      [ROUTE]: NO_CONTENT,
    });
    fireEvent.change(await screen.findByLabelText('Policy'), {
      target: { value: '{ "b": 2, "a": 1 }' },
    });

    // Act
    await user.click(saveButton());

    // Assert
    await expectPermissionsTab();
    expect(api.requestsTo(ROUTE)).toHaveLength(0);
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
      loaded: OWNER_ONLY_ACL,
    });
  });

  it('should keep the chosen grants when the list was changed elsewhere', async () => {
    // Arrange
    const LOGS = { grantee: 'log-delivery', canonicalId: null, permissions: ['WRITE'] } as const;
    const changedAcl: AccessControlList = {
      ...OWNER_ONLY_ACL,
      grants: [...OWNER_ONLY_ACL.grants, { ...LOGS, permissions: ['WRITE'] }],
    };
    const { api, user } = setupChangedElsewhere('acl', <EditBucketAclPage />, ROUTE, {
      before: aclsEnabled,
      after: { ...aclsEnabled, acl: { status: 'ok', value: changedAcl } },
    });
    const checkbox = await screen.findByRole('checkbox', {
      name: /^S3 log delivery.*: Objects Write$/,
    });
    await user.click(checkbox);
    await user.click(
      screen.getByRole('checkbox', { name: /^S3 log delivery.*: Bucket ACL Read$/ }),
    );

    // Act
    await user.click(saveButton());

    // Assert
    expect(await screen.findByText(/changed since you opened/)).toBeInTheDocument();
    expect(screen.getByText('S3 log delivery group: Objects Write')).toBeInTheDocument();
    expect(checkbox).toBeChecked();
    await user.click(saveButton());
    await expectPermissionsTab();
    expect(api.requestsTo(ROUTE).map(({ body }) => (body as { loaded: unknown }).loaded)).toEqual([
      OWNER_ONLY_ACL,
      changedAcl,
    ]);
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
    expect(api.requestsTo(ROUTE)[0]?.body).toEqual({ rules: [rule], loaded: null });
  });

  it('should show the rules somebody else saved and replace them with the second save', async () => {
    // Arrange
    const stored = JSON.stringify([rule]);
    const changed = JSON.stringify([{ ...rule, ID: 'changed-elsewhere' }]);
    const { api, user } = setupChangedElsewhere('cors', <EditCorsPage />, ROUTE, {
      before: createPermissions({ cors: { status: 'ok', value: stored } }),
      after: createPermissions({ cors: { status: 'ok', value: changed } }),
    });
    const entered = [{ ...rule, AllowedOrigins: ['https://example.com'] }];
    const editor = await screen.findByLabelText(EDITOR_NAME);
    fireEvent.change(editor, { target: { value: JSON.stringify(entered) } });

    // Act
    await user.click(saveButton());

    // Assert
    expect(await screen.findByText(/changed since you opened/)).toBeInTheDocument();
    expect(screen.getByText(/changed-elsewhere/)).toBeInTheDocument();
    expect(editor).toHaveValue(JSON.stringify(entered));
    await user.click(saveButton());
    await expectPermissionsTab();
    expect(api.requestsTo(ROUTE).map(({ body }) => body)).toEqual([
      { rules: entered, loaded: stored },
      { rules: entered, loaded: changed },
    ]);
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
    expect(api.requestsTo(ROUTE)[0]?.body).toEqual({
      rules: [],
      loaded: JSON.stringify([rule]),
    });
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
