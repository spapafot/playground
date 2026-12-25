import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  getRequestBodies,
  lateRoute,
  mockApi,
  renderApp,
} from '../../../../test/test-utils';
import { cognitoApiUrls, createUserPoolDetail, TEST_POOL_ID } from '../../cognito-test-data';
import {
  createTestImportJob,
  createTestUser,
  TEST_SUB,
  usersGroupsApiUrls,
} from '../users-groups-test-data';

const USERS_PATH = `/cognito/user-pools/${TEST_POOL_ID}/user-management/users`;
const OTHER_SUB = '22d15bc3-f349-46cb-9abf-3034d90bb3c8';
const ana = createTestUser();
const bob = createTestUser({
  userName: OTHER_SUB,
  email: 'bob@example.com',
  emailVerified: false,
  userStatus: 'CONFIRMED',
  enabled: false,
});

function mockUsersApi(routes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [cognitoApiUrls.userPool()]: { body: { userPool: createUserPoolDetail() } },
    [usersGroupsApiUrls.users()]: { body: { users: [ana, bob] } },
    [usersGroupsApiUrls.importJobs()]: { body: { importJobs: [] } },
    ...routes,
  });
}

function getUsersTable(): HTMLElement {
  return screen.getByRole('table', { name: 'Users' });
}

function getRowOf(table: HTMLElement, text: string): HTMLElement {
  const row = within(table).getByText(text).closest('tr');
  if (!row) throw new Error(`No row for ${text}`);
  return row;
}

