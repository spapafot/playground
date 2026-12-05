import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, mockApi, renderApp } from '../../../test/test-utils';
import { poolsApiUrls } from './pools-test-data';

const LIMITS_PATH = '/cognito/user-pools/provisioned-limits';

async function chooseCategory(category: string): Promise<void> {
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: /Choose a category/ }));
  await user.click(await screen.findByRole('option', { name: category }));
}

describe('ProvisionedLimitsPage', () => {
  it('should ask for a category before showing a limit', async () => {
    mockApi({});

    renderApp(LIMITS_PATH);

    expect(
      await screen.findByText('Select an API category to view its provisioned limit details.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'This is an account-level setting. Changes apply to all user pools in this region.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Provisioned limits/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  it('should show the provisioned and free limit of the chosen category', async () => {
    // Arrange
    mockApi({
      [poolsApiUrls.provisionedLimit('UserCreation')]: {
        body: {
          limit: { category: 'UserCreation', provisionedLimitValue: 50, freeLimitValue: 25 },
        },
      },
    });
    renderApp(LIMITS_PATH);

    // Act
    await chooseCategory('UserCreation');

    // Assert
    expect(await screen.findByText('50 requests per second')).toBeInTheDocument();
    expect(screen.getByText('25 requests per second')).toBeInTheDocument();
  });

  it('should show the error with a retry button when the limit fails to load', async () => {
    mockApi({
      [poolsApiUrls.provisionedLimit('UserRead')]: {
        status: 400,
        body: errorBody('InvalidParameterException', 'Unknown API_CATEGORY category'),
      },
    });
    renderApp(LIMITS_PATH);

    await chooseCategory('UserRead');

    expect(await screen.findByText('Failed to load provisioned limit')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });
});
