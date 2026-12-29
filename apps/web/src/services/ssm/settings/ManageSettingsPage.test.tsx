import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { ssmPaths } from '../ssm-paths';
import { DEFAULT_SETTINGS, SETTINGS_URL } from '../ssm-test-data';

describe('ManageSettingsPage', () => {
  it('should save only the changed setting', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`GET ${SETTINGS_URL}`]: { body: DEFAULT_SETTINGS },
      [`PUT ${SETTINGS_URL}`]: { status: 204 },
    });
    renderApp(ssmPaths.manageSettings);

    // Act
    await user.click(await screen.findByRole('radio', { name: /^Advanced/ }));
    await user.click(screen.getByRole('button', { name: 'Save settings' }));

    // Assert
    expect(await screen.findByText('The settings of Parameter Store were saved.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', SETTINGS_URL)).toEqual([{ defaultTier: 'Advanced' }]);
  });

  it('should offer intelligent tiering only when it is stored', async () => {
    // Arrange
    mockApi({
      [SETTINGS_URL]: {
        body: { settings: { defaultTier: 'Intelligent-Tiering', highThroughput: false } },
      },
    });

    // Act
    renderApp(ssmPaths.manageSettings);

    // Assert
    expect(await screen.findByRole('radio', { name: /^Intelligent-Tiering/ })).toBeChecked();
  });

  it('should keep the form and say why a save failed', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [`GET ${SETTINGS_URL}`]: { body: DEFAULT_SETTINGS },
      [`PUT ${SETTINGS_URL}`]: { status: 500, body: errorBody('InternalServerError', 'No luck') },
    });
    renderApp(ssmPaths.manageSettings);

    // Act
    await user.click(await screen.findByRole('radio', { name: 'Higher throughput' }));
    await user.click(screen.getByRole('button', { name: 'Save settings' }));

    // Assert
    expect(await screen.findByText('No luck')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Higher throughput' })).toBeChecked();
  });
});