describe('UsersPage', () => {
  describe('users table', () => {
    it('should show each user with the verified flag, confirmation status and status', async () => {
      mockUsersApi();

      renderApp(USERS_PATH);

      expect(await screen.findByRole('link', { name: TEST_SUB })).toHaveAttribute(
        'href',
        `${USERS_PATH}/details/${TEST_SUB}`,
      );
      const table = getUsersTable();
      const anaRow = getRowOf(table, 'ana@example.com');
      expect(within(anaRow).getByText('Yes')).toBeInTheDocument();
      expect(within(anaRow).getByText('Force change password')).toBeInTheDocument();
      expect(within(anaRow).getByText('Enabled')).toBeInTheDocument();
      const bobRow = getRowOf(table, 'bob@example.com');
      expect(within(bobRow).getByText('No')).toBeInTheDocument();
      expect(within(bobRow).getByText('Confirmed')).toBeInTheDocument();
      expect(within(bobRow).getByText('Disabled')).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 2, name: /^Users/ })).toHaveTextContent('(2)');
    });

    it('should search the chosen property on the server', async () => {
      // Arrange
      const user = userEvent.setup();
      const searchUrl = usersGroupsApiUrls.users('?property=email&value=bob');
      const fetchMock = mockUsersApi({ [searchUrl]: { body: { users: [bob] } } });
      renderApp(USERS_PATH);
      await screen.findByRole('link', { name: TEST_SUB });

      // Act
      await user.click(screen.getByRole('button', { name: /Property/ }));
      await user.click(screen.getByRole('option', { name: 'Email address' }));
      await user.type(screen.getByRole('searchbox', { name: 'Search users by attribute' }), 'bob');

      // Assert
      await waitFor(() =>
        expect(screen.queryByRole('link', { name: TEST_SUB })).not.toBeInTheDocument(),
      );
      expect(screen.getByRole('link', { name: OTHER_SUB })).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'GET', searchUrl)).toHaveLength(1);
    });

    it('should offer to clear a search that matches nobody', async () => {
      const user = userEvent.setup();
      mockUsersApi({
        [usersGroupsApiUrls.users('?property=username&value=zz')]: { body: { users: [] } },
      });
      renderApp(USERS_PATH);
      await screen.findByRole('link', { name: TEST_SUB });

      await user.type(screen.getByRole('searchbox', { name: 'Search users by attribute' }), 'zz');

      expect(await screen.findByText('No users match the search.')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Clear search' }));
      expect(await screen.findByRole('link', { name: TEST_SUB })).toBeInTheDocument();
    });

    it('should delete the selected user once confirmed', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockUsersApi({
        [`DELETE ${usersGroupsApiUrls.user(TEST_SUB)}`]: { status: 204 },
      });
      renderApp(USERS_PATH);
      await user.click(await screen.findByRole('radio', { name: `Select ${TEST_SUB}` }));
      await user.click(screen.getByRole('button', { name: 'Delete user' }));
      const dialog = await screen.findByRole('dialog', { name: 'Delete user?' });

      // Act
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText('User ana@example.com deleted.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'DELETE', usersGroupsApiUrls.user(TEST_SUB))).toHaveLength(
        1,
      );
    });

    it('should show the empty state of a pool without users', async () => {
      mockUsersApi({ [usersGroupsApiUrls.users()]: { body: { users: [] } } });

      renderApp(USERS_PATH);

      expect(await screen.findByText('This user pool has no users.')).toBeInTheDocument();
      expect(screen.getByText('No user import jobs found')).toBeInTheDocument();
    });

    it('should offer a retry when the users fail to load', async () => {
      mockUsersApi({
        [usersGroupsApiUrls.users()]: {
          status: 503,
          body: errorBody('EMULATOR_UNREACHABLE', 'Cannot reach the emulator.'),
        },
      });

      renderApp(USERS_PATH);

      expect(await screen.findByText('Failed to load users')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
    });
  });

  describe('import users table', () => {
    it('should start a created job and only offer Stop for a running one', async () => {
      // Arrange
      const user = userEvent.setup();
      const created = createTestImportJob();
      const running = createTestImportJob({
        jobId: 'import-Running001',
        jobName: 'lc-cog-users-running',
        status: 'InProgress',
        importedUsers: 2,
      });
      const startUrl = usersGroupsApiUrls.importJobAction(created.jobId, 'start');
      const fetchMock = mockUsersApi({
        [usersGroupsApiUrls.importJobs()]: { body: { importJobs: [created, running] } },
        [`POST ${startUrl}`]: { body: { importJob: { ...created, status: 'Pending' } } },
      });
      renderApp(USERS_PATH);
      const table = await screen.findByRole('table', { name: 'Import users' });
      const runningCell = await within(table).findByText('lc-cog-users-running');
      expect(
        within(runningCell.closest('tr') as HTMLElement).getByText('In progress'),
      ).toBeVisible();

      // Act
      await user.click(screen.getByRole('radio', { name: `Select ${created.jobName}` }));
      expect(screen.getByRole('button', { name: 'Stop' })).toBeDisabled();
      await user.click(screen.getByRole('button', { name: 'Start' }));

      // Assert
      expect(await screen.findByText(`Import job ${created.jobName} started.`)).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', startUrl)).toHaveLength(1);
      await user.click(screen.getByRole('radio', { name: `Select ${running.jobName}` }));
      expect(screen.getByRole('button', { name: 'Start' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Stop' })).toBeEnabled();
    });

    it('should stop a running job once confirmed', async () => {
      // Arrange
      const user = userEvent.setup();
      const running = createTestImportJob({ status: 'Pending' });
      const stopUrl = usersGroupsApiUrls.importJobAction(running.jobId, 'stop');
      let job = running;
      const fetchMock = mockUsersApi({
        [usersGroupsApiUrls.users()]: lateRoute({ body: { users: [ana, bob] } }),
        [usersGroupsApiUrls.importJobs()]: () => ({ body: { importJobs: [job] } }),
        [`POST ${stopUrl}`]: () => {
          job = { ...running, status: 'Stopping' };
          return { body: { importJob: job } };
        },
      });
      renderApp(USERS_PATH);
      await user.click(await screen.findByRole('radio', { name: `Select ${running.jobName}` }));
      await user.click(screen.getByRole('button', { name: 'Stop' }));
      const dialog = await screen.findByRole('dialog', { name: 'Stop import job?' });

      // Act
      await user.click(within(dialog).getByRole('button', { name: 'Stop' }));

      // Assert
      expect(await screen.findByText(`Import job ${running.jobName} stopped.`)).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', stopUrl)).toHaveLength(1);
    });

    it('should link a job that has started to its log stream', async () => {
      const started = createTestImportJob({
        jobId: 'import-Started001',
        jobName: 'started',
        status: 'Succeeded',
        startDate: '2026-11-20T10:01:00.000Z',
      });
      mockUsersApi({
        [usersGroupsApiUrls.importJobs()]: {
          body: { importJobs: [started, createTestImportJob()] },
        },
      });

      renderApp(USERS_PATH);

      const logGroup = `/aws/cognito/userpools/${TEST_POOL_ID}/lc-cog-test-pool`;
      const links = await screen.findAllByRole('link', { name: 'View logs' });
      expect(links.map((link) => link.getAttribute('href'))).toEqual([
        `/cloudwatch/log-groups/${encodeURIComponent(logGroup)}/streams/${encodeURIComponent('import-Started001/started')}`,
      ]);
    });

    it('should show the counts, "-" for the logs and the password hashing algorithm', async () => {
      mockUsersApi({
        [usersGroupsApiUrls.importJobs()]: {
          body: {
            importJobs: [
              createTestImportJob({
                status: 'Succeeded',
                importedUsers: 2,
                skippedUsers: 1,
                passwordHashingAlgorithm: 'BCRYPT',
              }),
            ],
          },
        },
      });

      renderApp(USERS_PATH);

      const table = await screen.findByRole('table', { name: 'Import users' });
      const row = await within(table).findByText('Succeeded');
      const cells = within(row.closest('tr') as HTMLElement).getAllByRole('cell');
      expect(cells.map((cell) => cell.textContent)).toEqual(
        expect.arrayContaining(['2', '1', '0', '-', 'BCRYPT']),
      );
    });
  });
});
