import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { mockApi, renderApp } from '../../../test/test-utils';
import {
  cognitoApiUrls,
  createUserPoolDetail,
  createUserPoolSummary,
  TEST_POOL_ID,
} from '../cognito-test-data';
import { OTHER_POOL_ID } from '../pools/pools-test-data';

function getSideNavigation() {
  return within(screen.getByRole('navigation', { name: 'Service navigation' }));
}

function getBreadcrumbs() {
  return within(screen.getByRole('navigation', { name: 'Breadcrumbs' }));
}

describe('Cognito pool navigation', () => {
  it('should show the pool sections with the current page active', async () => {
    // Arrange
    mockApi({ [cognitoApiUrls.userPool()]: { body: { userPool: createUserPoolDetail() } } });

    // Act
    renderApp(`/cognito/user-pools/${TEST_POOL_ID}/user-management/users`);

    // Assert
    const sideNavigation = getSideNavigation();
    expect(
      await sideNavigation.findByRole('button', { name: 'Current user pool lc-cog-test-pool' }),
    ).toBeVisible();
    expect(sideNavigation.getByRole('link', { name: 'View all' })).toHaveAttribute(
      'href',
      '/cognito/user-pools',
    );
    expect(sideNavigation.getByRole('link', { name: 'Users' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(sideNavigation.getByRole('link', { name: 'Overview' })).not.toHaveAttribute(
      'aria-current',
    );
  });

  it('should leave out the items Playground does not build', async () => {
    mockApi({ [cognitoApiUrls.userPool()]: { body: { userPool: createUserPoolDetail() } } });

    renderApp(`/cognito/user-pools/${TEST_POOL_ID}/overview`);

    const sideNavigation = getSideNavigation();
    await sideNavigation.findByRole('button', { name: 'Current user pool lc-cog-test-pool' });
    for (const name of ['MCP auth', 'Multi-Region replication', 'Point-in-time recovery']) {
      expect(sideNavigation.queryByRole('link', { name })).not.toBeInTheDocument();
    }
    expect(sideNavigation.getByRole('link', { name: 'Identity pools' })).toHaveAttribute(
      'href',
      '/cognito/identity-pools',
    );
  });

  it('should open the overview of another pool that is chosen', async () => {
    // Arrange
    const user = userEvent.setup();
    const other = { id: OTHER_POOL_ID, name: 'lc-cog-other-pool' };
    const fetchMock = mockApi({
      [cognitoApiUrls.userPool()]: { body: { userPool: createUserPoolDetail() } },
      [cognitoApiUrls.userPool(OTHER_POOL_ID)]: { body: { userPool: createUserPoolDetail(other) } },
      [cognitoApiUrls.userPools]: {
        body: { userPools: [createUserPoolSummary(), createUserPoolSummary(other)] },
      },
    });
    renderApp(`/cognito/user-pools/${TEST_POOL_ID}/user-management/groups`);
    const trigger = await getSideNavigation().findByRole('button', {
      name: 'Current user pool lc-cog-test-pool',
    });
    expect(fetchMock).not.toHaveBeenCalledWith(cognitoApiUrls.userPools, expect.anything());

    // Act
    await user.click(trigger);
    await user.click(await screen.findByRole('option', { name: /lc-cog-other-pool/ }));

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Overview: lc-cog-other-pool' }),
    ).toBeVisible();
    expect(
      getSideNavigation().getByRole('button', { name: 'Current user pool lc-cog-other-pool' }),
    ).toBeVisible();
  });

  it('should have no pool switcher on the lists', async () => {
    mockApi({ [cognitoApiUrls.userPools]: { body: { userPools: [] } } });

    renderApp('/cognito/user-pools');

    expect(await getSideNavigation().findByRole('link', { name: 'User pools' })).toBeVisible();
    expect(getSideNavigation().queryByText('Current user pool')).not.toBeInTheDocument();
  });

  it('should show the pool name in the breadcrumbs once loaded', async () => {
    mockApi({ [cognitoApiUrls.userPool()]: { body: { userPool: createUserPoolDetail() } } });

    renderApp(`/cognito/user-pools/${TEST_POOL_ID}/user-management/groups`);

    const breadcrumbs = getBreadcrumbs();
    expect(await breadcrumbs.findByRole('link', { name: 'lc-cog-test-pool' })).toHaveAttribute(
      'href',
      `/cognito/user-pools/${TEST_POOL_ID}/overview`,
    );
    expect(breadcrumbs.getByRole('link', { name: 'User pools' })).toBeInTheDocument();
  });

  it('should open the overview for the bare pool path', async () => {
    mockApi({ [cognitoApiUrls.userPool()]: { body: { userPool: createUserPoolDetail() } } });

    renderApp(`/cognito/user-pools/${TEST_POOL_ID}`);

    // The link renders before the redirect lands, so wait for it to become the current page
    const overviewLink = await getSideNavigation().findByRole('link', { name: 'Overview' });
    await waitFor(() => expect(overviewLink).toHaveAttribute('aria-current', 'page'));
  });
});
