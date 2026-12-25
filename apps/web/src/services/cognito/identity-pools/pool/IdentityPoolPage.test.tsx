import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import {
  createIdentityPoolDetail,
  IDENTITY_POOL_PATH,
  IDENTITY_POOL_URL,
  OTHER_ROLE_ARN,
  poolRoute,
  ROLES_ROUTE,
  TEST_ROLE_ARN,
  trustPolicyRoute,
} from '../identity-pools-test-data';

const PROPERTIES_PATH = `${IDENTITY_POOL_PATH}?tab=identity-pool-properties`;
const BROWSER_PATH = `${IDENTITY_POOL_PATH}?tab=identity-browser`;
const IDENTITIES_URL = `${IDENTITY_POOL_URL}/identities`;
const FIRST_ID = 'us-east-1:aaaaaaaa-2222-4333-8444-555555555555';
const SECOND_ID = 'us-east-1:bbbbbbbb-2222-4333-8444-555555555555';

function identity(id: string, logins: string[] = []) {
  return { id, logins, creationDate: '2026-11-20T10:00:00.000Z', lastModifiedDate: null };
}

describe('IdentityPoolPage', () => {
  it('should show the providers, the roles and the state of guest access', async () => {
    mockApi(poolRoute());

    renderApp(IDENTITY_POOL_PATH);

    const oidcRow = (await screen.findByRole('link', { name: 'idp.example.com' })).closest('tr');
    expect(oidcRow).toHaveTextContent('Choose role with rules');
    expect(oidcRow).toHaveTextContent('Use custom mappings');
    expect(screen.getByRole('link', { name: 'lc-cog-signed-in' })).toHaveAttribute(
      'href',
      '/iam/roles/lc-cog-signed-in',
    );
    expect(screen.getByText('Inactive', { selector: 'span *, span' })).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Deactivate guest access' }),
    ).not.toBeInTheDocument();
  });

  it.each(['us-east-1:00000000-2222-4333-8444-555555555555', 'not a pool'])(
    'should say that the pool %s does not exist',
    async (id) => {
      const url = `/api/cognito/identity-pools/${encodeURIComponent(id)}`;
      mockApi({ [url]: { status: 404, body: errorBody('ResourceNotFoundException', 'none') } });

      renderApp(`/cognito/identity-pools/${encodeURIComponent(id)}`);

      expect(await screen.findByText('Identity pool not found')).toBeInTheDocument();
    },
  );

  it('should deactivate guest access after a confirmation', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...poolRoute({ allowUnauthenticatedIdentities: true }),
      [`PUT ${IDENTITY_POOL_URL}/guest-access`]: { status: 204 },
    });
    renderApp(IDENTITY_POOL_PATH);

    await user.click(await screen.findByRole('button', { name: 'Deactivate guest access' }));
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Deactivate' }),
    );

    expect(await screen.findByText('Guest access deactivated.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${IDENTITY_POOL_URL}/guest-access`)).toEqual([
      { active: false },
    ]);
  });

  it('should activate guest access with the role that the pool still has', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...poolRoute({ unauthenticatedRoleArn: OTHER_ROLE_ARN }),
      ...ROLES_ROUTE,
      [`PUT ${IDENTITY_POOL_URL}/guest-access`]: { status: 204 },
    });
    renderApp(`${IDENTITY_POOL_PATH}/guest-access/edit`);

    // The page says before the save that it opens the pool to guests
    expect(await screen.findByText('Guest access is inactive')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Activate guest access' }));

    expect(await screen.findByText('Guest access activated.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${IDENTITY_POOL_URL}/guest-access`)).toEqual([
      { active: true, loadedRoleArn: OTHER_ROLE_ARN },
    ]);
  });

  it('should send only the role of guests when guest access is on already', async () => {
    // Arrange
    const user = userEvent.setup();
    const url = `${IDENTITY_POOL_URL}/guest-access`;
    const fetchMock = mockApi({
      ...poolRoute({
        allowUnauthenticatedIdentities: true,
        unauthenticatedRoleArn: OTHER_ROLE_ARN,
      }),
      ...ROLES_ROUTE,
      [`PUT ${url}`]: { status: 204 },
    });
    renderApp(`${IDENTITY_POOL_PATH}/guest-access/edit`);

    // Act
    await user.click(await screen.findByRole('radio', { name: 'Create default role' }));
    await user.type(screen.getByLabelText('Role name'), 'lc-cog-guest');
    expect(screen.queryByText('Guest access is inactive')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert: "active" would open a pool that was closed to guests meanwhile
    expect(await screen.findByText('Guest role updated.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', url)).toEqual([
      { role: { mode: 'new', roleName: 'lc-cog-guest' } },
    ]);
  });

  it('should ask again before guests get a role that was replaced elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    const url = `${IDENTITY_POOL_URL}/guest-access`;
    const fetchMock = mockApi({
      ...ROLES_ROUTE,
      ...changedElsewhere({
        read: `GET ${IDENTITY_POOL_URL}`,
        save: `PUT ${url}`,
        before: {
          identityPool: createIdentityPoolDetail({ unauthenticatedRoleArn: OTHER_ROLE_ARN }),
        },
        after: {
          identityPool: createIdentityPoolDetail({ unauthenticatedRoleArn: TEST_ROLE_ARN }),
        },
      }),
    });
    renderApp(`${IDENTITY_POOL_PATH}/guest-access/edit`);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Activate guest access' }));
    expect(await screen.findByText(/It is lc-cog-signed-in now/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Activate guest access' }));

    // Assert
    expect(await screen.findByText('Guest access activated.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', url)).toEqual([
      { active: true, loadedRoleArn: OTHER_ROLE_ARN },
      {
        active: true,
        role: { mode: 'existing', roleArn: OTHER_ROLE_ARN },
        loadedRoleArn: TEST_ROLE_ARN,
      },
    ]);
  });

  it('should change only the role when guest access was activated elsewhere meanwhile', async () => {
    // Arrange
    const user = userEvent.setup();
    const url = `${IDENTITY_POOL_URL}/guest-access`;
    const fetchMock = mockApi({
      ...ROLES_ROUTE,
      ...changedElsewhere({
        read: `GET ${IDENTITY_POOL_URL}`,
        save: `PUT ${url}`,
        before: {
          identityPool: createIdentityPoolDetail({ unauthenticatedRoleArn: OTHER_ROLE_ARN }),
        },
        after: {
          identityPool: createIdentityPoolDetail({
            allowUnauthenticatedIdentities: true,
            unauthenticatedRoleArn: TEST_ROLE_ARN,
          }),
        },
      }),
    });
    renderApp(`${IDENTITY_POOL_PATH}/guest-access/edit`);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Activate guest access' }));
    await user.click(await screen.findByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Guest role updated.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', url)[1]).toEqual({
      role: { mode: 'existing', roleArn: OTHER_ROLE_ARN },
    });
  });

  it('should show a role name that is taken at its field until the name changes', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      ...poolRoute(),
      ...ROLES_ROUTE,
      [`PUT ${IDENTITY_POOL_URL}/authenticated-access`]: {
        status: 409,
        body: errorBody('EntityAlreadyExists', 'Role with name lc-cog-new already exists.'),
      },
    });
    renderApp(`${IDENTITY_POOL_PATH}/authenticated-access/edit`);
    await user.click(await screen.findByRole('radio', { name: 'Create default role' }));
    expect(screen.getByText(/After you save your changes, add permissions/)).toBeInTheDocument();
    await user.type(screen.getByLabelText('Role name'), 'lc-cog-new');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    const message = 'A role with the name lc-cog-new exists already. Enter another name.';
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.queryByText('Failed to save the role')).not.toBeInTheDocument();
    await user.type(screen.getByLabelText('Role name'), '-2');
    expect(screen.queryByText(message)).not.toBeInTheDocument();
  });

  it('should warn before a role without sts:TagSession serves an active claim mapping', async () => {
    const user = userEvent.setup();
    mockApi({
      ...poolRoute({ authenticatedRoleArn: OTHER_ROLE_ARN }),
      ...ROLES_ROUTE,
      ...trustPolicyRoute(['sts:AssumeRoleWithWebIdentity']),
    });
    renderApp(`${IDENTITY_POOL_PATH}/authenticated-access/edit`);

    await user.click(
      await screen.findByRole('button', { name: /^Existing role: Authenticated role/ }),
    );
    await user.click(await screen.findByRole('option', { name: 'lc-cog-signed-in' }));

    expect(await screen.findByText(/does not permit sts:TagSession/)).toBeInTheDocument();
  });

  it('should send a changed authenticated role, and nothing for the same role', async () => {
    const user = userEvent.setup();
    const url = `${IDENTITY_POOL_URL}/authenticated-access`;
    const fetchMock = mockApi({
      ...poolRoute(),
      ...ROLES_ROUTE,
      [`PUT ${url}`]: { status: 204 },
    });
    renderApp(`${IDENTITY_POOL_PATH}/authenticated-access/edit`);

    await user.click(await screen.findByRole('button', { name: 'Save changes' }));
    await user.click(await screen.findByRole('button', { name: 'Edit authenticated access' }));
    expect(getRequestBodies(fetchMock, 'PUT', url)).toEqual([]);
    await user.click(await screen.findByRole('radio', { name: 'Create default role' }));
    await user.type(screen.getByLabelText('Role name'), 'lc-cog-new');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Authenticated access updated.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', url)).toEqual([
      { role: { mode: 'new', roleName: 'lc-cog-new' } },
    ]);
    expect(TEST_ROLE_ARN).not.toBe(OTHER_ROLE_ARN);
  });

  describe('properties', () => {
    it('should send only the new name', async () => {
      const user = userEvent.setup();
      const fetchMock = mockApi({
        ...poolRoute(),
        [`PATCH ${IDENTITY_POOL_URL}`]: { status: 204 },
      });
      renderApp(PROPERTIES_PATH);

      await user.click(await screen.findByRole('button', { name: 'Edit identity pool name' }));
      const name = await screen.findByLabelText('Name');
      await user.clear(name);
      await user.type(name, 'renamed');
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      expect(await screen.findByText('Identity pool renamed to renamed.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PATCH', IDENTITY_POOL_URL)).toEqual([
        { name: 'renamed' },
      ]);
    });

    it('should close the basic flow dialog without a request when nothing changed', async () => {
      const user = userEvent.setup();
      const fetchMock = mockApi(poolRoute());
      renderApp(PROPERTIES_PATH);

      await user.click(
        await screen.findByRole('button', { name: 'Edit basic (classic) authentication' }),
      );
      await user.click(await screen.findByRole('button', { name: 'Save changes' }));

      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(getRequestBodies(fetchMock, 'PATCH', IDENTITY_POOL_URL)).toEqual([]);
    });

    it('should save the tags with those that the dialog was opened with', async () => {
      const user = userEvent.setup();
      const fetchMock = mockApi({
        ...poolRoute(),
        [`PUT ${IDENTITY_POOL_URL}/tags`]: { status: 204 },
      });
      renderApp(PROPERTIES_PATH);

      await user.click(await screen.findByRole('button', { name: 'Manage tags' }));
      const value = await screen.findByDisplayValue('test');
      await user.clear(value);
      await user.type(value, 'live');
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      await waitFor(() =>
        expect(getRequestBodies(fetchMock, 'PUT', `${IDENTITY_POOL_URL}/tags`)).toEqual([
          { tags: { stage: 'live' }, loaded: { stage: 'test' } },
        ]),
      );
    });
  });

  describe('identity browser', () => {
    it('should load more identities and delete the selected ones', async () => {
      const user = userEvent.setup();
      const fetchMock = mockApi({
        ...poolRoute(),
        [IDENTITIES_URL]: { body: { identities: [identity(FIRST_ID)], nextToken: 'more' } },
        [`${IDENTITIES_URL}?nextToken=more`]: {
          body: { identities: [identity(SECOND_ID, ['accounts.google.com'])], nextToken: null },
        },
        [`POST ${IDENTITIES_URL}/delete`]: { body: { unprocessedIdentityIds: [] } },
      });
      renderApp(BROWSER_PATH);

      expect((await screen.findByRole('link', { name: FIRST_ID })).closest('tr')).toHaveTextContent(
        'Guest',
      );
      await user.click(screen.getByRole('button', { name: 'Load more identities' }));
      expect(
        (await screen.findByRole('link', { name: SECOND_ID })).closest('tr'),
      ).toHaveTextContent('accounts.google.com');
      await user.click(screen.getByRole('checkbox', { name: 'Select all identities' }));
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      await user.click(
        within(screen.getByRole('dialog', { name: 'Delete 2 identities?' })).getByRole('button', {
          name: 'Delete',
        }),
      );

      expect(await screen.findByText('2 identities deleted.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', `${IDENTITIES_URL}/delete`)).toEqual([
        { identityIds: [FIRST_ID, SECOND_ID] },
      ]);
    });

    it('should show the developer user identifiers of an identity', async () => {
      const url = `${IDENTITIES_URL}/${encodeURIComponent(FIRST_ID)}`;
      mockApi({
        ...poolRoute(),
        [url]: {
          body: {
            identity: {
              ...identity(FIRST_ID, ['login.app']),
              developerUserIdentifiers: ['user-1'],
            },
          },
        },
      });

      renderApp(`${IDENTITY_POOL_PATH}/identities/${encodeURIComponent(FIRST_ID)}`);

      expect(await screen.findByText('user-1')).toBeInTheDocument();
      expect(screen.getByText('login.app')).toBeInTheDocument();
    });
  });
});
