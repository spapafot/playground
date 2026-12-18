import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { snsPaths } from '../sns-paths';
import { topicArnFor } from '../sns-test-data';
import { applicationApiPath, endpointApiPath } from './mobile-push-api';
import type { PlatformApplication, PlatformEndpoint } from './mobile-push-types';

const APPLICATIONS_API_PATH = '/api/sns/platform-applications';
const application: PlatformApplication = {
  arn: 'arn:aws:sns:us-east-1:000000000000:app/GCM/shop',
  name: 'shop',
  platform: 'GCM',
  enabled: true,
  appleTeamId: null,
  appleBundleId: null,
  eventTopics: {
    endpointCreated: topicArnFor('device-events'),
    endpointUpdated: null,
    endpointDeleted: null,
  },
};
const endpoint: PlatformEndpoint = {
  arn: 'arn:aws:sns:us-east-1:000000000000:endpoint/GCM/shop/1a2b',
  id: '1a2b',
  token: 'device-1',
  enabled: true,
  userData: '',
};
const applicationUrl = `/api${applicationApiPath(application.arn)}`;
const endpointUrl = `/api${endpointApiPath(endpoint.arn)}`;

function mockApplication() {
  return mockApi({
    [`GET ${applicationUrl}`]: { body: { platformApplication: application } },
    [`PATCH ${applicationUrl}`]: { status: 204 },
    [`GET ${applicationUrl}/endpoints`]: { body: { endpoints: [endpoint] } },
    [`POST ${applicationUrl}/endpoints`]: { status: 201, body: { arn: endpoint.arn } },
    [`PATCH ${endpointUrl}`]: { status: 204 },
    [`DELETE ${endpointUrl}`]: { status: 204 },
    '/api/sns/topics': { body: { topics: [] } },
  });
}

describe('platform applications', () => {
  it('should list the applications and delete the selected one', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    const fetchMock = mockApi({
      [APPLICATIONS_API_PATH]: () => ({
        body: { platformApplications: isDeleted ? [] : [application] },
      }),
      [`DELETE ${applicationUrl}`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
    });
    renderApp(snsPaths.platformApplications);
    expect(await screen.findByRole('link', { name: 'shop' })).toBeInTheDocument();
    expect(screen.getByText('Firebase Cloud Messaging (FCM)')).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('radio', { name: 'Select shop' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.type(dialog.getByPlaceholderText('delete'), 'delete');
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Platform application shop was deleted.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', applicationUrl)).toHaveLength(1);
  });

  it('should ask for the credentials of the chosen platform and create the application', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`POST ${APPLICATIONS_API_PATH}`]: { status: 201, body: { arn: application.arn } },
      [`GET ${applicationUrl}`]: { body: { platformApplication: application } },
      [`GET ${applicationUrl}/endpoints`]: { body: { endpoints: [] } },
    });
    renderApp(snsPaths.createPlatformApplication);
    await user.type(await screen.findByLabelText('Application name'), 'shop');

    // Act
    await user.click(screen.getByRole('button', { name: /Push notification platform/ }));
    await user.click(await screen.findByRole('option', { name: /Amazon Device Messaging/ }));
    const submit = screen.getByRole('button', { name: 'Create platform application' });
    await user.click(submit);
    expect(await screen.findByText('Client ID is required.')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Client ID'), 'client');
    await user.type(screen.getByLabelText('Client secret'), 'secret');
    await user.click(submit);

    // Assert
    expect(
      await screen.findByText('Platform application shop created successfully.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', APPLICATIONS_API_PATH)).toEqual([
      { name: 'shop', platform: 'ADM', principal: 'client', credential: 'secret' },
    ]);
  });

  it('should say which characters an application name takes', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({});
    renderApp(snsPaths.createPlatformApplication);
    await user.type(await screen.findByLabelText('Application name'), 'bad name!');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create platform application' }));

    // Assert
    expect(
      await screen.findByText(
        'Use only letters, numbers, periods (.), hyphens (-) and underscores (_).',
      ),
    ).toBeInTheDocument();
  });

  it('should send the Apple sandbox as a platform of its own', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`POST ${APPLICATIONS_API_PATH}`]: {
        status: 400,
        body: errorBody('InvalidParameterException', 'Platform credentials are invalid'),
      },
    });
    renderApp(snsPaths.createPlatformApplication);
    await user.type(await screen.findByLabelText('Application name'), 'shop');
    await user.click(screen.getByRole('button', { name: /Push notification platform/ }));
    await user.click(await screen.findByRole('option', { name: /Apple/ }));
    await user.click(screen.getByRole('checkbox', { name: 'Use for development in sandbox' }));
    await user.click(screen.getByRole('radio', { name: 'Certificate' }));
    await user.type(screen.getByRole('textbox', { name: 'Certificate' }), 'cert');
    await user.type(screen.getByRole('textbox', { name: 'Private key' }), 'key');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create platform application' }));

    // Assert
    expect(await screen.findByText('Platform credentials are invalid')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', APPLICATIONS_API_PATH)).toEqual([
      { name: 'shop', platform: 'APNS_SANDBOX', principal: 'cert', credential: 'key' },
    ]);
  });

  it('should create, edit and delete the endpoints of an application', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApplication();
    renderApp(snsPaths.platformApplication(application.arn));
    expect(await screen.findByText('device-1')).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', { name: 'Create application endpoint' }));
    let dialog = within(await screen.findByRole('dialog'));
    await user.type(dialog.getByLabelText('Device token'), 'device-2');
    await user.click(dialog.getByRole('button', { name: 'Create application endpoint' }));
    expect(
      await screen.findByText('Application endpoint created successfully.'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'Select device-1' }));
    const endpoints = within(screen.getByRole('tabpanel', { name: 'Endpoints' }));
    await user.click(endpoints.getByRole('button', { name: 'Edit' }));
    dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('checkbox', { name: 'Enabled' }));
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText('Application endpoint updated successfully.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${applicationUrl}/endpoints`)).toEqual([
      { token: 'device-2', userData: '' },
    ]);
    expect(getRequestBodies(fetchMock, 'PATCH', endpointUrl)).toEqual([
      { token: 'device-1', userData: '', enabled: false },
    ]);
  });

  it('should save the event topics and leave the credentials alone', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApplication();
    renderApp(snsPaths.editPlatformApplication(application.arn));
    const deletedTopic = await screen.findByLabelText('Endpoint deleted');

    // Act
    await user.type(deletedTopic, topicArnFor('removals'));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText('Platform application shop updated successfully.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', applicationUrl)).toEqual([
      {
        eventTopics: { ...application.eventTopics, endpointDeleted: topicArnFor('removals') },
      },
    ]);
  });
});
