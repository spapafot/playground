import { screen } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { doubleClickNext } from '../../../test/double-click';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { iamApiUrls } from '../iam-test-data';

const USER_NAME = 'developer';
const CREATE_KEY_PATH = `/iam/users/${USER_NAME}/access-key`;
const ACCESS_KEYS_API_PATH = `${iamApiUrls.user(USER_NAME)}/access-keys`;
const SECRET = 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY';

const createdKey = {
  accessKeyId: 'EMULATORAKEXAMPLE1',
  status: 'Active',
  createDate: '2026-11-14T10:00:00.000Z',
  userName: USER_NAME,
  secretAccessKey: SECRET,
};

async function completeBestPractices(user: UserEvent): Promise<void> {
  await user.click(await screen.findByRole('radio', { name: /Command Line Interface \(CLI\)/ }));
  await user.click(screen.getByRole('checkbox'));
  await user.click(screen.getByRole('button', { name: 'Next' }));
}

describe('CreateAccessKeyPage', () => {
  it('should require a use case and the confirmation before step 2', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({});
    renderApp(CREATE_KEY_PATH);
    await user.click(await screen.findByRole('radio', { name: /Local code/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Next' }));

    // Assert
    expect(screen.getByText('Alternative recommended')).toBeInTheDocument();
    expect(screen.getByText('Confirm that you want to create an access key.')).toBeVisible();
  });

  it('should create the key with its description and show the secret once', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`POST ${ACCESS_KEYS_API_PATH}`]: { status: 201, body: { accessKey: createdKey } },
    });
    renderApp(CREATE_KEY_PATH);
    await completeBestPractices(user);
    await user.type(await screen.findByLabelText('Description tag value'), 'CI pipeline');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create access key' }));

    // Assert
    expect(await screen.findByRole('heading', { name: 'Retrieve access keys' })).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', ACCESS_KEYS_API_PATH)).toEqual([
      { description: 'CI pipeline' },
    ]);
    expect(screen.getByText('****************')).toBeInTheDocument();
    expect(screen.queryByText(SECRET)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Show' }));
    expect(screen.getByText(SECRET)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Download .csv file' })).toBeInTheDocument();
  });

  it('should create nothing for a double click on "Next" before the description', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`POST ${ACCESS_KEYS_API_PATH}`]: { status: 201, body: { accessKey: createdKey } },
    });
    renderApp(CREATE_KEY_PATH);
    await completeBestPractices(user);
    await user.click(await screen.findByRole('button', { name: 'Previous' }));

    // Act
    await doubleClickNext('Create access key');

    // Assert
    expect(await screen.findByRole('button', { name: 'Create access key' })).toBeEnabled();
    expect(getRequestBodies(fetchMock, 'POST', ACCESS_KEYS_API_PATH)).toEqual([]);
  });

  it('should report a failure and stay on the description step', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [`POST ${ACCESS_KEYS_API_PATH}`]: {
        status: 409,
        body: errorBody('LimitExceededException', 'Cannot exceed quota for AccessKeysPerUser: 2'),
      },
    });
    renderApp(CREATE_KEY_PATH);
    await completeBestPractices(user);
    await screen.findByLabelText('Description tag value');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create access key' }));

    // Assert
    expect(await screen.findByText('Failed to create access key')).toBeInTheDocument();
    expect(screen.getByText('Cannot exceed quota for AccessKeysPerUser: 2')).toBeInTheDocument();
    expect(screen.getByLabelText('Description tag value')).toBeVisible();
  });
});
