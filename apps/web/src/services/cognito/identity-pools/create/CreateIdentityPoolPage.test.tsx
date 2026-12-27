import { screen, waitFor } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { doubleClickNext } from '../../../../test/double-click';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import {
  IDENTITY_POOLS_URL,
  OTHER_ROLE_ARN,
  poolRoute,
  ROLES_ROUTE,
  TEST_IDENTITY_POOL_ID,
} from '../identity-pools-test-data';

const CREATE_PATH = '/cognito/identity-pools/create';
const USER_POOL_ID = 'us-east-1_TestPool1';
const CREATED = {
  status: 201,
  body: { identityPool: { id: TEST_IDENTITY_POOL_ID, name: 'lc-cog-identities' } },
};
const ROUTES = {
  ...ROLES_ROUTE,
  ...poolRoute(),
  '/api/cognito/user-pools': { body: { userPools: [] } },
  [`/api/cognito/user-pools/${USER_POOL_ID}/app-clients`]: { body: { appClients: [] } },
  [`POST ${IDENTITY_POOLS_URL}`]: CREATED,
};

async function next(user: UserEvent, heading: string): Promise<void> {
  await user.click(screen.getByRole('button', { name: 'Next' }));
  await screen.findByRole('heading', { level: 1, name: new RegExp(`^${heading}`) });
}

async function typeInto(user: UserEvent, label: string | RegExp, text: string): Promise<void> {
  await user.type(screen.getByLabelText(label), text);
}

