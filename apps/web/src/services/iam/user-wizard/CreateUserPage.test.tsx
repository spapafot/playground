import { screen } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { doubleClickNext } from '../../../test/double-click';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  createAwsPolicy,
  createGroupSummary,
  createUserDetail,
  createUserSummary,
  iamApiUrls,
} from '../iam-test-data';

const CREATE_USER_PATH = '/iam/users/create';
const USER_NAME = 'developer';
const readOnlyAccess = createAwsPolicy('ReadOnlyAccess');
const CREATED_USER = { user: createUserDetail(USER_NAME), consolePassword: null };

function mockWizardApi(extraRoutes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [iamApiUrls.groups]: { body: { groups: [createGroupSummary('readers')] } },
    [iamApiUrls.policies]: { body: { policies: [readOnlyAccess] } },
    [iamApiUrls.user(USER_NAME)]: { body: { user: createUserDetail(USER_NAME) } },
    [`${iamApiUrls.user(USER_NAME)}/policies`]: { body: { policies: [] } },
    ...extraRoutes,
  });
}

async function clickNext(user: UserEvent): Promise<void> {
  await user.click(screen.getByRole('button', { name: 'Next' }));
}

describe('CreateUserPage', () => {
  it('should create the user in the selected group with its tags', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockWizardApi({
      [`POST ${iamApiUrls.users}`]: { status: 201, body: CREATED_USER },
    });
    renderApp(CREATE_USER_PATH);
    await user.type(await screen.findByLabelText('User name'), USER_NAME);
    await clickNext(user);
    await user.click(await screen.findByRole('checkbox', { name: 'Select readers' }));
    await clickNext(user);
    expect(await screen.findByText('Permissions group')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add new tag' }));
    await user.type(screen.getByPlaceholderText('Enter key'), 'team');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create user' }));

    // Assert
    expect(await screen.findByText(`User ${USER_NAME} created.`)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', iamApiUrls.users)).toEqual([
      { userName: USER_NAME, tags: { team: '' }, groupNames: ['readers'] },
    ]);
  });

  it('should create nothing for a double click on "Next" before the review', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockWizardApi({
      [`POST ${iamApiUrls.users}`]: { status: 201, body: CREATED_USER },
    });
    renderApp(CREATE_USER_PATH);
    await user.type(await screen.findByLabelText('User name'), USER_NAME);
    await clickNext(user);

    // Act
    await doubleClickNext('Create user');

    // Assert
    expect(await screen.findByRole('button', { name: 'Create user' })).toBeEnabled();
    expect(getRequestBodies(fetchMock, 'POST', iamApiUrls.users)).toEqual([]);
  });

  it('should attach policies directly when that option is chosen', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockWizardApi({
      [`POST ${iamApiUrls.users}`]: { status: 201, body: CREATED_USER },
    });
    renderApp(CREATE_USER_PATH);
    await user.type(await screen.findByLabelText('User name'), USER_NAME);
    await clickNext(user);
    await user.click(await screen.findByRole('checkbox', { name: 'Select readers' }));
    await user.click(screen.getByRole('radio', { name: /Attach policies directly/ }));
    await user.click(await screen.findByRole('checkbox', { name: 'Select ReadOnlyAccess' }));
    await clickNext(user);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Create user' }));

    // Assert
    await screen.findByText(`User ${USER_NAME} created.`);
    expect(getRequestBodies(fetchMock, 'POST', iamApiUrls.users)).toEqual([
      { userName: USER_NAME, policyArns: [readOnlyAccess.arn] },
    ]);
  });

  it('should keep the user on step 1 while the name is invalid', async () => {
    // Arrange
    const user = userEvent.setup();
    mockWizardApi();
    renderApp(CREATE_USER_PATH);
    await user.type(await screen.findByLabelText('User name'), 'my user');

    // Act
    await clickNext(user);

    // Assert
    expect(
      screen.getByText('Valid characters: A-Z, a-z, 0-9, and + = , . @ _ - (hyphen)'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('User name')).toBeVisible();
  });

  it('should return to step 1 with the message when the name is taken', async () => {
    // Arrange
    const user = userEvent.setup();
    mockWizardApi({
      [`POST ${iamApiUrls.users}`]: {
        status: 409,
        body: errorBody('EntityAlreadyExistsException', 'User with name developer already exists.'),
      },
    });
    renderApp(CREATE_USER_PATH);
    await user.type(await screen.findByLabelText('User name'), USER_NAME);
    await clickNext(user);
    await clickNext(user);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Create user' }));

    // Assert
    expect(await screen.findByText('User with name developer already exists.')).toBeVisible();
    expect(screen.getByLabelText('User name')).toBeVisible();
  });

  describe('when the user gets console access', () => {
    it('should send an autogenerated password type and show the password once', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockWizardApi({
        '/api/iam/password-policy': { body: { passwordPolicy: null } },
        [`POST ${iamApiUrls.users}`]: {
          status: 201,
          body: { user: createUserDetail(USER_NAME), consolePassword: 'Generated-1!' },
        },
      });
      renderApp(CREATE_USER_PATH);
      await user.type(await screen.findByLabelText('User name'), USER_NAME);
      await user.click(
        screen.getByRole('checkbox', { name: /Provide user access to the AWS Management Console/ }),
      );
      await clickNext(user);
      await clickNext(user);
      expect(await screen.findByText('Autogenerated')).toBeVisible();

      // Act
      await user.click(screen.getByRole('button', { name: 'Create user' }));

      // Assert
      expect(await screen.findByRole('heading', { name: 'Retrieve password' })).toBeVisible();
      await user.click(screen.getByRole('button', { name: 'Show console password' }));
      expect(screen.getByText('Generated-1!')).toBeVisible();
      expect(getRequestBodies(fetchMock, 'POST', iamApiUrls.users)).toEqual([
        {
          userName: USER_NAME,
          consoleAccess: { passwordType: 'autogenerated', passwordResetRequired: true },
        },
      ]);
    });

    it('should hold a custom password that breaks the password policy on step 1', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockWizardApi({
        '/api/iam/password-policy': {
          body: {
            passwordPolicy: {
              minimumPasswordLength: 14,
              requireUppercaseCharacters: false,
              requireLowercaseCharacters: false,
              requireNumbers: false,
              requireSymbols: false,
              maxPasswordAge: null,
              hardExpiry: false,
              allowUsersToChangePassword: true,
              passwordReusePrevention: null,
            },
          },
        },
      });
      renderApp(CREATE_USER_PATH);
      await user.type(await screen.findByLabelText('User name'), USER_NAME);
      await user.click(
        screen.getByRole('checkbox', { name: /Provide user access to the AWS Management Console/ }),
      );
      await user.click(screen.getByRole('radio', { name: /Custom password/ }));
      await user.type(
        screen.getByLabelText('Custom password', { selector: 'input[type="password"]' }),
        'Short-pass-1',
      );

      // Act
      await clickNext(user);

      // Assert
      expect(
        await screen.findByText('The password must be at least 14 characters long.'),
      ).toBeVisible();
      expect(getRequestBodies(fetchMock, 'POST', iamApiUrls.users)).toEqual([]);
    });
  });

  describe('when the user copies permissions', () => {
    it('should ask for a user, then send the one chosen', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockWizardApi({
        [iamApiUrls.users]: { body: { users: [createUserSummary('template')] } },
        [iamApiUrls.user('template')]: {
          body: { user: createUserDetail('template', { groupNames: ['readers'] }) },
        },
        [`${iamApiUrls.user('template')}/policies`]: { body: { policies: [] } },
        [`POST ${iamApiUrls.users}`]: { status: 201, body: CREATED_USER },
      });
      renderApp(CREATE_USER_PATH);
      await user.type(await screen.findByLabelText('User name'), USER_NAME);
      await clickNext(user);
      await user.click(await screen.findByRole('radio', { name: /Copy permissions/ }));
      await clickNext(user);
      expect(await screen.findByText('Choose a user to copy permissions from.')).toBeVisible();
      await user.click(await screen.findByRole('radio', { name: 'Select template' }));
      await clickNext(user);
      expect(await screen.findByText('Permissions group')).toBeVisible();

      // Act
      await user.click(screen.getByRole('button', { name: 'Create user' }));

      // Assert
      await screen.findByText(`User ${USER_NAME} created.`);
      expect(getRequestBodies(fetchMock, 'POST', iamApiUrls.users)).toEqual([
        { userName: USER_NAME, copyPermissionsFrom: 'template' },
      ]);
    });
  });
});
