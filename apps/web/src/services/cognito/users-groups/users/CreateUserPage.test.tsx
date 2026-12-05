import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { cognitoApiUrls, createUserPoolDetail, TEST_POOL_ID } from '../../cognito-test-data';
import type { UserPoolDetail } from '../../cognito-types';
import { createTestUser, usersGroupsApiUrls } from '../users-groups-test-data';

const CREATE_PATH = `/cognito/user-pools/${TEST_POOL_ID}/user-management/users/create`;

function mockCreateApi(pool: UserPoolDetail, routes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [cognitoApiUrls.userPool()]: { body: { userPool: pool } },
    [usersGroupsApiUrls.users()]: { body: { users: [] } },
    [usersGroupsApiUrls.importJobs()]: { body: { importJobs: [] } },
    ...routes,
  });
}

const USERNAME_POOL = createUserPoolDetail({
  usernameAttributes: [],
  aliasAttributes: ['email'],
  schemaAttributes: [],
});

describe('CreateUserPage', () => {
  it('should use the email as the user name of an email pool', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateApi(createUserPoolDetail(), {
      [`POST ${usersGroupsApiUrls.users()}`]: { status: 201, body: { user: createTestUser() } },
    });
    renderApp(CREATE_PATH);
    await user.type(await screen.findByLabelText('Email address'), 'ana@example.com');
    await user.click(screen.getByRole('checkbox', { name: 'Mark email address as verified' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Create user' }));

    // Assert
    expect(await screen.findByText('User ana@example.com created.')).toBeInTheDocument();
    expect(screen.queryByLabelText('User name')).not.toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', usersGroupsApiUrls.users())).toEqual([
      {
        userName: 'ana@example.com',
        email: 'ana@example.com',
        emailVerified: true,
        invitation: 'NONE',
      },
    ]);
    expect(await screen.findByRole('heading', { level: 1, name: /Users/ })).toBeInTheDocument();
  });

  it('should ask a user name pool for the user name and send a set password', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateApi(USERNAME_POOL, {
      [`POST ${usersGroupsApiUrls.users()}`]: {
        status: 201,
        body: { user: createTestUser({ userName: 'ana', sub: 'sub-1' }) },
      },
    });
    renderApp(CREATE_PATH);
    await user.type(await screen.findByLabelText('User name'), 'ana');
    await user.click(screen.getByRole('radio', { name: 'Send an email invitation' }));
    await user.type(screen.getByLabelText('Email address'), 'ana@example.com');
    await user.click(screen.getByRole('radio', { name: 'Set a password' }));
    await user.type(screen.getByLabelText('Password'), 'Passw0rd!');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create user' }));

    // Assert
    expect(await screen.findByText('User ana created.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', usersGroupsApiUrls.users())).toEqual([
      {
        userName: 'ana',
        email: 'ana@example.com',
        emailVerified: false,
        invitation: 'EMAIL',
        temporaryPassword: 'Passw0rd!',
      },
    ]);
  });

  it('should not send a password the pool policy refuses', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateApi(USERNAME_POOL);
    renderApp(CREATE_PATH);
    await user.type(await screen.findByLabelText('User name'), 'ana');
    await user.click(screen.getByRole('radio', { name: 'Set a password' }));
    await user.type(screen.getByLabelText('Password'), 'weak');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create user' }));

    // Assert
    expect(
      screen.getByText(/The password must meet the password policy: contains at least 8/),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', usersGroupsApiUrls.users())).toHaveLength(0);
  });

  it('should need an email address for an email invitation', async () => {
    const user = userEvent.setup();
    const fetchMock = mockCreateApi(USERNAME_POOL);
    renderApp(CREATE_PATH);
    await user.type(await screen.findByLabelText('User name'), 'ana');
    await user.click(screen.getByRole('radio', { name: 'Send an email invitation' }));

    await user.click(screen.getByRole('button', { name: 'Create user' }));

    expect(screen.getByText('Enter an email address.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', usersGroupsApiUrls.users())).toHaveLength(0);
  });

  it('should show a taken email address under the field', async () => {
    // Arrange
    const user = userEvent.setup();
    mockCreateApi(createUserPoolDetail(), {
      [`POST ${usersGroupsApiUrls.users()}`]: {
        status: 409,
        body: errorBody('UsernameExistsException', 'User account already exists'),
      },
    });
    renderApp(CREATE_PATH);
    await user.type(await screen.findByLabelText('Email address'), 'ana@example.com');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create user' }));

    // Assert
    expect(await screen.findByText('User account already exists')).toBeVisible();
  });
});
