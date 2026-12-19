import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createAccount, LOGS_ROLE_ARN } from '../rest-stages/rest-stages-test-data';

const ROLE_API_PATH = '/api/apigateway/account/cloudwatch-role';

function mockAccountApi(cloudwatchRoleArn: string | null) {
  return mockApi({
    '/api/apigateway/account': { body: { account: createAccount({ cloudwatchRoleArn }) } },
    '/api/apigateway/service-roles': {
      body: {
        roles: [
          {
            name: 'apigateway-logs',
            arn: LOGS_ROLE_ARN,
            servicePrincipals: ['apigateway.amazonaws.com'],
            createdAt: null,
          },
        ],
      },
    },
    [`PUT ${ROLE_API_PATH}`]: ({ body }) => ({
      body: {
        account: createAccount({
          cloudwatchRoleArn: (body as { roleArn?: string }).roleArn ?? null,
        }),
      },
    }),
  });
}

describe('SettingsPage', () => {
  it('should show the log role and the account throttling', async () => {
    // Arrange
    mockAccountApi(LOGS_ROLE_ARN);

    // Act
    renderApp('/apigateway/settings');

    // Assert
    expect(await screen.findByText(LOGS_ROLE_ARN)).toBeInTheDocument();
    expect(screen.getByText('10000 requests per second')).toBeInTheDocument();
    expect(screen.getByText('5000 requests')).toBeInTheDocument();
    const sideNavigation = within(screen.getByRole('navigation', { name: 'Service navigation' }));
    expect(sideNavigation.getByRole('link', { name: 'Settings' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('should remove the log role after confirmation', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockAccountApi(LOGS_ROLE_ARN);
    renderApp('/apigateway/settings');

    // Act
    await user.click(await screen.findByRole('button', { name: 'Remove role' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: 'Remove role' }));

    // Assert
    expect(
      await screen.findByText('Successfully removed the CloudWatch log role.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', ROLE_API_PATH)).toEqual([{ mode: 'none' }]);
    expect(screen.queryByRole('button', { name: 'Remove role' })).not.toBeInTheDocument();
  });
});

describe('EditSettingsPage', () => {
  it('should make a new log role when none is set', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockAccountApi(null);
    renderApp('/apigateway/settings/edit');
    const roleName = await screen.findByRole('textbox', { name: /Service role name/ });

    // Act
    await user.clear(roleName);
    await user.type(roleName, 'lc-logs-role');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Successfully updated the settings.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', ROLE_API_PATH)).toEqual([
      { mode: 'new', roleName: 'lc-logs-role' },
    ]);
  });

  it('should use an existing role', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockAccountApi(null);
    renderApp('/apigateway/settings/edit');
    await user.click(await screen.findByRole('radio', { name: 'Use an existing service role' }));

    // Act
    await user.click(screen.getByRole('button', { name: /Service role/ }));
    await user.click(await screen.findByRole('option', { name: /apigateway-logs/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText(LOGS_ROLE_ARN)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', ROLE_API_PATH)).toEqual([
      { mode: 'existing', roleArn: LOGS_ROLE_ARN },
    ]);
  });

  it('should ask for a role before saving', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockAccountApi(null);
    renderApp('/apigateway/settings/edit');
    await user.click(await screen.findByRole('radio', { name: 'Use an existing service role' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Choose a service role.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', ROLE_API_PATH)).toHaveLength(0);
  });
});
