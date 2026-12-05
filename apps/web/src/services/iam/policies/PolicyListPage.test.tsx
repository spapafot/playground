import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createAwsPolicy, createCustomerPolicy, iamApiUrls } from '../iam-test-data';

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
});
