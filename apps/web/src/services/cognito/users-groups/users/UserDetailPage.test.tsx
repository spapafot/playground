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
import { authenticationApiUrls } from '../../authentication/authentication-test-data';
import { cognitoApiUrls, createUserPoolDetail, TEST_POOL_ID } from '../../cognito-test-data';
import type { UserPoolDetail } from '../../cognito-types';
import type { CognitoUser } from '../users-groups-types';
import {
  createTestAuthEvent,
  createTestDevice,
  createTestGroup,
  createTestSession,
  createTestUser,
  TEST_SUB,
  usersGroupsApiUrls,
} from '../users-groups-test-data';

const USERS_PATH = `/cognito/user-pools/${TEST_POOL_ID}/user-management/users`;
const DETAIL_PATH = `${USERS_PATH}/details/${TEST_SUB}`;
const admins = createTestGroup();
const readers = createTestGroup({ groupName: 'readers', description: null, precedence: null });

const SESSION_TRACKING_URL = authenticationApiUrls.setting('session-tracking');
const sessionTracking = (isEnabled: boolean) => ({
  body: { sessionTracking: { isEnabled, maxSessionsPerUser: 20 } },
});

interface DetailMockOptions {
  user?: CognitoUser;
  pool?: UserPoolDetail;
  routes?: Parameters<typeof mockApi>[0];
}

function mockDetailApi({ user = createTestUser(), pool, routes = {} }: DetailMockOptions = {}) {
  return mockApi({
    [cognitoApiUrls.userPool()]: { body: { userPool: pool ?? createUserPoolDetail() } },
    [usersGroupsApiUrls.user(user.userName)]: { body: { user } },
    [usersGroupsApiUrls.userGroups(user.userName)]: { body: { groups: [admins] } },
    [usersGroupsApiUrls.groups()]: { body: { groups: [admins, readers] } },
    [usersGroupsApiUrls.users()]: { body: { users: [user] } },
    [usersGroupsApiUrls.importJobs()]: { body: { importJobs: [] } },
    [SESSION_TRACKING_URL]: sessionTracking(false),
    ...routes,
  });
}

async function openDetail(): Promise<void> {
  renderApp(DETAIL_PATH);
  await screen.findByRole('heading', { level: 2, name: 'User information' });
}

async function chooseAction(user: ReturnType<typeof userEvent.setup>, item: string) {
  await user.click(screen.getByRole('button', { name: 'Actions' }));
  await user.click(screen.getByRole('menuitem', { name: item }));
}

