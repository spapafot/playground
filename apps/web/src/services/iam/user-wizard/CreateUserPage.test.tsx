import { screen } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  createAwsPolicy,
  createGroupSummary,
  createUserDetail,
  iamApiUrls,
} from '../iam-test-data';

const CREATE_USER_PATH = '/iam/users/create';
const USER_NAME = 'developer';
const readOnlyAccess = createAwsPolicy('ReadOnlyAccess');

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
      [`POST ${iamApiUrls.users}`]: { status: 201, body: { user: createUserDetail(USER_NAME) } },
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

  it('should attach policies directly when that option is chosen', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockWizardApi({
      [`POST ${iamApiUrls.users}`]: { status: 201, body: { user: createUserDetail(USER_NAME) } },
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
});
