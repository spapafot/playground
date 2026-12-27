import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  expectErrorInDialog,
  getRequestBodies,
  mockApi,
  renderApp,
} from '../../../test/test-utils';
import { cognitoApiUrls, createUserPoolDetail, TEST_POOL_ID } from '../cognito-test-data';
import { poolsApiUrls } from './pools-test-data';

const TAGS_PATH = `/cognito/user-pools/${TEST_POOL_ID}/settings/tags`;

describe('PoolTagsPage', () => {
  it('should list the pool tags', async () => {
    mockApi({
      [cognitoApiUrls.userPool()]: { body: { userPool: createUserPoolDetail() } },
      [poolsApiUrls.tags()]: { body: { tags: { team: 'orders', env: '' } } },
    });

    renderApp(TAGS_PATH);

    expect(await screen.findByRole('rowheader', { name: 'team' })).toBeInTheDocument();
    expect(screen.getByText('orders')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: /Tags/ })).toHaveTextContent('(2)');
    expect(document.title).toBe('Tags | lc-cog-test-pool | Cognito | us-east-1');
  });

  it('should show the empty state when the pool has no tags', async () => {
    mockApi({
      [cognitoApiUrls.userPool()]: { body: { userPool: createUserPoolDetail() } },
      [poolsApiUrls.tags()]: { body: { tags: {} } },
    });

    renderApp(TAGS_PATH);

    expect(await screen.findByText('This user pool does not have any tags.')).toBeInTheDocument();
  });

  it('should save the edited tags from Manage tags', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [cognitoApiUrls.userPool()]: { body: { userPool: createUserPoolDetail() } },
      [poolsApiUrls.tags()]: { body: { tags: { team: 'orders' } } },
      [`PUT ${poolsApiUrls.tags()}`]: { status: 204 },
    });
    renderApp(TAGS_PATH);
    await user.click(await screen.findByRole('button', { name: 'Manage tags' }));
    const dialog = await screen.findByRole('dialog', { name: 'Manage tags' });

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Add new tag' }));
    const keys = within(dialog).getAllByPlaceholderText('Enter key');
    await user.type(keys[1] as HTMLElement, 'env');
    await user.type(within(dialog).getAllByPlaceholderText('Enter value')[1] as HTMLElement, 'dev');
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText('Tags for user pool lc-cog-test-pool updated successfully.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', poolsApiUrls.tags())).toEqual([
      { tags: { team: 'orders', env: 'dev' }, loaded: { team: 'orders' } },
    ]);
  });

  it('should show the tags of AWS apart and leave them out of the save', async () => {
    // Arrange
    const user = userEvent.setup();
    const tags = { 'aws:cloudformation:stack-name': 'users', team: 'orders' };
    const fetchMock = mockApi({
      [cognitoApiUrls.userPool()]: { body: { userPool: createUserPoolDetail() } },
      [poolsApiUrls.tags()]: { body: { tags } },
      [`PUT ${poolsApiUrls.tags()}`]: { status: 204 },
    });
    renderApp(TAGS_PATH);
    await user.click(await screen.findByRole('button', { name: 'Manage tags' }));
    const dialog = await screen.findByRole('dialog', { name: 'Manage tags' });
    expect(await within(dialog).findByText('Tags of AWS services')).toBeInTheDocument();
    await user.type(within(dialog).getByDisplayValue('orders'), '-2');

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByText('Tags for user pool lc-cog-test-pool updated successfully.');
    expect(getRequestBodies(fetchMock, 'PUT', poolsApiUrls.tags())).toEqual([
      { tags: { team: 'orders-2' }, loaded: tags },
    ]);
  });

  it('should close without a request when no tag changed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [cognitoApiUrls.userPool()]: { body: { userPool: createUserPoolDetail() } },
      [poolsApiUrls.tags()]: { body: { tags: { team: 'orders' } } },
    });
    renderApp(TAGS_PATH);
    await user.click(await screen.findByRole('button', { name: 'Manage tags' }));
    const dialog = await screen.findByRole('dialog', { name: 'Manage tags' });

    // Act
    await user.click(await within(dialog).findByRole('button', { name: 'Save changes' }));

    // Assert
    expect(screen.queryByRole('dialog', { name: 'Manage tags' })).not.toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', poolsApiUrls.tags())).toEqual([]);
  });

  it('should show why the tags were refused in the dialog', async () => {
    // Arrange
    const user = userEvent.setup();
    const message = 'You have exceeded the number of tags.';
    mockApi({
      [cognitoApiUrls.userPool()]: { body: { userPool: createUserPoolDetail() } },
      [poolsApiUrls.tags()]: { body: { tags: { team: 'orders' } } },
      [`PUT ${poolsApiUrls.tags()}`]: {
        status: 400,
        body: errorBody('InvalidParameterException', message),
      },
    });
    renderApp(TAGS_PATH);
    await user.click(await screen.findByRole('button', { name: 'Manage tags' }));
    const dialog = await screen.findByRole('dialog', { name: 'Manage tags' });
    await user.type(await within(dialog).findByDisplayValue('orders'), '-2');

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    // Assert
    await expectErrorInDialog('Manage tags', { header: 'Failed to update tags', message });
  });

  it('should refuse repeated tag keys', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [cognitoApiUrls.userPool()]: { body: { userPool: createUserPoolDetail() } },
      [poolsApiUrls.tags()]: { body: { tags: { team: 'orders' } } },
    });
    renderApp(TAGS_PATH);
    await user.click(await screen.findByRole('button', { name: 'Manage tags' }));
    const dialog = await screen.findByRole('dialog', { name: 'Manage tags' });

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Add new tag' }));
    await user.type(within(dialog).getAllByPlaceholderText('Enter key')[1] as HTMLElement, 'team');
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await within(dialog).findByText('Tag keys must be unique.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', poolsApiUrls.tags())).toHaveLength(0);
  });
});