describe('UserDetailPage', () => {
  it('should show the user information, attributes and group memberships', async () => {
    mockDetailApi();

    await openDetail();

    expect(screen.getByRole('heading', { level: 1, name: TEST_SUB })).toBeInTheDocument();
    expect(screen.getAllByText('ana@example.com').length).toBeGreaterThan(0);
    expect(screen.getByText('Force change password')).toBeInTheDocument();
    const attributes = screen.getByRole('table', { name: 'User attributes' });
    expect(within(attributes).getByText('email_verified')).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'admins' })).toHaveAttribute(
      'href',
      `/cognito/user-pools/${TEST_POOL_ID}/user-management/groups/details/admins`,
    );
    expect(screen.queryByRole('heading', { name: /Devices/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Sessions/ })).not.toBeInTheDocument();
  });

  describe('devices', () => {
    const trackingPool = createUserPoolDetail({
      deviceConfiguration: {
        challengeRequiredOnNewDevice: false,
        deviceOnlyRememberedOnUserPrompt: true,
      },
    });

    it('should say that a user has no device', async () => {
      mockDetailApi({
        pool: trackingPool,
        routes: { [usersGroupsApiUrls.userDevices(TEST_SUB)]: { body: { devices: [] } } },
      });

      await openDetail();

      expect(await screen.findByRole('heading', { level: 2, name: /Devices/ })).toBeInTheDocument();
      expect(await screen.findByText('No devices')).toBeInTheDocument();
    });

    it('should remember a device, stop it again and forget the device', async () => {
      // Arrange
      const user = userEvent.setup();
      let devices = [createTestDevice()];
      const url = usersGroupsApiUrls.userDevice(TEST_SUB, createTestDevice().deviceKey);
      const fetchMock = mockDetailApi({
        pool: trackingPool,
        routes: {
          [usersGroupsApiUrls.userDevices(TEST_SUB)]: () => ({ body: { devices } }),
          [`PUT ${url}`]: () => {
            devices = devices.map((device) => ({ ...device, isRemembered: !device.isRemembered }));
            return { status: 204 };
          },
          [`DELETE ${url}`]: () => {
            devices = [];
            return { status: 204 };
          },
        },
      });
      await openDetail();

      // Act
      await user.click(await screen.findByRole('radio', { name: 'Select Laptop' }));
      await user.click(screen.getByRole('button', { name: 'Remember' }));
      await user.click(await screen.findByRole('button', { name: 'Do not remember' }));
      await screen.findByRole('button', { name: 'Remember' });
      await user.click(screen.getByRole('button', { name: 'Forget' }));
      const dialog = await screen.findByRole('dialog', { name: 'Forget device?' });
      await user.click(within(dialog).getByRole('button', { name: 'Forget' }));

      // Assert
      expect(await screen.findByText('Device Laptop forgotten.')).toBeVisible();
      expect(await screen.findByText('No devices')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PUT', url)).toEqual([
        { isRemembered: true },
        { isRemembered: false },
      ]);
    });

    it('should keep the dialog open with the reason when forgetting fails', async () => {
      const user = userEvent.setup();
      const url = usersGroupsApiUrls.userDevice(TEST_SUB, createTestDevice().deviceKey);
      mockDetailApi({
        pool: trackingPool,
        routes: {
          [usersGroupsApiUrls.userDevices(TEST_SUB)]: { body: { devices: [createTestDevice()] } },
          [`DELETE ${url}`]: { status: 400, body: errorBody('Refused', 'Not now.') },
        },
      });
      await openDetail();

      await user.click(await screen.findByRole('radio', { name: 'Select Laptop' }));
      await user.click(screen.getByRole('button', { name: 'Forget' }));
      const dialog = await screen.findByRole('dialog', { name: 'Forget device?' });
      await user.click(within(dialog).getByRole('button', { name: 'Forget' }));

      expect(await within(dialog).findByText('Not now.')).toBeVisible();
    });
  });

  describe('sessions', () => {
    it('should list the sessions of a pool that tracks them and revoke one', async () => {
      // Arrange
      const user = userEvent.setup();
      const token = createTestSession();
      const sso = createTestSession({
        sessionId: 'sso0123456789abcdefghijklmno',
        type: 'SSO',
        clientId: null,
      });
      let sessions = [token, sso];
      mockDetailApi({
        routes: {
          [SESSION_TRACKING_URL]: sessionTracking(true),
          [usersGroupsApiUrls.userSessions(TEST_SUB)]: () => ({ body: { sessions } }),
          [`DELETE ${usersGroupsApiUrls.userSession(TEST_SUB, token.sessionId)}`]: () => {
            sessions = [sso];
            return { status: 204 };
          },
        },
      });
      await openDetail();
      expect(await screen.findByRole('link', { name: '1example23456789' })).toHaveAttribute(
        'href',
        `/cognito/user-pools/${TEST_POOL_ID}/applications/app-clients/1example23456789`,
      );
      expect(screen.getByRole('cell', { name: 'SSO session' })).toBeVisible();

      // Act
      await user.click(screen.getByRole('radio', { name: `Select ${token.sessionId}` }));
      await user.click(screen.getByRole('button', { name: 'Revoke' }));
      const dialog = await screen.findByRole('dialog', { name: 'Revoke session?' });
      await user.click(within(dialog).getByRole('button', { name: 'Revoke' }));

      // Assert
      expect(await screen.findByText(`Session ${token.sessionId} revoked.`)).toBeVisible();
      await waitFor(() =>
        expect(screen.queryByRole('cell', { name: 'Token session' })).not.toBeInTheDocument(),
      );
      expect(screen.getByRole('button', { name: 'Revoke' })).toBeDisabled();
    });

    it('should keep the dialog open when the session is already gone', async () => {
      const user = userEvent.setup();
      const session = createTestSession();
      mockDetailApi({
        routes: {
          [SESSION_TRACKING_URL]: sessionTracking(true),
          [usersGroupsApiUrls.userSessions(TEST_SUB)]: { body: { sessions: [session] } },
          [`DELETE ${usersGroupsApiUrls.userSession(TEST_SUB, session.sessionId)}`]: {
            status: 404,
            body: errorBody('ResourceNotFoundException', 'Session not found.'),
          },
        },
      });
      await openDetail();

      await user.click(await screen.findByRole('radio', { name: `Select ${session.sessionId}` }));
      await user.click(screen.getByRole('button', { name: 'Revoke' }));
      const dialog = await screen.findByRole('dialog', { name: 'Revoke session?' });
      await user.click(within(dialog).getByRole('button', { name: 'Revoke' }));

      expect(await within(dialog).findByText('Session not found.')).toBeVisible();
    });

    it('should keep the reason in the dialog when tracking was turned off elsewhere', async () => {
      // Arrange
      const user = userEvent.setup();
      const session = createTestSession();
      let isEnabled = true;
      const notEnabled = {
        status: 400,
        body: errorBody('OperationNotEnabledException', 'Session tracking is not enabled.'),
      };
      mockDetailApi({
        routes: {
          [SESSION_TRACKING_URL]: () => sessionTracking(isEnabled),
          [usersGroupsApiUrls.userSessions(TEST_SUB)]: () =>
            isEnabled ? { body: { sessions: [session] } } : notEnabled,
          [`DELETE ${usersGroupsApiUrls.userSession(TEST_SUB, session.sessionId)}`]: () => {
            isEnabled = false;
            return notEnabled;
          },
        },
      });
      await openDetail();
      await user.click(await screen.findByRole('radio', { name: `Select ${session.sessionId}` }));
      await user.click(screen.getByRole('button', { name: 'Revoke' }));

      // Act
      const dialog = await screen.findByRole('dialog', { name: 'Revoke session?' });
      await user.click(within(dialog).getByRole('button', { name: 'Revoke' }));

      // Assert
      expect(await within(dialog).findByText('Session tracking is not enabled.')).toBeVisible();
      await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
      await user.click(await screen.findByRole('button', { name: 'Retry' }));
      await waitFor(() =>
        expect(screen.queryByText('Session tracking is not enabled.')).not.toBeInTheDocument(),
      );
    });
  });

  describe('user event history', () => {
    it('should list the events of a pool with threat protection and take feedback', async () => {
      // Arrange
      const user = userEvent.setup();
      let first = createTestAuthEvent();
      const blocked = createTestAuthEvent({
        eventId: 'event-2',
        eventResponse: 'Fail',
        riskDecision: 'Block',
        riskLevel: 'High',
        ipAddress: '203.0.113.9',
      });
      const feedbackUrl = usersGroupsApiUrls.eventFeedback(TEST_SUB, first.eventId);
      const fetchMock = mockDetailApi({
        pool: createUserPoolDetail({
          threatProtection: { standardAuthMode: 'AUDIT', customAuthMode: 'OFF' },
        }),
        routes: {
          [usersGroupsApiUrls.userAuthEvents(TEST_SUB)]: () => ({
            body: { authEvents: [first], nextToken: 'more' },
          }),
          [usersGroupsApiUrls.userAuthEvents(TEST_SUB, '?nextToken=more')]: {
            body: { authEvents: [blocked], nextToken: null },
          },
          [`PUT ${feedbackUrl}`]: () => {
            first = { ...first, feedback: { value: 'Invalid', provider: 'Admin', date: null } };
            return { status: 204 };
          },
        },
      });
      await openDetail();

      // Act
      await user.click(await screen.findByRole('button', { name: 'Load more events' }));
      const blockedRow = (await screen.findByText('203.0.113.9')).closest('tr');
      const [firstRow] = screen.getAllByRole('radio', { name: /^Select Sign-in of/ });
      await user.click(firstRow!);
      await user.click(screen.getByRole('button', { name: 'Mark as invalid' }));

      // Assert
      expect(screen.getByText(/does not log sign-ins on its own sign-in pages/)).toBeVisible();
      expect(blockedRow).toHaveTextContent('Blocked, high level');
      expect(await screen.findByText('Event marked as invalid.')).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PUT', feedbackUrl)).toEqual([{ feedback: 'Invalid' }]);
      expect(await screen.findByRole('cell', { name: 'Invalid' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Mark as invalid' })).toBeDisabled();
    });

    it('should not ask for events while threat protection is off', async () => {
      const fetchMock = mockDetailApi();

      await openDetail();

      expect(screen.queryByRole('heading', { name: /User event history/ })).not.toBeInTheDocument();
      const eventsUrl = usersGroupsApiUrls.userAuthEvents(TEST_SUB);
      expect(getRequestBodies(fetchMock, 'GET', eventsUrl)).toEqual([]);
    });
  });

  it('should show a not found state for a user that does not exist', async () => {
    mockApi({
      [cognitoApiUrls.userPool()]: { body: { userPool: createUserPoolDetail() } },
      [usersGroupsApiUrls.user(TEST_SUB)]: {
        status: 404,
        body: errorBody('UserNotFoundException', 'User does not exist.'),
      },
    });

    renderApp(DETAIL_PATH);

    expect(await screen.findByText('User not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to Users' })).toHaveAttribute('href', USERS_PATH);
  });

  it('should disable user access once confirmed', async () => {
    // Arrange
    const user = userEvent.setup();
    const disableUrl = usersGroupsApiUrls.userAction(TEST_SUB, 'disable');
    const fetchMock = mockDetailApi({ routes: { [`POST ${disableUrl}`]: { status: 204 } } });
    await openDetail();

    // Act
    await chooseAction(user, 'Disable user access');
    const dialog = await screen.findByRole('dialog', { name: 'Disable user access?' });
    await user.click(within(dialog).getByRole('button', { name: 'Disable' }));

    // Assert
    expect(await screen.findByText('User access disabled for ana@example.com.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', disableUrl)).toHaveLength(1);
  });

  it('should enable a disabled user and confirm an unconfirmed one at once', async () => {
    // Arrange
    const user = userEvent.setup();
    const enableUrl = usersGroupsApiUrls.userAction(TEST_SUB, 'enable');
    const confirmUrl = usersGroupsApiUrls.userAction(TEST_SUB, 'confirm');
    const fetchMock = mockDetailApi({
      user: createTestUser({ enabled: false, userStatus: 'UNCONFIRMED' }),
      routes: {
        [`POST ${enableUrl}`]: { status: 204 },
        [`POST ${confirmUrl}`]: { status: 204 },
      },
    });
    await openDetail();

    // Act
    await chooseAction(user, 'Enable user access');
    await screen.findByText('User access enabled for ana@example.com.');
    await chooseAction(user, 'Confirm account');

    // Assert
    expect(await screen.findByText('Account of user ana@example.com confirmed.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', enableUrl)).toHaveLength(1);
    expect(getRequestBodies(fetchMock, 'POST', confirmUrl)).toHaveLength(1);
  });

  it('should only offer Confirm account to an unconfirmed user', async () => {
    const user = userEvent.setup();
    mockDetailApi();
    await openDetail();

    await user.click(screen.getByRole('button', { name: 'Actions' }));

    expect(screen.getByRole('menuitem', { name: 'Set password' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Confirm account' })).not.toBeInTheDocument();
  });

  it('should not offer Reset password before the user has set a password', async () => {
    const user = userEvent.setup();
    mockDetailApi();
    await openDetail();

    await user.click(screen.getByRole('button', { name: 'Actions' }));

    expect(screen.getByRole('menuitem', { name: /Reset password/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('should reset the password and sign the user out once each is confirmed', async () => {
    // Arrange
    const user = userEvent.setup();
    const resetUrl = usersGroupsApiUrls.userAction(TEST_SUB, 'reset-password');
    const signOutUrl = usersGroupsApiUrls.userAction(TEST_SUB, 'global-sign-out');
    const fetchMock = mockDetailApi({
      user: createTestUser({ userStatus: 'CONFIRMED' }),
      routes: { [`POST ${resetUrl}`]: { status: 204 }, [`POST ${signOutUrl}`]: { status: 204 } },
    });
    await openDetail();

    // Act
    await chooseAction(user, 'Reset password');
    let dialog = await screen.findByRole('dialog', { name: 'Reset password?' });
    await user.click(within(dialog).getByRole('button', { name: 'Reset password' }));
    await screen.findByText('Password reset for user ana@example.com.');
    await chooseAction(user, 'Sign out of all sessions');
    dialog = await screen.findByRole('dialog', { name: 'Sign out of all sessions?' });
    await user.click(within(dialog).getByRole('button', { name: 'Sign out' }));

    // Assert
    expect(
      await screen.findByText('User ana@example.com signed out of all sessions.'),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', resetUrl)).toHaveLength(1);
    expect(getRequestBodies(fetchMock, 'POST', signOutUrl)).toHaveLength(1);
  });

  it('should set a permanent password that meets the policy', async () => {
    // Arrange
    const user = userEvent.setup();
    const passwordUrl = usersGroupsApiUrls.userAction(TEST_SUB, 'password');
    const fetchMock = mockDetailApi({ routes: { [`POST ${passwordUrl}`]: { status: 204 } } });
    await openDetail();
    await chooseAction(user, 'Set password');
    const dialog = await screen.findByRole('dialog', { name: 'Set password' });
    await user.type(within(dialog).getByLabelText('Password'), 'weak');
    await user.click(within(dialog).getByRole('button', { name: 'Set password' }));
    expect(within(dialog).getByText(/must meet the password policy/)).toBeVisible();

    // Act
    await user.clear(within(dialog).getByLabelText('Password'));
    await user.type(within(dialog).getByLabelText('Password'), 'Passw0rd!');
    await user.click(within(dialog).getByRole('checkbox', { name: /Set as a permanent password/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Set password' }));

    // Assert
    expect(await screen.findByText('Password for user ana@example.com set.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', passwordUrl)).toEqual([
      { password: 'Passw0rd!', permanent: true },
    ]);
  });

  it('should show the emulator refusing a password inside the dialog', async () => {
    // Arrange: the flash area sits behind the modal overlay, so the refusal belongs in the dialog
    const user = userEvent.setup();
    const passwordUrl = usersGroupsApiUrls.userAction(TEST_SUB, 'password');
    mockDetailApi({
      routes: {
        [`POST ${passwordUrl}`]: {
          status: 400,
          body: errorBody('InvalidPasswordException', 'Password has previously been used'),
        },
      },
    });
    await openDetail();
    await chooseAction(user, 'Set password');
    const dialog = await screen.findByRole('dialog', { name: 'Set password' });
    await user.type(within(dialog).getByLabelText('Password'), 'Passw0rd!');

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Set password' }));

    // Assert
    expect(await within(dialog).findByText('Password has previously been used')).toBeVisible();
    expect(within(dialog).getByText('Failed to set the password of ana@example.com')).toBeVisible();
  });

  it('should add the user to a group it does not belong to yet', async () => {
    // Arrange
    const user = userEvent.setup();
    const memberUrl = usersGroupsApiUrls.member('readers', TEST_SUB);
    const fetchMock = mockDetailApi({ routes: { [`PUT ${memberUrl}`]: { status: 204 } } });
    await openDetail();
    const memberships = await screen.findByRole('table', { name: 'Group memberships' });
    await within(memberships).findByRole('link', { name: 'admins' });

    // Act
    await user.click(
      screen.getAllByRole('button', { name: 'Add user to group' })[0] as HTMLElement,
    );
    const dialog = await screen.findByRole('dialog', { name: 'Add user to group' });
    await user.click(within(dialog).getByRole('button', { name: /Group/ }));
    expect(within(dialog).queryByRole('option', { name: /admins/ })).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('option', { name: /readers/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Add' }));

    // Assert
    expect(await screen.findByText('User ana@example.com added to group readers.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', memberUrl)).toHaveLength(1);
  });

  it('should remove the user from the selected group once confirmed', async () => {
    // Arrange
    const user = userEvent.setup();
    let isMember = true;
    const memberUrl = usersGroupsApiUrls.member('admins', TEST_SUB);
    const fetchMock = mockDetailApi({
      routes: {
        // The user's groups drop the row while the pool's groups are still being read again
        [usersGroupsApiUrls.groups()]: lateRoute({ body: { groups: [admins, readers] } }),
        [usersGroupsApiUrls.userGroups(createTestUser().userName)]: () => ({
          body: { groups: isMember ? [admins] : [] },
        }),
        [`DELETE ${memberUrl}`]: () => {
          isMember = false;
          return { status: 204 };
        },
      },
    });
    await openDetail();
    await user.click(await screen.findByRole('radio', { name: 'Select admins' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Remove user from group' }));
    const dialog = await screen.findByRole('dialog', { name: 'Remove user from group?' });
    await user.click(within(dialog).getByRole('button', { name: 'Remove' }));

    // Assert
    expect(
      await screen.findByText('User ana@example.com removed from group admins.'),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'DELETE', memberUrl)).toHaveLength(1);
  });

  it('should delete the user and return to the users list', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDetailApi({
      routes: { [`DELETE ${usersGroupsApiUrls.user(TEST_SUB)}`]: { status: 204 } },
    });
    await openDetail();

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete user' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete user?' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('User ana@example.com deleted.')).toBeVisible();
    expect(await screen.findByRole('heading', { level: 1, name: /Users/ })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', usersGroupsApiUrls.user(TEST_SUB))).toHaveLength(
      1,
    );
  });

  it('should open a user whose name holds a slash', async () => {
    const teamUser = createTestUser({ userName: 'team/ana', sub: 'sub-2' });
    mockDetailApi({ user: teamUser });

    renderApp(`${USERS_PATH}/details/${encodeURIComponent('team/ana')}`);

    expect(await screen.findByRole('heading', { level: 1, name: 'team/ana' })).toBeInTheDocument();
    expect(
      await screen.findByRole('heading', { level: 2, name: 'User information' }),
    ).toBeVisible();
  });
});