describe('CreateIdentityPoolPage', () => {
  it('should create a pool for guests without the step for identity providers', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi(ROUTES);
    renderApp(CREATE_PATH);

    await user.click(await screen.findByRole('checkbox', { name: 'Authenticated access' }));
    await user.click(screen.getByRole('checkbox', { name: 'Guest access' }));
    expect(screen.getByText(/distributes AWS credentials/)).toBeInTheDocument();
    await next(user, 'Configure permissions');
    expect(screen.queryByRole('heading', { name: /^Authenticated role/ })).not.toBeInTheDocument();
    await typeInto(user, 'Role name', 'lc-cog-guest');
    await next(user, 'Configure properties');
    await typeInto(user, 'Name', 'lc-cog-identities');
    await user.click(screen.getByRole('checkbox', { name: /Activate basic flow/ }));
    await next(user, 'Review and create');
    expect(
      screen.getByRole('heading', { name: /^Step 3: Configure identity pool prop/ }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Create identity pool' }));

    expect(await screen.findByText('Identity pool lc-cog-identities created.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', IDENTITY_POOLS_URL)).toEqual([
      {
        name: 'lc-cog-identities',
        allowUnauthenticatedIdentities: true,
        allowClassicFlow: true,
        unauthenticatedRole: { mode: 'new', roleName: 'lc-cog-guest' },
        providers: [],
        tags: {},
      },
    ]);
  });

  it('should create nothing for a double click on "Next" before the review', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi(ROUTES);
    renderApp(CREATE_PATH);
    await user.click(await screen.findByRole('checkbox', { name: 'Authenticated access' }));
    await user.click(screen.getByRole('checkbox', { name: 'Guest access' }));
    await next(user, 'Configure permissions');
    await typeInto(user, 'Role name', 'lc-cog-guest');
    await next(user, 'Configure properties');
    await typeInto(user, 'Name', 'lc-cog-identities');

    await doubleClickNext('Create identity pool');

    expect(await screen.findByRole('button', { name: 'Create identity pool' })).toBeEnabled();
    expect(getRequestBodies(fetchMock, 'POST', IDENTITY_POOLS_URL)).toEqual([]);
  });

  it('should send the role rules and claims of a user pool and skip another source', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi(ROUTES);
    renderApp(CREATE_PATH);

    await user.click(await screen.findByRole('checkbox', { name: 'Amazon Cognito user pool' }));
    await user.click(screen.getByRole('checkbox', { name: 'Google' }));
    await next(user, 'Configure permissions');
    await user.click(screen.getByRole('radio', { name: 'Use another role' }));
    await user.click(screen.getByRole('button', { name: /^Existing role: Authenticated role/ }));
    expect(await screen.findByText('Cognito can acquire role')).toBeInTheDocument();
    await user.click(await screen.findByRole('option', { name: 'lc-cog-other' }));
    await next(user, 'Connect identity providers');

    await user.click(screen.getByRole('button', { name: 'Skip for now: Google' }));
    await typeInto(user, 'User pool ID', USER_POOL_ID);
    await typeInto(user, 'App client ID', '1client');
    await user.click(screen.getByRole('radio', { name: 'Choose role with rules' }));
    await user.type(screen.getByRole('textbox', { name: 'Role assignment Claim' }), 'team');
    await user.type(screen.getByRole('textbox', { name: 'Role assignment Value' }), 'dev');
    await user.click(screen.getByRole('button', { name: /^Role assignment Role/ }));
    await user.click(await screen.findByRole('option', { name: 'lc-cog-other' }));
    await user.click(screen.getByRole('radio', { name: 'Use custom mappings' }));
    await user.type(screen.getByPlaceholderText('Enter a tag key'), 'team');
    await user.type(screen.getByPlaceholderText('Enter a claim'), 'group');
    await next(user, 'Configure properties');
    await typeInto(user, 'Name', 'lc-cog-identities');
    await next(user, 'Review and create');
    expect(screen.getByRole('heading', { name: 'Google - skipped' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Create identity pool' }));

    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', IDENTITY_POOLS_URL)).toEqual([
        {
          name: 'lc-cog-identities',
          allowUnauthenticatedIdentities: false,
          allowClassicFlow: false,
          authenticatedRole: { mode: 'existing', roleArn: OTHER_ROLE_ARN },
          providers: [
            {
              kind: 'cognito',
              userPoolId: USER_POOL_ID,
              clientId: '1client',
              roleMapping: {
                type: 'Rules',
                ambiguousRoleResolution: 'AuthenticatedRole',
                rules: [
                  { claim: 'team', matchType: 'Equals', value: 'dev', roleArn: OTHER_ROLE_ARN },
                ],
              },
              claimMapping: { mode: 'custom', tags: { team: 'group' } },
            },
          ],
          tags: {},
        },
      ]),
    );
  });

  it('should keep a step open and say what is missing', async () => {
    const user = userEvent.setup();
    mockApi(ROUTES);
    renderApp(CREATE_PATH);

    await user.click(await screen.findByRole('button', { name: 'Next' }));
    expect(screen.getByText('Choose at least one identity source')).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Guest access' }));
    await user.click(screen.getByRole('checkbox', { name: 'SAML' }));
    await next(user, 'Configure permissions');
    const [authenticatedName, guestName] = screen.getAllByLabelText('Role name');
    await user.type(authenticatedName!, 'lc-cog-same');
    await user.type(guestName!, 'LC-cog-same');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText(/The guest role needs a name other than/)).toBeInTheDocument();
    await user.type(guestName!, '-guest');
    await next(user, 'Connect identity providers');
    await user.click(screen.getByRole('button', { name: 'Next' }));

    expect(screen.getByText('SAML provider is required')).toBeInTheDocument();
  });

  it('should go back to the role whose name is taken and keep the values', async () => {
    const user = userEvent.setup();
    mockApi({
      ...ROUTES,
      [`POST ${IDENTITY_POOLS_URL}`]: {
        status: 409,
        body: errorBody('EntityAlreadyExists', 'Role with name lc-cog-guest already exists.'),
      },
    });
    renderApp(CREATE_PATH);
    await user.click(await screen.findByRole('checkbox', { name: 'Authenticated access' }));
    await user.click(screen.getByRole('checkbox', { name: 'Guest access' }));
    await next(user, 'Configure permissions');
    await typeInto(user, 'Role name', 'lc-cog-guest');
    await next(user, 'Configure properties');
    await typeInto(user, 'Name', 'lc-cog-identities');
    await next(user, 'Review and create');

    await user.click(screen.getByRole('button', { name: 'Create identity pool' }));

    expect(
      await screen.findByText(
        'A role with the name lc-cog-guest exists already. Enter another name.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Role name')).toHaveValue('lc-cog-guest');
  });

  it('should show why the pool was not created', async () => {
    const user = userEvent.setup();
    mockApi({
      ...ROUTES,
      [`POST ${IDENTITY_POOLS_URL}`]: {
        status: 400,
        body: errorBody('InvalidParameterException', 'The pool cannot be created.'),
      },
    });
    renderApp(CREATE_PATH);
    await user.click(await screen.findByRole('checkbox', { name: 'Authenticated access' }));
    await user.click(screen.getByRole('checkbox', { name: 'Guest access' }));
    await next(user, 'Configure permissions');
    await typeInto(user, 'Role name', 'lc-cog-guest');
    await next(user, 'Configure properties');
    await typeInto(user, 'Name', 'lc-cog-identities');
    await next(user, 'Review and create');

    await user.click(screen.getByRole('button', { name: 'Create identity pool' }));

    expect(await screen.findByText('The pool cannot be created.')).toBeInTheDocument();
  });
});
