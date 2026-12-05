import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { errorBody, mockApi, renderApp } from '../../../test/test-utils';
import { cognitoApiUrls } from '../cognito-test-data';

const HTTP_NOT_FOUND = 404;
const MISSING_POOL_ID = 'us-east-1_doesnotexist';

describe('Cognito pool pages for a pool that does not exist', () => {
  it('should show the not-found state instead of the users table', async () => {
    // Arrange
    mockApi({
      [cognitoApiUrls.userPool(MISSING_POOL_ID)]: {
        status: HTTP_NOT_FOUND,
        body: errorBody('ResourceNotFoundException', 'User pool does not exist.'),
      },
    });

    // Act
    renderApp(`/cognito/user-pools/${MISSING_POOL_ID}/user-management/users`);

    // Assert
    expect(await screen.findByText('User pool not found')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Go to user pools' })).toHaveAttribute(
      'href',
      '/cognito/user-pools',
    );
    expect(screen.queryByRole('button', { name: 'Create user' })).not.toBeInTheDocument();
  });

  it('should show the not-found state for an ID that cannot be a pool without asking the API', async () => {
    // Arrange
    const fetchMock = mockApi({});

    // Act
    renderApp('/cognito/user-pools/not-a-pool/overview');

    // Assert
    expect(await screen.findByText('User pool not found')).toBeVisible();
    const poolRequests = fetchMock.mock.calls.filter(([input]) =>
      String(input).startsWith('/api/cognito/user-pools/not-a-pool'),
    );
    expect(poolRequests).toHaveLength(0);
  });
});
