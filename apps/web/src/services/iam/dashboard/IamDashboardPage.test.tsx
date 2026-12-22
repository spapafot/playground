import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import {
  errorBody,
  getRequestBodies,
  lateRoute,
  mockApi,
  renderApp,
} from '../../../test/test-utils';
import { iamApiUrls } from '../iam-test-data';

const ALIAS_URL = '/api/iam/account-alias';
const EMPTY_SUMMARY = {
  summary: { users: 0, groups: 0, roles: 0, policies: 0, identityProviders: 0 },
};

describe('IamDashboardPage', () => {
  it('should render the page and side nav without Cloudscape warnings', async () => {
    // Arrange
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    mockApi({
      [iamApiUrls.summary]: { body: EMPTY_SUMMARY },
      [ALIAS_URL]: { body: { alias: null } },
    });

    // Act
    renderApp('/iam/dashboard');
    await screen.findByRole('link', { name: 'Roles (0)' });

    // Assert
    const cloudscapeWarnings = warn.mock.calls.filter((call) =>
      call.some((argument) => String(argument).includes('[AwsUi]')),
    );
    warn.mockRestore();
    expect(cloudscapeWarnings).toEqual([]);
  });

  it('should link each resource count to its list', async () => {
    // Arrange
    mockApi({
      [iamApiUrls.summary]: {
        body: { summary: { users: 2, groups: 1, roles: 3, policies: 4, identityProviders: 5 } },
      },
      [ALIAS_URL]: { body: { alias: null } },
    });

    // Act
    renderApp('/iam/dashboard');

    // Assert
    expect(await screen.findByRole('link', { name: 'Roles (3)' })).toHaveAttribute(
      'href',
      '/iam/roles',
    );
    expect(screen.getByRole('link', { name: 'User groups (1)' })).toHaveAttribute(
      'href',
      '/iam/groups',
    );
    expect(screen.getByRole('link', { name: 'Users (2)' })).toHaveAttribute('href', '/iam/users');
    expect(screen.getByRole('link', { name: 'Policies (4)' })).toHaveAttribute(
      'href',
      '/iam/policies',
    );
    expect(screen.getByRole('link', { name: 'Identity providers (5)' })).toHaveAttribute(
      'href',
      '/iam/identity-providers',
    );
    expect(screen.getByRole('button', { name: 'Copy Account ID' })).toBeInTheDocument();
  });

  it('should link the Policy simulator under Tools', async () => {
    // Arrange
    mockApi({
      [iamApiUrls.summary]: { body: EMPTY_SUMMARY },
      [ALIAS_URL]: { body: { alias: null } },
    });

    // Act
    renderApp('/iam/dashboard');

    // Assert
    expect(await screen.findByRole('heading', { level: 2, name: 'Tools' })).toBeVisible();
    expect(
      within(screen.getByRole('main')).getByRole('link', { name: 'Policy simulator' }),
    ).toHaveAttribute('href', '/iam/policy-simulator');
  });

  it('should open from the service root', async () => {
    // Arrange
    mockApi({
      [iamApiUrls.summary]: { body: { summary: { users: 0, groups: 0, roles: 0, policies: 0 } } },
    });

    // Act
    renderApp('/iam');

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: /IAM Dashboard/ })).toBeVisible();
  });

  it('should show the error with a Retry button', async () => {
    // Arrange
    mockApi({
      [iamApiUrls.summary]: { status: 503, body: errorBody('EMULATOR_UNREACHABLE', 'Down.') },
    });

    // Act
    renderApp('/iam/dashboard');

    // Assert
    expect(await screen.findByText('Failed to load IAM resources')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });

  describe('Account Alias', () => {
    it('should create an alias from the Create link', async () => {
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [iamApiUrls.summary]: { body: EMPTY_SUMMARY },
        [`GET ${ALIAS_URL}`]: { body: { alias: null } },
        [`PUT ${ALIAS_URL}`]: { status: 204 },
      });
      renderApp('/iam/dashboard');

      await user.click(await screen.findByRole('button', { name: 'Create account alias' }));
      const dialog = await screen.findByRole('dialog');
      await user.type(within(dialog).getByRole('textbox', { name: /Preferred alias/ }), 'my-team');
      await user.click(within(dialog).getByRole('button', { name: 'Create alias' }));

      await waitFor(() =>
        expect(getRequestBodies(fetchMock, 'PUT', ALIAS_URL)).toEqual([{ alias: 'my-team' }]),
      );
      expect(await screen.findByText('Account alias my-team saved.')).toBeVisible();
    });

    it('should explain an alias IAM would refuse and send nothing', async () => {
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [iamApiUrls.summary]: { body: EMPTY_SUMMARY },
        [`GET ${ALIAS_URL}`]: { body: { alias: null } },
      });
      renderApp('/iam/dashboard');

      await user.click(await screen.findByRole('button', { name: 'Create account alias' }));
      const dialog = await screen.findByRole('dialog');
      await user.type(within(dialog).getByRole('textbox', { name: /Preferred alias/ }), 'My_Team');
      await user.click(within(dialog).getByRole('button', { name: 'Create alias' }));

      expect(
        within(dialog).getByText('Use only lowercase letters, numbers and hyphens.'),
      ).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PUT', ALIAS_URL)).toEqual([]);
    });

    it('should delete the alias after the confirmation', async () => {
      const user = userEvent.setup();
      let isDeleted = false;
      const fetchMock = mockApi({
        [iamApiUrls.summary]: lateRoute({ body: EMPTY_SUMMARY }),
        [`GET ${ALIAS_URL}`]: () => ({ body: { alias: isDeleted ? null : 'my-team' } }),
        [`DELETE ${ALIAS_URL}`]: () => {
          isDeleted = true;
          return { status: 204 };
        },
      });
      renderApp('/iam/dashboard');

      expect(await screen.findByText('my-team')).toBeVisible();
      await user.click(screen.getByRole('button', { name: 'Delete account alias' }));
      await user.click(
        within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' }),
      );

      await waitFor(() => expect(getRequestBodies(fetchMock, 'DELETE', ALIAS_URL)).toHaveLength(1));
      expect(await screen.findByText('Account alias my-team deleted.')).toBeVisible();
    });
  });
});
