import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { cognitoApiUrls, createUserPoolDetail, TEST_POOL_ID } from '../../cognito-test-data';
import { createTestImportJob, TEST_ROLE_ARN, usersGroupsApiUrls } from '../users-groups-test-data';

const CREATE_PATH = `/cognito/user-pools/${TEST_POOL_ID}/user-management/users/create-import-job`;
const NEW_ROLE_ARN = 'arn:aws:iam::000000000000:role/service-role/lc-cog-users-importer';
const CSV = 'cognito:username,email\nana,ana@example.com\n';

function mockCreateJobApi(routes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [cognitoApiUrls.userPool()]: { body: { userPool: createUserPoolDetail() } },
    [usersGroupsApiUrls.users()]: { body: { users: [] } },
    [usersGroupsApiUrls.importJobs()]: { body: { importJobs: [] } },
    [usersGroupsApiUrls.iamRoles]: {
      body: { roles: [{ roleName: 'lc-cog-users-role', arn: TEST_ROLE_ARN }] },
    },
    [`POST ${usersGroupsApiUrls.importRoles()}`]: {
      status: 201,
      body: { role: { roleName: 'lc-cog-users-importer', arn: NEW_ROLE_ARN } },
    },
    [`POST ${usersGroupsApiUrls.importJobs()}`]: {
      status: 201,
      body: { importJob: createTestImportJob({ jobName: 'lc-cog-users-job' }) },
    },
    [usersGroupsApiUrls.csvHeader()]: { body: { csvHeader: ['cognito:username', 'email'] } },
    ...routes,
  });
}

async function fillJob(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  await user.type(await screen.findByLabelText('Job name'), 'lc-cog-users-job');
  await user.upload(
    screen.getByLabelText('CSV file'),
    new File([CSV], 'users.csv', { type: 'text/csv' }),
  );
}

afterEach(() => {
  Reflect.deleteProperty(URL, 'createObjectURL');
  Reflect.deleteProperty(URL, 'revokeObjectURL');
});

describe('CreateImportJobPage', () => {
  it('should create the IAM role, then the job with the CSV text', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateJobApi();
    renderApp(CREATE_PATH);
    await fillJob(user);
    const roleName = screen.getByLabelText('IAM role name');
    await user.clear(roleName);
    await user.type(roleName, 'lc-cog-users-importer');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create job' }));

    // Assert
    expect(await screen.findByText(/Import job lc-cog-users-job created/)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', usersGroupsApiUrls.importRoles())).toEqual([
      { roleName: 'lc-cog-users-importer' },
    ]);
    expect(getRequestBodies(fetchMock, 'POST', usersGroupsApiUrls.importJobs())).toEqual([
      { jobName: 'lc-cog-users-job', cloudWatchLogsRoleArn: NEW_ROLE_ARN, csv: CSV },
    ]);
  });

  it('should use an existing role without creating one', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateJobApi();
    renderApp(CREATE_PATH);
    await fillJob(user);
    await user.click(screen.getByRole('radio', { name: /Use an existing IAM role/ }));
    await user.click(screen.getByRole('button', { name: /Existing IAM role/ }));
    await user.click(await screen.findByRole('option', { name: /lc-cog-users-role/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Create job' }));

    // Assert
    expect(await screen.findByText(/Import job lc-cog-users-job created/)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', usersGroupsApiUrls.importRoles())).toHaveLength(0);
    expect(getRequestBodies(fetchMock, 'POST', usersGroupsApiUrls.importJobs())).toEqual([
      { jobName: 'lc-cog-users-job', cloudWatchLogsRoleArn: TEST_ROLE_ARN, csv: CSV },
    ]);
  });

  it('should ask for a job name and a CSV file', async () => {
    const user = userEvent.setup();
    const fetchMock = mockCreateJobApi();
    renderApp(CREATE_PATH);
    await screen.findByLabelText('Job name');

    await user.click(screen.getByRole('button', { name: 'Create job' }));

    expect(screen.getByText('Enter a job name.')).toBeVisible();
    expect(screen.getByText('Choose a CSV file.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', usersGroupsApiUrls.importJobs())).toHaveLength(0);
  });

  it('should ask for the password_hash column and send the algorithm of the hashes', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateJobApi();
    const csvWithHashes = '"cognito:username","password_hash"\nana,$argon2id$x\n';
    renderApp(CREATE_PATH);
    await fillJob(user);
    await user.click(screen.getByRole('checkbox', { name: /Import users with password hashes/ }));
    expect(screen.getByText(/have to reset their password/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: /Password hashing algorithm/ }));
    await user.click(await screen.findByRole('option', { name: 'Argon2id' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Create job' }));
    expect(screen.getByText('The CSV file has no password_hash column.')).toBeVisible();
    await user.upload(
      screen.getByLabelText('CSV file'),
      new File([csvWithHashes], 'hashes.csv', { type: 'text/csv' }),
    );
    await user.click(screen.getByRole('button', { name: 'Create job' }));

    // Assert
    expect(await screen.findByText(/Import job lc-cog-users-job created/)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', usersGroupsApiUrls.importJobs())).toEqual([
      {
        jobName: 'lc-cog-users-job',
        cloudWatchLogsRoleArn: NEW_ROLE_ARN,
        csv: csvWithHashes,
        passwordHashingAlgorithm: 'ARGON2ID',
      },
    ]);
  });

  it('should show a role name that is taken under the field', async () => {
    const user = userEvent.setup();
    mockCreateJobApi({
      [`POST ${usersGroupsApiUrls.importRoles()}`]: {
        status: 409,
        body: errorBody('EntityAlreadyExistsException', 'Role with name already exists.'),
      },
    });
    renderApp(CREATE_PATH);
    await fillJob(user);

    await user.click(screen.getByRole('button', { name: 'Create job' }));

    expect(await screen.findByText('Role with name already exists.')).toBeVisible();
  });

  it('should download the pool CSV header', async () => {
    // Arrange
    const user = userEvent.setup();
    const createObjectUrl = vi.fn<(blob: Blob) => string>(() => 'blob:header');
    URL.createObjectURL = createObjectUrl;
    URL.revokeObjectURL = vi.fn();
    const fetchMock = mockCreateJobApi();
    renderApp(CREATE_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Download CSV header' }));

    // Assert
    await vi.waitFor(() => expect(createObjectUrl).toHaveBeenCalledTimes(1));
    const [blob] = createObjectUrl.mock.calls[0] ?? [];
    expect(await blob?.text()).toBe('cognito:username,email\n');
    expect(getRequestBodies(fetchMock, 'GET', usersGroupsApiUrls.csvHeader())).toHaveLength(1);
  });
});
