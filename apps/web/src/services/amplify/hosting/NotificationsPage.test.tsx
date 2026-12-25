import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { dismissAmplifyToast, resetNavbarState } from '../ui';
import { APP_ID, appPath, appRoutes } from './hosting-test-fixtures';
import type { BuildNotification } from './hosting-types';

const NOTIFICATIONS_PATH = appPath('/notifications');

const NOTIFICATIONS: BuildNotification[] = [
  { branch: null, email: 'team@example.com', status: 'Confirmed' },
  { branch: 'main', email: 'lead@example.com', status: 'Pending confirmation' },
];

describe('NotificationsPage', () => {
  afterEach(() => {
    resetNavbarState();
    dismissAmplifyToast();
  });

  it('should list every notification with its branch and status', async () => {
    // Arrange
    mockApi({ ...appRoutes(), [NOTIFICATIONS_PATH]: { body: { notifications: NOTIFICATIONS } } });

    // Act
    renderApp(`/amplify/apps/${APP_ID}/notifications`);

    // Assert
    const table = await screen.findByRole('table', { name: 'Build notifications' });
    const teamRow = await within(table).findByRole('row', { name: /team@example\.com/ });
    expect(within(teamRow).getByText('All branches')).toBeInTheDocument();
    expect(within(teamRow).getByText('Confirmed')).toBeInTheDocument();
    const leadRow = within(table).getByRole('row', { name: /lead@example\.com/ });
    expect(within(leadRow).getByText('main')).toBeInTheDocument();
    expect(within(leadRow).getByText('Pending confirmation')).toBeInTheDocument();
  });

  it('should show the error state when notifications fail to load', async () => {
    // Arrange
    mockApi({ ...appRoutes(), [NOTIFICATIONS_PATH]: { status: 500, body: {} } });

    // Act
    renderApp(`/amplify/apps/${APP_ID}/notifications`);

    // Assert
    expect(await screen.findByText('Failed to load notifications')).toBeInTheDocument();
  });
});

describe('EditNotificationsPage', () => {
  afterEach(() => {
    resetNavbarState();
    dismissAmplifyToast();
  });

  it('should show the Branch label above the branch field of each row', async () => {
    // Arrange
    mockApi({ ...appRoutes(), [NOTIFICATIONS_PATH]: { body: { notifications: [] } } });

    // Act
    renderApp(`/amplify/apps/${APP_ID}/notifications/edit`);

    // Assert
    const branch = await screen.findByRole('combobox', { name: 'Branch' });
    const label = document.querySelector(`label[for="${branch.id}"]`);
    expect(label).toHaveTextContent('Branch');
    expect(label).not.toHaveClass('amplify-visually-hidden');
  });

  it('should check the email of every row before saving', async () => {
    // Arrange
    const fetchMock = mockApi({
      ...appRoutes(),
      [NOTIFICATIONS_PATH]: { body: { notifications: [] } },
    });
    const user = userEvent.setup();
    renderApp(`/amplify/apps/${APP_ID}/notifications/edit`);
    await screen.findByLabelText('Email');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await user.type(screen.getByLabelText('Email'), 'not-an-email');

    // Assert
    expect(screen.getByText('Enter a valid email address.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', NOTIFICATIONS_PATH)).toEqual([]);
  });

  it('should send the rows with the opened ones, then show the toast', async () => {
    // Arrange
    const fetchMock = mockApi({
      ...appRoutes(),
      [NOTIFICATIONS_PATH]: { body: { notifications: NOTIFICATIONS } },
    });
    const user = userEvent.setup();
    renderApp(`/amplify/apps/${APP_ID}/notifications/edit`);
    await screen.findAllByLabelText('Email');

    // Act
    await user.click(screen.getByRole('button', { name: 'Add new' }));
    const emails = screen.getAllByLabelText('Email');
    await user.type(emails[2] as HTMLElement, 'dev@example.com');
    const branches = screen.getAllByRole('combobox', { name: 'Branch' });
    await user.clear(branches[2] as HTMLElement);
    await user.type(branches[2] as HTMLElement, 'dev');
    await user.click(screen.getAllByRole('button', { name: 'Remove' })[0] as HTMLElement);
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText('Successfully updated notifications.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', NOTIFICATIONS_PATH)).toEqual([
      {
        notifications: [
          { branch: 'main', email: 'lead@example.com' },
          { branch: 'dev', email: 'dev@example.com' },
        ],
        loaded: {
          notifications: [
            { branch: null, email: 'team@example.com' },
            { branch: 'main', email: 'lead@example.com' },
          ],
        },
      },
    ]);
  });

  it('should add an edited email again only after it said that somebody removed it', async () => {
    // Arrange
    const [team, lead] = NOTIFICATIONS;
    const fetchMock = mockApi({
      ...appRoutes(),
      ...changedElsewhere({
        read: NOTIFICATIONS_PATH,
        save: `PUT ${NOTIFICATIONS_PATH}`,
        before: { notifications: [team, lead] },
        after: { notifications: [team] },
        saved: { body: { notifications: NOTIFICATIONS } },
      }),
    });
    const user = userEvent.setup();
    renderApp(`/amplify/apps/${APP_ID}/notifications/edit`);
    const branches = await screen.findAllByRole('combobox', { name: 'Branch' });
    await user.clear(branches[1] as HTMLElement);
    await user.type(branches[1] as HTMLElement, 'dev');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText(/Saving again adds lead@example\.com \(dev\)\./);
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText('Successfully updated notifications.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', NOTIFICATIONS_PATH)[1]).toEqual({
      notifications: [
        { branch: null, email: 'team@example.com' },
        { branch: 'dev', email: 'lead@example.com' },
      ],
      loaded: { notifications: [{ branch: null, email: 'team@example.com' }] },
    });
  });

  it('should go back without a request when nothing was changed', async () => {
    // Arrange: AWS accepts this address, the check of the form does not
    const stored: BuildNotification[] = [
      { branch: 'main', email: 'ops@localhost', status: 'Confirmed' },
    ];
    const fetchMock = mockApi({
      ...appRoutes(),
      [NOTIFICATIONS_PATH]: { body: { notifications: stored } },
    });
    const user = userEvent.setup();
    renderApp(`/amplify/apps/${APP_ID}/notifications/edit`);
    await screen.findByLabelText('Email');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByRole('table', { name: 'Build notifications' })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', NOTIFICATIONS_PATH)).toEqual([]);
  });

  it('should reject a branch the app does not have', async () => {
    // Arrange
    mockApi({ ...appRoutes(), [NOTIFICATIONS_PATH]: { body: { notifications: [] } } });
    const user = userEvent.setup();
    renderApp(`/amplify/apps/${APP_ID}/notifications/edit`);
    await user.type(await screen.findByLabelText('Email'), 'a@example.com');

    // Act
    const branch = screen.getByRole('combobox', { name: 'Branch' });
    await user.clear(branch);
    await user.type(branch, 'nope');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(screen.getByText('Choose a branch.')).toBeInTheDocument();
  });
});
