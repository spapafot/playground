import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  createAwsPolicy,
  createCustomerPolicy,
  createGroupSummary,
  createUserSummary,
  iamApiUrls,
} from '../iam-test-data';

const POLICIES_PATH = '/iam/policies';

const administratorAccess = createAwsPolicy('AdministratorAccess', { attachmentCount: 4 });
const viewOnly = createAwsPolicy('ViewOnlyAccess', { path: '/job-function/' });
const ordersPolicy = createCustomerPolicy('orders-policy', { description: 'Orders access' });

function getRowOf(policyName: string): HTMLElement {
  const row = screen.getByRole('link', { name: policyName }).closest('tr');
  if (!row) throw new Error(`No table row for ${policyName}`);
  return row;
}

function mockPolicies(extraRoutes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [iamApiUrls.policies]: { body: { policies: [administratorAccess, viewOnly, ordersPolicy] } },
    ...extraRoutes,
  });
}

describe('PolicyListPage', () => {
  it('should show each policy with its type, use and description', async () => {
    // Arrange
    mockPolicies();

    // Act
    renderApp(POLICIES_PATH);

    // Assert
    expect(await screen.findByRole('link', { name: 'AdministratorAccess' })).toHaveAttribute(
      'href',
      `/iam/policies/${encodeURIComponent(administratorAccess.arn)}`,
    );
    expect(
      within(getRowOf('AdministratorAccess')).getByText('Permissions policy (4)'),
    ).toBeVisible();
    expect(
      within(getRowOf('ViewOnlyAccess')).getByText('AWS managed - job function'),
    ).toBeVisible();
    expect(within(getRowOf('orders-policy')).getByText('Orders access')).toBeVisible();
    expect(within(getRowOf('orders-policy')).getByText('None')).toBeVisible();
  });

  it('should narrow the list with Filter by Type', async () => {
    // Arrange
    const user = userEvent.setup();
    mockPolicies();
    renderApp(POLICIES_PATH);
    await screen.findByRole('link', { name: 'AdministratorAccess' });

    // Act
    await user.click(screen.getByRole('button', { name: /Filter by Type/ }));
    await user.click(await screen.findByRole('option', { name: 'Customer managed' }));

    // Assert
    expect(screen.getByRole('link', { name: 'orders-policy' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'AdministratorAccess' })).not.toBeInTheDocument();
  });

  it('should only let customer managed policies be deleted', async () => {
    // Arrange
    const user = userEvent.setup();
    mockPolicies();
    renderApp(POLICIES_PATH);

    // Act
    await user.click(await screen.findByRole('radio', { name: 'Select AdministratorAccess' }));

    // Assert
    expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled();
    await user.click(screen.getByRole('radio', { name: 'Select orders-policy' }));
    expect(screen.getByRole('button', { name: 'Delete' })).toBeEnabled();
  });

  it('should delete the selected policy once its name is typed', async () => {
    // Arrange
    const user = userEvent.setup();
    const policyPath = iamApiUrls.policy(ordersPolicy.arn);
    const fetchMock = mockPolicies({ [`DELETE ${policyPath}`]: { status: 204 } });
    renderApp(POLICIES_PATH);
    await user.click(await screen.findByRole('radio', { name: 'Select orders-policy' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete orders-policy?' });

    // Act
    await user.type(within(dialog).getByPlaceholderText('orders-policy'), 'orders-policy');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Policy orders-policy deleted.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', policyPath)).toHaveLength(1);
  });

  it('should keep the success message after the deleted policy leaves the list', async () => {
    // Arrange
    const user = userEvent.setup();
    const policyPath = iamApiUrls.policy(ordersPolicy.arn);
    let policies = [administratorAccess, viewOnly, ordersPolicy];
    mockApi({
      [iamApiUrls.policies]: () => ({ body: { policies } }),
      [`DELETE ${policyPath}`]: () => {
        policies = [administratorAccess, viewOnly];
        return { status: 204 };
      },
    });
    renderApp(POLICIES_PATH);
    await user.click(await screen.findByRole('radio', { name: 'Select orders-policy' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete orders-policy?' });

    // Act
    await user.type(within(dialog).getByPlaceholderText('orders-policy'), 'orders-policy');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Policy orders-policy deleted.')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByRole('link', { name: 'orders-policy' })).not.toBeInTheDocument();
    });
    expect(screen.getByText('Policy orders-policy deleted.')).toBeInTheDocument();
  });

  it('should set the selected policy as the permissions boundary from Actions', async () => {
    // Arrange
    const user = userEvent.setup();
    const boundaryPath = `${iamApiUrls.user('developer')}/permissions-boundary`;
    const fetchMock = mockPolicies({
      [`${iamApiUrls.policy(ordersPolicy.arn)}/entities?usage=PermissionsBoundary`]: {
        body: { entities: [] },
      },
      [iamApiUrls.roles]: { body: { roles: [] } },
      [iamApiUrls.users]: { body: { users: [createUserSummary('developer')] } },
      [iamApiUrls.groups]: { body: { groups: [createGroupSummary('readers')] } },
      [`PUT ${boundaryPath}`]: { status: 204 },
    });
    renderApp(POLICIES_PATH);
    await user.click(await screen.findByRole('radio', { name: 'Select orders-policy' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Set as permissions boundary' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Set orders-policy as a permissions boundary',
    });
    expect(within(dialog).queryByText('readers')).not.toBeInTheDocument();
    await user.click(await within(dialog).findByRole('checkbox', { name: 'Select developer' }));
    await user.click(within(dialog).getByRole('button', { name: 'Set boundary' }));

    // Assert
    expect(
      await screen.findByText('Set orders-policy as the permissions boundary of developer.'),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', boundaryPath)).toEqual([
      { policyArn: ordersPolicy.arn },
    ]);
  });

  it('should detach the selected policy from the entities picked in Actions', async () => {
    // Arrange
    const user = userEvent.setup();
    const detachPath = `${iamApiUrls.role('lambda-role')}/policies/${encodeURIComponent(
      administratorAccess.arn,
    )}`;
    const fetchMock = mockPolicies({
      [`${iamApiUrls.policy(administratorAccess.arn)}/entities`]: {
        body: { entities: [{ name: 'lambda-role', id: 'AROA1', type: 'Role' }] },
      },
      [`DELETE ${detachPath}`]: { status: 204 },
    });
    renderApp(POLICIES_PATH);
    await user.click(await screen.findByRole('radio', { name: 'Select AdministratorAccess' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Detach' }));
    const dialog = await screen.findByRole('dialog', { name: 'Detach AdministratorAccess' });
    await user.click(await within(dialog).findByRole('checkbox', { name: 'Select lambda-role' }));
    await user.click(within(dialog).getByRole('button', { name: 'Detach policy' }));

    // Assert
    expect(await screen.findByText('Detached AdministratorAccess from lambda-role.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'DELETE', detachPath)).toHaveLength(1);
  });
});
