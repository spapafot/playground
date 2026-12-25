import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { applicationsApiUrls, createAppClientDetail } from '../applications/applications-test-data';
import { cognitoApiUrls, createUserPoolDetail, TEST_POOL_ID } from '../cognito-test-data';
import { poolsApiUrls } from './pools-test-data';

const SETUP_PATH = '/cognito/set-up-your-application';
const POOL_NAME = 'User pool - abc123';
const SETUP_RESULT = {
  userPool: { id: TEST_POOL_ID, name: POOL_NAME },
  appClient: { clientId: 'client-1', clientName: 'My web app - x' },
};

function getNameInput(): HTMLInputElement {
  return screen.getByRole('textbox', { name: 'Name your application' });
}

describe('SetUpApplicationPage', () => {
  it('should start with a web app, a default name and the https scheme as return URL', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({});
    renderApp(SETUP_PATH);

    // Act
    await screen.findByRole('heading', { name: 'Set up resources for your application' });
    const webName = getNameInput().value;
    await user.click(screen.getByRole('radio', { name: /Single-page application \(SPA\)/ }));

    // Assert
    expect(webName).toMatch(/^My web app - [a-z0-9]{6}$/);
    expect(getNameInput().value).toBe(webName.replace('My web app', 'My SPA app'));
    expect(screen.getByRole('textbox', { name: 'Return URL' })).toHaveValue('https://');
    expect(screen.getByRole('checkbox', { name: /Enable self-registration/ })).toBeChecked();
    expect(screen.getByText('How it works')).toBeInTheDocument();
    expect(document.title).toBe('Set up resources for your application | Cognito | us-east-1');
  });

  it('should ask for a sign-in identifier before creating anything', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({});
    renderApp(SETUP_PATH);
    await screen.findByRole('heading', { name: 'Set up resources for your application' });

    // Act
    await user.click(screen.getByRole('button', { name: 'Create user directory' }));

    // Assert
    expect(await screen.findByText('Choose at least one sign-in identifier.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', poolsApiUrls.setup)).toHaveLength(0);
  });

  it('should require email or phone number when username is the only identifier', async () => {
    const user = userEvent.setup();
    mockApi({});
    renderApp(SETUP_PATH);
    await user.click(await screen.findByRole('checkbox', { name: /Username/ }));

    await user.click(screen.getByRole('button', { name: 'Create user directory' }));

    expect(
      await screen.findByText(
        'With username alone, you must set email address or phone number as a required attribute.',
      ),
    ).toBeInTheDocument();
  });

  it('should refuse a plain http return URL on another host', async () => {
    const user = userEvent.setup();
    mockApi({});
    renderApp(SETUP_PATH);
    await user.click(await screen.findByRole('checkbox', { name: /Email/ }));
    const returnUrl = screen.getByRole('textbox', { name: 'Return URL' });
    await user.clear(returnUrl);
    await user.type(returnUrl, 'http://example.com/callback');

    await user.click(screen.getByRole('button', { name: 'Create user directory' }));

    expect(
      await screen.findByText(
        'Amazon Cognito requires HTTPS over HTTP except for http://localhost, http://127.0.0.1, or http://[::1] for testing purposes only.',
      ),
    ).toBeInTheDocument();
  });

  it('should create the user directory and open the quick setup guide', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`POST ${poolsApiUrls.setup}`]: { status: 201, body: SETUP_RESULT },
      [cognitoApiUrls.userPool()]: {
        body: { userPool: createUserPoolDetail({ name: POOL_NAME }) },
      },
      [applicationsApiUrls.appClient('client-1')]: {
        body: { appClient: createAppClientDetail({ clientName: 'orders web' }) },
      },
    });
    renderApp(SETUP_PATH);
    const nameInput = await screen.findByRole('textbox', { name: 'Name your application' });
    await user.clear(nameInput);
    await user.type(nameInput, 'orders web');
    await user.click(screen.getByRole('checkbox', { name: /Email/ }));
    await user.click(screen.getByRole('checkbox', { name: /Enable self-registration/ }));
    await user.click(screen.getByRole('button', { name: /Select attributes/ }));
    await user.click(await screen.findByRole('option', { name: /^name/ }));
    const returnUrl = screen.getByRole('textbox', { name: 'Return URL' });
    await user.clear(returnUrl);
    await user.type(returnUrl, 'https://localhost:3000/callback');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create user directory' }));

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: /Set up your application: orders web/ }),
    ).toBeInTheDocument();
    expect(screen.getByText(`User pool ${POOL_NAME} created.`)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', poolsApiUrls.setup)).toEqual([
      {
        applicationType: 'traditional-web',
        applicationName: 'orders web',
        signInIdentifiers: ['email'],
        selfRegistration: false,
        requiredAttributes: ['name'],
        returnUrl: 'https://localhost:3000/callback',
      },
    ]);
  });

  it('should hide the user options of a machine-to-machine app and send none', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`POST ${poolsApiUrls.setup}`]: { status: 201, body: SETUP_RESULT },
      [cognitoApiUrls.userPool()]: { body: { userPool: createUserPoolDetail() } },
      [applicationsApiUrls.appClient('client-1')]: {
        body: { appClient: createAppClientDetail() },
      },
    });
    renderApp(SETUP_PATH);
    await user.click(await screen.findByRole('radio', { name: /Machine-to-machine application/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Create user directory' }));

    // Assert
    await screen.findByRole('heading', { level: 1, name: /Set up your application:/ });
    expect(screen.queryByText('Configure options')).not.toBeInTheDocument();
    const [body] = getRequestBodies(fetchMock, 'POST', poolsApiUrls.setup);
    expect(body).toMatchObject({
      applicationType: 'machine-to-machine',
      signInIdentifiers: [],
      requiredAttributes: [],
      selfRegistration: false,
    });
    expect(body).not.toHaveProperty('returnUrl');
  });

  it('should report a refused setup and stay on the form', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [`POST ${poolsApiUrls.setup}`]: {
        status: 400,
        body: errorBody('InvalidParameterException', 'Domain already exists.'),
      },
    });
    renderApp(SETUP_PATH);
    await user.click(await screen.findByRole('checkbox', { name: /Email/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Create user directory' }));

    // Assert
    expect(await screen.findByText('Failed to create user directory')).toBeInTheDocument();
    expect(screen.getByText('Domain already exists.')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Set up resources for your application' }),
    ).toBeInTheDocument();
  });
});
