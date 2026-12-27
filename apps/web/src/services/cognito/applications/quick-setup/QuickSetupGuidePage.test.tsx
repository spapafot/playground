import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { mockApi, renderApp } from '../../../../test/test-utils';
import { cognitoApiUrls, createUserPoolDetail, TEST_POOL_ID } from '../../cognito-test-data';
import {
  applicationsApiUrls,
  createAppClientDetail,
  TEST_CLIENT_ID,
} from '../applications-test-data';
import type { AppClientDetail } from '../applications-types';

const CLIENT_PATH = `/cognito/user-pools/${TEST_POOL_ID}/applications/app-clients/${TEST_CLIENT_ID}`;
const GUIDE_PATH = `${CLIENT_PATH}/quick-setup-guide`;

function mockGuide(client: Partial<AppClientDetail>, domain: string | null = 'orders') {
  return mockApi({
    [cognitoApiUrls.userPool()]: { body: { userPool: createUserPoolDetail({ domain }) } },
    [applicationsApiUrls.appClient()]: { body: { appClient: createAppClientDetail(client) } },
  });
}

describe('QuickSetupGuidePage', () => {
  it('should show the sign-in page and the code of the chosen platform', async () => {
    // Arrange
    const user = userEvent.setup();
    mockGuide({ clientName: 'orders web', hasClientSecret: false });
    renderApp(GUIDE_PATH);

    // Act
    expect(
      await screen.findByRole('heading', { level: 1, name: /Set up your application: orders web/ }),
    ).toBeVisible();
    expect(screen.getByRole('radio', { name: /^React/ })).toBeChecked();
    await user.click(screen.getByRole('radio', { name: /^Angular/ }));

    // Assert
    expect(screen.getByLabelText('Add the code to main.ts')).toHaveTextContent(
      'bootstrapApplication',
    );
    expect(screen.getByRole('button', { name: 'Copy Login page URL' })).toBeVisible();
    expect(screen.queryByText('The example code is not complete')).not.toBeInTheDocument();
    expect(document.title).toBe('Quick setup guide | lc-cog-test-pool | Cognito | us-east-1');
  });

  it('should name the certificate file of the emulator that Playground uses', async () => {
    mockGuide({ allowedOAuthFlows: ['client_credentials'] });

    renderApp(GUIDE_PATH);

    const request = await screen.findByLabelText('Request an access token');
    await waitFor(() => {
      expect(request).toHaveTextContent("--cacert 'C:/My Files/emulator/9297/ca.pem'");
    });
  });

  it('should say what the example code needs and where to set it', async () => {
    mockGuide({ callbackUrls: [], allowedOAuthFlows: [] }, null);

    renderApp(GUIDE_PATH);

    expect(await screen.findByText('The example code is not complete')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Create a domain' })).toHaveAttribute(
      'href',
      `/cognito/user-pools/${TEST_POOL_ID}/branding/domain`,
    );
    expect(screen.getByRole('link', { name: 'Edit login pages' })).toHaveAttribute(
      'href',
      `${CLIENT_PATH}/edit/login-pages`,
    );
    expect(screen.queryByText('Check out your sign-in page')).not.toBeInTheDocument();
  });

  it('should open the overview from its last button', async () => {
    const user = userEvent.setup();
    mockGuide({});
    renderApp(GUIDE_PATH);

    await user.click(await screen.findByRole('button', { name: 'Go to overview' }));

    expect(await screen.findByRole('heading', { level: 1, name: /^Overview: / })).toBeVisible();
  });

  it('should say when the app client does not exist', async () => {
    mockApi({
      [cognitoApiUrls.userPool()]: { body: { userPool: createUserPoolDetail() } },
      [applicationsApiUrls.appClient()]: {
        status: 404,
        body: { error: { code: 'ResourceNotFoundException', message: 'No client' } },
      },
    });

    renderApp(GUIDE_PATH);

    expect(await screen.findByText('App client not found')).toBeVisible();
  });
});
