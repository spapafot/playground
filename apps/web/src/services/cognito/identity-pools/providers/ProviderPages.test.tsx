import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../../test/changed-elsewhere';
import { getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import type { ConnectedProvider } from '../identity-pool-types';
import {
  createIdentityPoolDetail,
  GOOGLE_PROVIDER,
  IDENTITY_POOL_PATH,
  IDENTITY_POOL_URL,
  OIDC_PROVIDER,
  poolRoute,
  ROLES_ROUTE,
  TEST_OIDC_ARN,
  trustPolicyRoute,
} from '../identity-pools-test-data';

const OIDC_PATH = `${IDENTITY_POOL_PATH}/providers/${encodeURIComponent(TEST_OIDC_ARN)}`;
const OIDC_URL = `${IDENTITY_POOL_URL}/providers/${encodeURIComponent(TEST_OIDC_ARN)}`;
const GOOGLE_PATH = `${IDENTITY_POOL_PATH}/providers/accounts.google.com`;
const GOOGLE_URL = `${IDENTITY_POOL_URL}/providers/accounts.google.com`;

describe('AddProviderPage', () => {
  it('should add a user pool and offer no second app ID of one social provider', async () => {
    const user = userEvent.setup();
    const url = `${IDENTITY_POOL_URL}/providers`;
    const fetchMock = mockApi({
      ...poolRoute(),
      ...ROLES_ROUTE,
      '/api/cognito/user-pools': { body: { userPools: [] } },
      '/api/cognito/user-pools/us-east-1_TestPool1/app-clients': { body: { appClients: [] } },
      [`POST ${url}`]: { status: 201, body: { provider: { key: 'new' } } },
    });
    renderApp(`${IDENTITY_POOL_PATH}/providers/add`);

    expect(await screen.findByRole('radio', { name: /^Google/ })).toBeDisabled();
    await user.type(screen.getByLabelText('User pool ID'), 'us-east-1_TestPool1');
    await user.type(screen.getByLabelText('App client ID'), '1client');
    await user.click(screen.getByRole('button', { name: 'Add identity provider' }));

    expect(
      await screen.findByText('Identity provider Amazon Cognito user pool added.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', url)).toEqual([
      {
        kind: 'cognito',
        userPoolId: 'us-east-1_TestPool1',
        clientId: '1client',
        roleMapping: null,
        claimMapping: { mode: 'inactive', tags: {} },
      },
    ]);
  });
});

describe('ProviderPage', () => {
  it('should show the role rules and the claims of a provider', async () => {
    mockApi(poolRoute());

    renderApp(OIDC_PATH);

    expect(await screen.findByText('team Starts With dev: lc-cog-other')).toBeInTheDocument();
    expect(screen.getByText('Deny request')).toBeInTheDocument();
    expect(screen.getByText('team: group')).toBeInTheDocument();
  });

  it('should say that the pool does not have the provider', async () => {
    mockApi(poolRoute({ providers: [] }));

    renderApp(OIDC_PATH);

    expect(await screen.findByText('Identity provider not found')).toBeInTheDocument();
  });

  it('should delete the provider and return to the pool', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({ ...poolRoute(), [`DELETE ${OIDC_URL}`]: { status: 204 } });
    renderApp(OIDC_PATH);

    await user.click(await screen.findByRole('button', { name: 'Delete identity provider' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));

    expect(
      await screen.findByText('Identity provider idp.example.com deleted.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', OIDC_URL)).toHaveLength(1);
    expect(await screen.findByRole('tab', { name: 'User access' })).toBeInTheDocument();
  });

  it('should send a changed client ID', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({ ...poolRoute(), [`PATCH ${GOOGLE_URL}`]: { status: 204 } });
    renderApp(GOOGLE_PATH);

    await user.click(await screen.findByRole('button', { name: 'Edit identity provider details' }));
    const clientId = await screen.findByLabelText('Client ID');
    await user.clear(clientId);
    await user.type(clientId, 'new-app');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Client ID updated.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', GOOGLE_URL)).toEqual([
      { appId: 'new-app', loadedAppId: 'google-app' },
    ]);
  });

  const twitter: ConnectedProvider = {
    ...GOOGLE_PROVIDER,
    key: 'api.twitter.com',
    kind: 'twitter',
    appId: 'old-key',
  };

  it('should ask for the secret of a new Twitter consumer key', async () => {
    // Arrange
    const user = userEvent.setup();
    const url = `${IDENTITY_POOL_URL}/providers/api.twitter.com`;
    const fetchMock = mockApi({
      [`GET ${IDENTITY_POOL_URL}`]: {
        body: { identityPool: createIdentityPoolDetail({ providers: [twitter] }) },
      },
    });
    renderApp(`${IDENTITY_POOL_PATH}/providers/api.twitter.com`);
    await user.click(await screen.findByRole('button', { name: 'Edit identity provider details' }));
    await user.type(await screen.findByLabelText('Consumer key'), '-2');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText('Enter the consumer secret that belongs to this consumer key.'),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', url)).toEqual([]);
  });

  it('should ask again before a new Twitter secret goes to an app ID from elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    const url = `${IDENTITY_POOL_URL}/providers/api.twitter.com`;
    const fetchMock = mockApi(
      changedElsewhere({
        read: `GET ${IDENTITY_POOL_URL}`,
        save: `PATCH ${url}`,
        before: { identityPool: createIdentityPoolDetail({ providers: [twitter] }) },
        after: {
          identityPool: createIdentityPoolDetail({
            providers: [{ ...twitter, appId: 'other-key' }],
          }),
        },
      }),
    );
    renderApp(`${IDENTITY_POOL_PATH}/providers/api.twitter.com`);
    await user.click(await screen.findByRole('button', { name: 'Edit identity provider details' }));
    await user.type(await screen.findByLabelText('Consumer secret'), 'new-secret');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText(/It is other-key now/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Consumer key updated.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', url)).toEqual([
      { consumerSecret: 'new-secret', loadedAppId: 'old-key' },
      { appId: 'old-key', consumerSecret: 'new-secret', loadedAppId: 'other-key' },
    ]);
  });

  it('should name the app client that it deletes and the one that stays', async () => {
    // Arrange
    const user = userEvent.setup();
    const poolName = 'cognito-idp.us-east-1.amazonaws.com/us-east-1_TestPool1';
    const appClient = (clientId: string): ConnectedProvider => ({
      kind: 'cognito',
      key: `${poolName}:${clientId}`,
      userPoolId: 'us-east-1_TestPool1',
      clientId,
      roleMapping: null,
      claimMapping: { mode: 'default', tags: {} },
    });
    const providerPart = `providers/${encodeURIComponent(`${poolName}:web`)}`;
    mockApi({
      ...poolRoute({ providers: [appClient('web'), appClient('mobile')] }),
      [`DELETE ${IDENTITY_POOL_URL}/${providerPart}`]: { status: 204 },
    });
    renderApp(`${IDENTITY_POOL_PATH}/${providerPart}`);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Delete identity provider' }));
    const dialog = screen.getByRole('dialog');

    // Assert
    expect(dialog).toHaveTextContent(
      'sign in to user pool us-east-1_TestPool1 with app client web',
    );
    expect(dialog).toHaveTextContent('stays connected through app client mobile');
    expect(dialog).toHaveTextContent('Its role settings are deleted with it.');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    expect(
      await screen.findByText('Identity provider us-east-1_TestPool1, app client web deleted.'),
    ).toBeInTheDocument();
  });
});

