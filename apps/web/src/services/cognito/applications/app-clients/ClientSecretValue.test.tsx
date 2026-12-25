import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { mockApi, renderApp } from '../../../../test/test-utils';
import { cognitoApiUrls, createUserPoolDetail, TEST_POOL_ID } from '../../cognito-test-data';
import {
  applicationsApiUrls,
  createAppClientDetail,
  TEST_CLIENT_ID,
} from '../applications-test-data';

// A file of its own, because React reports a missing key only once per component and module
describe('ClientSecretValue', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should show the masked secret without a warning of React', async () => {
    // Arrange
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mockApi({
      [cognitoApiUrls.userPool()]: { body: { userPool: createUserPoolDetail() } },
      [applicationsApiUrls.appClient()]: { body: { appClient: createAppClientDetail() } },
      [applicationsApiUrls.clientSecrets()]: { body: { clientSecrets: [] } },
    });

    // Act
    renderApp(`/cognito/user-pools/${TEST_POOL_ID}/applications/app-clients/${TEST_CLIENT_ID}`);

    // Assert
    expect(await screen.findByRole('button', { name: 'Show client secret' })).toBeVisible();
    expect(consoleError.mock.calls.map(([message]) => String(message))).toEqual([]);
  });
});
