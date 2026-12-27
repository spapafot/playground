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
import { applicationsApiUrls } from '../applications/applications-test-data';
import { createReplica, replicasApiUrls } from '../replicas/replicas-test-data';
import {
  cognitoApiUrls,
  createUserPoolDetail,
  createUserPoolSummary,
  TEST_POOL_ID,
} from '../cognito-test-data';
import { poolsApiUrls } from './pools-test-data';

const OVERVIEW_PATH = `/cognito/user-pools/${TEST_POOL_ID}/overview`;
const POOL_NAME = 'lc-cog-test-pool';
const pool = createUserPoolDetail({ estimatedNumberOfUsers: 3 });

describe('OverviewPage', () => {
  it('should show the pool information with copy buttons and the emulator URLs', async () => {
    // Arrange
    mockApi({ [cognitoApiUrls.userPool()]: { body: { userPool: pool } } });

    // Act
    renderApp(OVERVIEW_PATH);

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: `Overview: ${POOL_NAME}` }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy User pool ID' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy ARN' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Copy OpenID Connect configuration URL' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy token signing key URL' })).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: (name) => name.startsWith(pool.openIdConfigurationUrl) }),
    ).toHaveAttribute('href', pool.openIdConfigurationUrl);
    expect(screen.getByRole('link', { name: 'Essentials' })).toHaveAttribute(
      'href',
      `/cognito/user-pools/${TEST_POOL_ID}/settings/feature-plan`,
    );
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('Current Region')).toBeInTheDocument();
    expect(document.title).toBe('Overview | lc-cog-test-pool | Cognito | us-east-1');
  });

  it('should link each recommendation to the page that configures it', async () => {
    mockApi({ [cognitoApiUrls.userPool()]: { body: { userPool: pool } } });

    renderApp(OVERVIEW_PATH);

    const base = `/cognito/user-pools/${TEST_POOL_ID}`;
    expect(await screen.findByRole('link', { name: 'Configure styles' })).toHaveAttribute(
      'href',
      `${base}/branding/managed-login`,
    );
    expect(screen.getByRole('link', { name: 'Configure' })).toHaveAttribute(
      'href',
      `${base}/authentication/sign-in`,
    );
    expect(screen.getByRole('link', { name: 'Edit MFA' })).toHaveAttribute(
      'href',
      `${base}/authentication/sign-in`,
    );
    expect(screen.getByRole('link', { name: 'Manage providers' })).toHaveAttribute(
      'href',
      `${base}/authentication/social-and-custom-providers`,
    );
    expect(screen.getByRole('link', { name: 'Add threat protection' })).toHaveAttribute(
      'href',
      `${base}/security/threat-protection`,
    );
    expect(screen.getByRole('link', { name: 'Go to App clients' })).toHaveAttribute(
      'href',
      `${base}/applications/app-clients`,
    );
  });

  it('should name the Regions of the replicas', async () => {
    mockApi({
      [cognitoApiUrls.userPool()]: { body: { userPool: pool } },
      [replicasApiUrls.replicas()]: {
        body: {
          replicas: [
            createReplica(),
            createReplica({ regionName: 'eu-west-1', role: 'SECONDARY' }),
          ],
        },
      },
    });

    renderApp(OVERVIEW_PATH);

    expect(await screen.findByText('Europe (Ireland)')).toHaveTextContent(
      'Europe (Ireland) - Secondary',
    );
    expect(screen.getByText('US East (N. Virginia)')).toHaveTextContent('- Primary');
    expect(screen.getByRole('link', { name: 'Create a replica user pool' })).toHaveAttribute(
      'href',
      `/cognito/user-pools/${TEST_POOL_ID}/settings/multi-region-replication`,
    );
  });

  it('should link to the quick setup guide of an app client', async () => {
    mockApi({
      [cognitoApiUrls.userPool()]: { body: { userPool: pool } },
      [applicationsApiUrls.appClients]: {
        body: { appClients: [{ clientId: 'client-1', clientName: 'orders web' }] },
      },
    });

    renderApp(OVERVIEW_PATH);

    const clientPath = `/cognito/user-pools/${TEST_POOL_ID}/applications/app-clients/client-1`;
    expect(await screen.findByRole('link', { name: 'orders web' })).toHaveAttribute(
      'href',
      clientPath,
    );
    expect(screen.getByRole('link', { name: 'View quick setup guide' })).toHaveAttribute(
      'href',
      `${clientPath}/quick-setup-guide`,
    );
  });

  it('should rename the pool from the Rename dialog', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [cognitoApiUrls.userPool()]: { body: { userPool: pool } },
      [`PATCH ${poolsApiUrls.name()}`]: { status: 204 },
    });
    renderApp(OVERVIEW_PATH);
    await user.click(await screen.findByRole('button', { name: 'Rename' }));
    const dialog = await screen.findByRole('dialog', { name: 'Rename user pool' });
    const input = within(dialog).getByRole('textbox', { name: 'User pool name' });

    // Act
    await user.clear(input);
    await user.type(input, 'orders pool');
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('User pool renamed to orders pool.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', poolsApiUrls.name())).toEqual([
      { name: 'orders pool' },
    ]);
  });

  it('should show in the dialog why a new name was refused', async () => {
    // Arrange
    const user = userEvent.setup();
    const message = 'The user pool is being updated.';
    mockApi({
      [cognitoApiUrls.userPool()]: { body: { userPool: pool } },
      [`PATCH ${poolsApiUrls.name()}`]: {
        status: 400,
        body: errorBody('InvalidParameterException', message),
      },
    });
    renderApp(OVERVIEW_PATH);
    await user.click(await screen.findByRole('button', { name: 'Rename' }));
    const dialog = await screen.findByRole('dialog', { name: 'Rename user pool' });
    await user.type(within(dialog).getByRole('textbox', { name: 'User pool name' }), ' 2');

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    // Assert
    await expectErrorInDialog('Rename user pool', {
      header: 'Failed to rename user pool',
      message,
    });
  });

  it('should refuse a name with characters user pool names cannot hold', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({ [cognitoApiUrls.userPool()]: { body: { userPool: pool } } });
    renderApp(OVERVIEW_PATH);
    await user.click(await screen.findByRole('button', { name: 'Rename' }));
    const dialog = await screen.findByRole('dialog', { name: 'Rename user pool' });
    const input = within(dialog).getByRole('textbox', { name: 'User pool name' });

    // Act
    await user.clear(input);
    await user.type(input, 'orders (prod)');
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await within(dialog).findByText(
        'Names may only contain alphanumeric characters, spaces, and the following special characters: + = , . @ -',
      ),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', poolsApiUrls.name())).toHaveLength(0);
  });

  it('should delete the pool and return to the list', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [cognitoApiUrls.userPool()]: { body: { userPool: pool } },
      [`DELETE ${cognitoApiUrls.userPool()}`]: { status: 204 },
      [cognitoApiUrls.userPools]: {
        body: { userPools: [createUserPoolSummary({ id: 'us-east-1_Left', name: 'left' })] },
      },
    });
    renderApp(OVERVIEW_PATH);
    await user.click(await screen.findByRole('button', { name: 'Delete user pool' }));
    const dialog = await screen.findByRole('dialog', { name: `Delete user pool ${POOL_NAME}?` });

    // Act
    await user.type(within(dialog).getByPlaceholderText(POOL_NAME), POOL_NAME);
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByRole('link', { name: 'left' })).toBeInTheDocument();
    expect(screen.getByText(`User pool ${POOL_NAME} deleted.`)).toBeInTheDocument();
  });

  it('should say when the pool does not exist', async () => {
    mockApi({
      [cognitoApiUrls.userPool()]: {
        status: 404,
        body: errorBody('ResourceNotFoundException', 'User pool does not exist.'),
      },
    });

    renderApp(OVERVIEW_PATH);

    expect(await screen.findByText('User pool not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to user pools' })).toHaveAttribute(
      'href',
      '/cognito/user-pools',
    );
  });
});
