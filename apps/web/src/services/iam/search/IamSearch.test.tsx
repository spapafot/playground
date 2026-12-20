import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { mockApi, renderApp } from '../../../test/test-utils';
import {
  createCustomerPolicy,
  createGroupSummary,
  createRoleSummary,
  createUserSummary,
  iamApiUrls,
} from '../iam-test-data';
import { PROVIDERS_URL } from '../identity-providers/identity-providers-test-data';

const EMPTY_SUMMARY = {
  summary: { users: 0, groups: 0, roles: 0, policies: 0, identityProviders: 0 },
};

function mockIamLists(): ReturnType<typeof mockApi> {
  return mockApi({
    [iamApiUrls.summary]: { body: EMPTY_SUMMARY },
    '/api/iam/account-alias': { body: { alias: null } },
    [iamApiUrls.roles]: { body: { roles: [createRoleSummary('orders-role')] } },
    [iamApiUrls.policies]: { body: { policies: [createCustomerPolicy('orders-policy')] } },
    [iamApiUrls.users]: { body: { users: [createUserSummary('alice')] } },
    [iamApiUrls.groups]: { body: { groups: [createGroupSummary('admins')] } },
    [PROVIDERS_URL]: { body: { identityProviders: [] } },
  });
}

function listRequests(fetchMock: ReturnType<typeof mockApi>): string[] {
  return fetchMock.mock.calls
    .map(([url]) => String(url))
    .filter((url) => url.endsWith('/roles') || url.endsWith('/policies'));
}

describe('IamSearch', () => {
  it('should load no resource lists until something is typed', async () => {
    // Arrange
    const fetchMock = mockIamLists();

    // Act
    renderApp('/iam/dashboard');

    // Assert
    expect(await screen.findByRole('combobox', { name: 'Search IAM' })).toBeVisible();
    expect(listRequests(fetchMock)).toEqual([]);
  });

  it('should say so when nothing matches', async () => {
    // Arrange
    const user = userEvent.setup();
    mockIamLists();
    renderApp('/iam/dashboard');

    // Act
    await user.type(await screen.findByRole('combobox', { name: 'Search IAM' }), 'zzz');

    // Assert
    expect(await screen.findByText('No matching IAM resources')).toBeVisible();
  });

  it('should open the matching resource that is chosen', async () => {
    // Arrange
    const user = userEvent.setup();
    mockIamLists();
    renderApp('/iam/dashboard');

    // Act
    await user.type(await screen.findByRole('combobox', { name: 'Search IAM' }), 'orders');
    await user.click(await screen.findByRole('option', { name: 'orders-policy' }));

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: 'orders-policy' })).toBeVisible();
    expect(screen.getByRole('combobox', { name: 'Search IAM' })).toHaveValue('');
  });

  it('should group the matches by resource type', async () => {
    // Arrange
    const user = userEvent.setup();
    mockIamLists();
    renderApp('/iam/dashboard');

    // Act
    await user.type(await screen.findByRole('combobox', { name: 'Search IAM' }), 'orders');

    // Assert
    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'orders-role' })).toBeInTheDocument();
    });
    expect(screen.getByText('Roles (1)')).toBeInTheDocument();
    expect(screen.getByText('Policies (1)')).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'alice' })).not.toBeInTheDocument();
  });
});
