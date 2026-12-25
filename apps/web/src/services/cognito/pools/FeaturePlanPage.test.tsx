import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { cognitoApiUrls, createUserPoolDetail, TEST_POOL_ID } from '../cognito-test-data';
import { poolsApiUrls } from './pools-test-data';

const FEATURE_PLAN_PATH = `/cognito/user-pools/${TEST_POOL_ID}/settings/feature-plan`;

function getRowOf(feature: string): HTMLElement {
  const row = screen.getByRole('rowheader', { name: feature }).closest('tr');
  if (!row) throw new Error(`No row for ${feature}`);
  return row;
}

describe('FeaturePlanPage', () => {
  it('should mark the current plan and offer the other one', async () => {
    // Arrange
    mockApi({ [cognitoApiUrls.userPool()]: { body: { userPool: createUserPoolDetail() } } });

    // Act
    renderApp(FEATURE_PLAN_PATH);

    // Assert
    expect(
      await screen.findByRole('columnheader', { name: /^Current plan Essentials/ }),
    ).toBeVisible();
    expect(screen.getByRole('button', { name: 'Switch to Plus' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Switch to Essentials' })).not.toBeInTheDocument();
    expect(
      within(getRowOf('Session tracking')).getAllByRole('img', { name: 'Included' }),
    ).toHaveLength(2);
    expect(
      within(getRowOf('Export user activity logs')).getAllByRole('img', { name: 'Included' }),
    ).toHaveLength(1);
    expect(within(getRowOf('Multi-Region replication')).getAllByText('Add-on')).toHaveLength(2);
  });

  it('should switch to Plus after the confirmation', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [cognitoApiUrls.userPool()]: { body: { userPool: createUserPoolDetail() } },
      [`PUT ${poolsApiUrls.featurePlan()}`]: { status: 204 },
    });
    renderApp(FEATURE_PLAN_PATH);
    await user.click(await screen.findByRole('button', { name: 'Switch to Plus' }));
    const dialog = await screen.findByRole('dialog', { name: 'Switch to Plus?' });

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Switch to Plus' }));

    // Assert
    expect(
      await screen.findByText('User pool lc-cog-test-pool switched to the Plus plan.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', poolsApiUrls.featurePlan())).toEqual([
      { tier: 'PLUS' },
    ]);
  });

  it('should show why the emulator refused the switch in the dialog', async () => {
    // Arrange
    const user = userEvent.setup();
    const message = 'The following features need to be disabled for the ESSENTIALS pricing tier.';
    mockApi({
      [cognitoApiUrls.userPool()]: {
        body: { userPool: createUserPoolDetail({ tier: 'PLUS' }) },
      },
      [`PUT ${poolsApiUrls.featurePlan()}`]: {
        status: 400,
        body: errorBody('FeatureUnavailableInTierException', message),
      },
    });
    renderApp(FEATURE_PLAN_PATH);
    await user.click(await screen.findByRole('button', { name: 'Switch to Essentials' }));
    const dialog = await screen.findByRole('dialog', { name: 'Switch to Essentials?' });

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Switch to Essentials' }));

    // Assert
    expect(await within(dialog).findByText(message)).toBeInTheDocument();
  });

  it('should note a Lite pool and offer both plans', async () => {
    mockApi({
      [cognitoApiUrls.userPool()]: { body: { userPool: createUserPoolDetail({ tier: 'LITE' }) } },
    });

    renderApp(FEATURE_PLAN_PATH);

    expect(await screen.findByText('This user pool is on the Lite plan.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Switch to Essentials' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Switch to Plus' })).toBeInTheDocument();
    expect(screen.queryByText('Current plan')).not.toBeInTheDocument();
  });
});
