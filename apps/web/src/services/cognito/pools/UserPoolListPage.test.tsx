import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  cognitoApiUrls,
  createUserPoolDetail,
  createUserPoolSummary,
  TEST_POOL_ID,
} from '../cognito-test-data';
import { daysAgo, OTHER_POOL_ID } from './pools-test-data';

const LIST_PATH = '/cognito/user-pools';
const TWO_WEEKS_IN_DAYS = 14;
const ordersPool = createUserPoolSummary({
  name: 'orders-pool',
  creationDate: daysAgo(TWO_WEEKS_IN_DAYS),
  // Relative to now, so the fixed fixture date cannot also read "2 weeks ago" on some days
  lastModifiedDate: daysAgo(1),
});
const accountsPool = createUserPoolSummary({ id: OTHER_POOL_ID, name: 'accounts-pool' });

function getRowOf(name: string): HTMLElement {
  const row = screen.getByRole('link', { name }).closest('tr');
  if (!row) throw new Error(`No table row for ${name}`);
  return row;
}

describe('UserPoolListPage', () => {
  it('should name the Regions of a pool with replicas', async () => {
    // Arrange
    const user = userEvent.setup();
    const pool = createUserPoolSummary({ replicaRegions: ['us-east-1', 'eu-west-1'] });
    mockApi({ [cognitoApiUrls.userPools]: { body: { userPools: [pool] } } });
    renderApp('/cognito/user-pools');

    // Act
    await user.click(await screen.findByRole('button', { name: 'Multi-Region' }));

    // Assert
    expect(await screen.findByText('Europe (Ireland)')).toBeVisible();
  });

  it('should list the pools sorted by name with their ID, Region and relative times', async () => {
    // Arrange
    mockApi({ [cognitoApiUrls.userPools]: { body: { userPools: [ordersPool, accountsPool] } } });

    // Act
    renderApp(LIST_PATH);

    // Assert
    expect(await screen.findByRole('link', { name: 'orders-pool' })).toHaveAttribute(
      'href',
      `/cognito/user-pools/${TEST_POOL_ID}/overview`,
    );
    const ordersRow = within(getRowOf('orders-pool'));
    expect(ordersRow.getByText(TEST_POOL_ID)).toBeInTheDocument();
    expect(ordersRow.getByText('Single-Region')).toBeInTheDocument();
    expect(ordersRow.getByText('2 weeks ago')).toBeInTheDocument();
    const names = screen.getAllByRole('rowheader').map((cell) => cell.textContent);
    expect(names).toEqual(['accounts-pool', 'orders-pool']);
    expect(screen.getByRole('heading', { level: 1, name: /User pools/ })).toHaveTextContent('(2)');
    expect(screen.getByRole('tab', { name: 'User pools' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  it('should filter the pools by ID', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ [cognitoApiUrls.userPools]: { body: { userPools: [ordersPool, accountsPool] } } });
    renderApp(LIST_PATH);
    await screen.findByRole('link', { name: 'orders-pool' });

    // Act
    await user.type(screen.getByPlaceholderText('Search user pools by name or ID'), 'OtherPool');

    // Assert
    expect(screen.getByRole('link', { name: 'accounts-pool' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'orders-pool' })).not.toBeInTheDocument();
  });

  it('should show the empty state with a create button', async () => {
    mockApi({ [cognitoApiUrls.userPools]: { body: { userPools: [] } } });

    renderApp(LIST_PATH);

    expect(await screen.findByText('No user pools')).toBeInTheDocument();
    expect(screen.getByText("You don't have any user pools in this Region.")).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Create user pool' })).toHaveLength(2);
  });

  it('should show the error with a retry button when the list fails', async () => {
    mockApi({
      [cognitoApiUrls.userPools]: { status: 503, body: errorBody('EMULATOR_UNREACHABLE', 'down') },
    });

    renderApp(LIST_PATH);

    expect(await screen.findByText('Failed to load user pools')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });

  it('should delete the selected pool once its name is typed', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    const fetchMock = mockApi({
      [cognitoApiUrls.userPools]: () => ({ body: { userPools: isDeleted ? [] : [ordersPool] } }),
      [cognitoApiUrls.userPool()]: { body: { userPool: createUserPoolDetail() } },
      [`DELETE ${cognitoApiUrls.userPool()}`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
    });
    renderApp(LIST_PATH);
    const radio = await screen.findByRole('radio', { name: 'Select orders-pool' });
    const deleteButton = screen.getByRole('button', { name: 'Delete' });
    expect(deleteButton).toBeDisabled();
    await user.click(radio);
    await user.click(deleteButton);
    const dialog = await screen.findByRole('dialog', { name: 'Delete user pool orders-pool?' });

    // Act
    await user.type(within(dialog).getByPlaceholderText('orders-pool'), 'orders-pool');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('User pool orders-pool deleted.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', cognitoApiUrls.userPool())).toHaveLength(1);
  });

  it('should keep the dialog open with the reason when deletion protection refuses', async () => {
    // Arrange
    const user = userEvent.setup();
    const message =
      'The user pool cannot be deleted because deletion protection is activated. Deletion protection must be inactivated first.';
    mockApi({
      [cognitoApiUrls.userPools]: { body: { userPools: [ordersPool] } },
      [cognitoApiUrls.userPool()]: { body: { userPool: createUserPoolDetail() } },
      [`DELETE ${cognitoApiUrls.userPool()}`]: {
        status: 400,
        body: errorBody('InvalidParameterException', message),
      },
    });
    renderApp(LIST_PATH);
    await user.click(await screen.findByRole('radio', { name: 'Select orders-pool' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete user pool orders-pool?' });

    // Act
    await user.type(within(dialog).getByPlaceholderText('orders-pool'), 'orders-pool');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await within(dialog).findByText(message)).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Delete user pool orders-pool?' })).toBeVisible();
  });

  it('should open the setup wizard from Create user pool', async () => {
    const user = userEvent.setup();
    mockApi({ [cognitoApiUrls.userPools]: { body: { userPools: [ordersPool] } } });
    renderApp(LIST_PATH);

    await user.click(await screen.findByRole('button', { name: 'Create user pool' }));

    expect(
      await screen.findByRole('heading', { name: 'Set up resources for your application' }),
    ).toBeInTheDocument();
  });

  it('should open the provisioned limits from its tab', async () => {
    const user = userEvent.setup();
    mockApi({
      [cognitoApiUrls.userPools]: { body: { userPools: [] } },
      [cognitoApiUrls.userPool()]: { body: { userPool: createUserPoolDetail() } },
    });
    renderApp(LIST_PATH);

    await user.click(await screen.findByRole('tab', { name: /Provisioned limits/ }));

    expect(
      await screen.findByRole('heading', { level: 1, name: /Provisioned limits/ }),
    ).toBeInTheDocument();
    expect(document.title).toBe('Provisioned limits | Cognito | us-east-1');
  });
});