describe('the mappings of a provider', () => {
  it.each([
    { actions: ['sts:AssumeRoleWithWebIdentity'], isWarned: true },
    { actions: ['sts:AssumeRoleWithWebIdentity', 'sts:TagSession'], isWarned: false },
  ])('should warn ($isWarned) about a role that allows $actions', async ({ actions, isWarned }) => {
    const user = userEvent.setup();
    const fetchMock = mockApi({ ...poolRoute(), ...ROLES_ROUTE, ...trustPolicyRoute(actions) });
    renderApp(`${GOOGLE_PATH}/attributes/edit`);

    await user.click(await screen.findByRole('radio', { name: 'Use default mappings' }));

    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'GET', '/api/iam/roles/lc-cog-signed-in')).toHaveLength(1),
    );
    const warning = 'Users will get no credentials with this role';
    if (isWarned) expect(await screen.findByText(warning)).toBeInTheDocument();
    else expect(screen.queryByText(warning)).not.toBeInTheDocument();
  });

  it('should save role settings again after they changed elsewhere', async () => {
    const user = userEvent.setup();
    const save = `${GOOGLE_URL}/role-mapping`;
    const token = { type: 'Token', ambiguousRoleResolution: 'Deny', rules: [] } as const;
    const changedPool = createIdentityPoolDetail({
      providers: [{ ...GOOGLE_PROVIDER, roleMapping: { ...token, rules: [] } }],
    });
    const fetchMock = mockApi({
      ...ROLES_ROUTE,
      ...changedElsewhere({
        read: `GET ${IDENTITY_POOL_URL}`,
        save: `PUT ${save}`,
        before: { identityPool: createIdentityPoolDetail({ providers: [GOOGLE_PROVIDER] }) },
        after: { identityPool: changedPool },
      }),
    });
    renderApp(`${GOOGLE_PATH}/role-settings/edit`);

    await user.click(await screen.findByRole('radio', { name: 'Choose role with rules' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(screen.getAllByText('Enter a value for this required field.')).toHaveLength(3);
    await user.type(screen.getByRole('textbox', { name: 'Role assignment Claim' }), 'team');
    await user.type(screen.getByRole('textbox', { name: 'Role assignment Value' }), 'dev');
    await user.click(screen.getByRole('button', { name: /^Role assignment Role/ }));
    await user.click(await screen.findByRole('option', { name: 'lc-cog-other' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(
      await screen.findByText('Role settings changed since you opened this page'),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Role settings updated.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', save)).toMatchObject([
      { roleMapping: { type: 'Rules' }, loaded: null },
      { roleMapping: { type: 'Rules' }, loaded: token },
    ]);
  });

  it('should send nothing for an unchanged default mapping, and the custom one after', async () => {
    const user = userEvent.setup();
    const save = `${OIDC_URL}/claim-mapping`;
    const claimMapping = { mode: 'default' as const, tags: { username: 'sub', client: 'aud' } };
    const fetchMock = mockApi({
      ...poolRoute({ providers: [{ ...OIDC_PROVIDER, claimMapping }] }),
      [`PUT ${save}`]: { status: 204 },
    });
    renderApp(`${OIDC_PATH}/attributes/edit`);

    expect(await screen.findByDisplayValue('username')).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await user.click(
      await screen.findByRole('button', { name: 'Edit attributes for access control' }),
    );
    expect(getRequestBodies(fetchMock, 'PUT', save)).toEqual([]);
    await user.click(await screen.findByRole('radio', { name: 'Use custom mappings' }));
    await user.type(screen.getByPlaceholderText('Enter a tag key'), 'team');
    await user.type(screen.getByPlaceholderText('Enter a claim'), 'group');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PUT', save)).toEqual([
        { claimMapping: { mode: 'custom', tags: { team: 'group' } }, loaded: claimMapping },
      ]),
    );
  });
});
