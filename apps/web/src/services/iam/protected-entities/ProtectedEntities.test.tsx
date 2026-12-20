import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { mockApi, renderApp } from '../../../test/test-utils';
import {
  createAwsPolicy,
  createCustomerPolicy,
  createGroupSummary,
  createPolicyDetail,
  createRoleDetail,
  createRoleSummary,
  createUserDetail,
  createUserSummary,
  iamApiUrls,
} from '../iam-test-data';
import { PROTECTED_REASONS } from './protected-entities';

const SIGNING_USER = 'emulator';
const ADMINS_GROUP = 'admins';
const SIGNING_POLICY = createCustomerPolicy('playground-access');
const SERVICE_LINKED_ROLE = 'AWSServiceRoleForSupport';
const PROTECTED_ENTITIES_ROUTE = {
  '/api/iam/protected-entities': {
    body: {
      protectedEntities: {
        userName: SIGNING_USER,
        groupNames: [ADMINS_GROUP],
        policyArns: [SIGNING_POLICY.arn],
      },
    },
  },
};

/** Buttons render before the protected list loads, so wait for the lock. */
async function expectLocked(name: string): Promise<void> {
  await waitFor(() => {
    for (const button of screen.getAllByRole('button', { name })) {
      expect(button).toHaveAttribute('aria-disabled', 'true');
    }
  });
}

describe('identity Playground signs with', () => {
  it('should lock the permissions, groups and Delete of the signing user', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      ...PROTECTED_ENTITIES_ROUTE,
      [iamApiUrls.user(SIGNING_USER)]: {
        body: { user: createUserDetail(SIGNING_USER, { groupNames: [ADMINS_GROUP] }) },
      },
      [`${iamApiUrls.user(SIGNING_USER)}/policies`]: { body: { policies: [] } },
      [iamApiUrls.groups]: { body: { groups: [createGroupSummary(ADMINS_GROUP)] } },
    });

    // Act
    renderApp(`/iam/users/${SIGNING_USER}`);

    // Assert
    await expectLocked('Delete');
    await expectLocked('Add permissions');
    await user.click(screen.getByRole('button', { name: /Permissions boundary/ }));
    await expectLocked('Set permissions boundary');
    await user.click(screen.getByRole('tab', { name: 'Groups' }));
    await expectLocked('Add user to groups');
  });

  it('should explain why the signing user is locked', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      ...PROTECTED_ENTITIES_ROUTE,
      [iamApiUrls.user(SIGNING_USER)]: { body: { user: createUserDetail(SIGNING_USER) } },
      [`${iamApiUrls.user(SIGNING_USER)}/policies`]: { body: { policies: [] } },
    });
    renderApp(`/iam/users/${SIGNING_USER}`);

    await expectLocked('Delete');

    // Act
    await user.hover(screen.getByRole('button', { name: 'Delete' }));

    // Assert
    expect((await screen.findAllByText(PROTECTED_REASONS.user)).length).toBeGreaterThan(0);
  });

  it('should lock Edit and Delete of a policy that applies to the signing user', async () => {
    // Arrange
    mockApi({
      ...PROTECTED_ENTITIES_ROUTE,
      [iamApiUrls.policy(SIGNING_POLICY.arn)]: {
        body: { policy: createPolicyDetail(SIGNING_POLICY) },
      },
    });

    // Act
    renderApp(`/iam/policies/${encodeURIComponent(SIGNING_POLICY.arn)}`);

    // Assert
    await expectLocked('Delete');
    await expectLocked('Edit policy permissions');
  });

  it('should lock the signing user and its group in the Attach picker', async () => {
    // Arrange
    const user = userEvent.setup();
    const readOnly = createAwsPolicy('ReadOnlyAccess');
    mockApi({
      ...PROTECTED_ENTITIES_ROUTE,
      [iamApiUrls.policies]: { body: { policies: [readOnly] } },
      [`${iamApiUrls.policy(readOnly.arn)}/entities`]: { body: { entities: [] } },
      [iamApiUrls.roles]: { body: { roles: [] } },
      [iamApiUrls.users]: {
        body: { users: [createUserSummary(SIGNING_USER), createUserSummary('developer')] },
      },
      [iamApiUrls.groups]: { body: { groups: [createGroupSummary(ADMINS_GROUP)] } },
    });
    renderApp('/iam/policies');
    await user.click(await screen.findByRole('radio', { name: 'Select ReadOnlyAccess' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Attach' }));

    // Assert
    const dialog = await screen.findByRole('dialog', { name: 'Attach ReadOnlyAccess' });
    expect(await within(dialog).findByRole('checkbox', { name: 'Select emulator' })).toBeDisabled();
    expect(within(dialog).getByRole('checkbox', { name: 'Select admins' })).toBeDisabled();
    expect(within(dialog).getByRole('checkbox', { name: 'Select developer' })).toBeEnabled();
    expect(within(dialog).getByText(PROTECTED_REASONS.user)).toBeVisible();
  });

  it('should lock the signing user in the Add users picker of a group', async () => {
    // Arrange
    mockApi({
      ...PROTECTED_ENTITIES_ROUTE,
      [iamApiUrls.group('readers')]: { body: { group: createGroupSummary('readers') } },
      [iamApiUrls.users]: { body: { users: [createUserSummary(SIGNING_USER)] } },
    });

    // Act
    renderApp('/iam/groups/readers/users');

    // Assert
    expect(await screen.findByRole('checkbox', { name: 'Select emulator' })).toBeDisabled();
    expect(screen.getByText(PROTECTED_REASONS.user)).toBeVisible();
  });

  it('should lock the permissions, trust policy and Delete of a service-linked role', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      ...PROTECTED_ENTITIES_ROUTE,
      [iamApiUrls.role(SERVICE_LINKED_ROLE)]: {
        body: { role: createRoleDetail(SERVICE_LINKED_ROLE, { isServiceLinked: true }) },
      },
      [`${iamApiUrls.role(SERVICE_LINKED_ROLE)}/policies`]: { body: { policies: [] } },
    });

    // Act
    renderApp(`/iam/roles/${SERVICE_LINKED_ROLE}`);

    // Assert
    await expectLocked('Delete');
    await expectLocked('Add permissions');
    await user.click(screen.getByRole('tab', { name: 'Trust relationships' }));
    await expectLocked('Edit trust policy');
  });

  it('should lock Delete when the selected roles include a service-linked role', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      ...PROTECTED_ENTITIES_ROUTE,
      [iamApiUrls.roles]: {
        body: { roles: [createRoleSummary(SERVICE_LINKED_ROLE, { isServiceLinked: true })] },
      },
    });
    renderApp('/iam/roles');

    // Act
    await user.click(
      await screen.findByRole('checkbox', { name: `Select ${SERVICE_LINKED_ROLE}` }),
    );

    // Assert
    await expectLocked('Delete');
  });
});
