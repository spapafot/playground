import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import type { AccountSettingsView } from './account-settings-api';

const SETTINGS_API = '/api/ecs/account-settings';
const ROOT_ARN = 'arn:aws:iam::000000000000:root';

function settingsView(overrides: Record<string, string> = {}): AccountSettingsView {
  const values: Record<string, string> = {
    awsvpcTrunking: 'disabled',
    containerInsights: 'disabled',
    defaultLogDriverMode: 'non-blocking',
    fargateEventWindows: 'disabled',
    fargateTaskRetirementWaitPeriod: '7',
    guardDutyActivate: 'disabled',
    tagResourceAuthorization: 'disabled',
    ...overrides,
  };
  return {
    principalArn: 'arn:aws:iam::000000000000:user/emulator',
    settings: Object.entries(values).map(([name, value]) => ({
      name,
      value,
      principalArn: ROOT_ARN,
      type: 'aws_managed',
    })),
  };
}

describe('AccountSettingsPage', () => {
  it('should show the identity and the effective value of each setting', async () => {
    // Arrange
    mockApi({
      [SETTINGS_API]: {
        body: {
          accountSettings: settingsView({
            containerInsights: 'enhanced',
            tagResourceAuthorization: 'enabled',
          }),
        },
      },
    });

    // Act
    renderApp('/ecs/account-settings');

    // Assert
    expect(await screen.findByText('emulator')).toBeInTheDocument();
    expect(screen.getByText('Container Insights with enhanced observability')).toBeInTheDocument();
    expect(screen.getAllByText('Turned on')).toHaveLength(1);
    expect(screen.getAllByText('Turned off')).toHaveLength(3);
    expect(screen.getByText('Non-blocking')).toBeInTheDocument();
    expect(screen.getByText('7 days')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Update' })).toBeEnabled();
  });

  it('should save only the settings that changed', async () => {
    // Arrange
    const user = userEvent.setup();
    let view = settingsView();
    const fetchMock = mockApi({
      [`GET ${SETTINGS_API}`]: () => ({ body: { accountSettings: view } }),
      [`PUT ${SETTINGS_API}`]: () => {
        view = settingsView({ awsvpcTrunking: 'enabled', fargateTaskRetirementWaitPeriod: '14' });
        return { status: 204 };
      },
    });
    renderApp('/ecs/account-settings/edit');
    await user.click(await screen.findByRole('checkbox', { name: /AWSVPC Trunking/ }));
    await user.click(screen.getByRole('button', { name: /Fargate task retirement wait period/ }));
    await user.click(await screen.findByRole('option', { name: '14 days' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Account settings updated.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', SETTINGS_API)).toEqual([
      {
        settings: [
          { name: 'awsvpcTrunking', value: 'enabled' },
          { name: 'fargateTaskRetirementWaitPeriod', value: '14' },
        ],
      },
    ]);
    expect(await screen.findByText('14 days')).toBeInTheDocument();
  });

  it('should go back without a call when nothing changed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({ [SETTINGS_API]: { body: { accountSettings: settingsView() } } });
    renderApp('/ecs/account-settings/edit');
    await screen.findByRole('heading', { level: 1, name: 'Update account settings' });

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByRole('button', { name: 'Update' })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', SETTINGS_API)).toHaveLength(0);
  });
});
