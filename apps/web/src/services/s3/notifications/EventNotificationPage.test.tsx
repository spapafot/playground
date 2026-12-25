import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { errorBody } from '../../../test/test-utils';
import { createProperties, PROPERTIES_ROUTE } from '../properties/properties-test-data';
import { LocationProbe, renderSettingsRoute } from '../properties/render-settings-route';
import { s3Paths } from '../s3-paths';
import { bucketRoute, mockS3Api, type MockRoute } from '../s3-test-utils';
import type { EventNotification } from '../s3-types';
import { EventNotificationPage } from './EventNotificationPage';

const NOTIFICATIONS_PATH = '/api/s3/buckets/demo/event-notifications';
const QUEUE_ARN = 'arn:aws:sqs:us-east-1:000000000000:orders';
const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;

const UPLOADS: EventNotification = {
  name: 'uploads',
  events: ['s3:ObjectCreated:*', 's3:Replication:*'],
  prefix: 'in/',
  suffix: '',
  destinationType: 'sqs',
  destinationArn: QUEUE_ARN,
};

function mockPage(eventNotifications: EventNotification[], routes: Record<string, MockRoute>) {
  return mockS3Api({
    ...bucketRoute('demo'),
    [PROPERTIES_ROUTE]: {
      body: createProperties({
        notifications: {
          status: 'ok',
          value: { eventBridgeEnabled: false, eventNotifications },
        },
      }),
    },
    'GET /api/lambda/functions': { body: { functions: [] } },
    'GET /api/sqs/queues': {
      body: {
        queues: [
          { name: 'orders', arn: QUEUE_ARN, type: 'Standard' },
          { name: 'orders.fifo', arn: `${QUEUE_ARN}.fifo`, type: 'FIFO' },
        ],
      },
    },
    ...routes,
  });
}

function renderPage(path: string) {
  return renderSettingsRoute(path, [
    {
      path: s3Paths.createConfigurationPattern('notification'),
      element: <EventNotificationPage />,
    },
    { path: s3Paths.editConfigurationPattern('notification'), element: <EventNotificationPage /> },
    { path: s3Paths.bucketPattern, element: <LocationProbe /> },
  ]);
}

describe('EventNotificationPage', () => {
  it('should name what is missing, then create the notification', async () => {
    // Arrange
    const user = userEvent.setup();
    const route = `POST ${NOTIFICATIONS_PATH}`;
    const api = mockPage([], { [route]: { status: HTTP_CREATED, body: { name: 'uploads' } } });
    renderPage(s3Paths.createConfiguration('demo', 'notification'));

    // Act
    await user.click(await screen.findByRole('button', { name: 'Save changes' }));
    const errors = [
      screen.getByText('Enter an event name.'),
      screen.getByText('Choose at least one event type.'),
      screen.getByText('Choose a function, or enter a function name or ARN.'),
    ];
    await user.type(screen.getByLabelText('Event name'), 'uploads');
    await user.click(screen.getByRole('checkbox', { name: 'Put' }));
    await user.click(screen.getByRole('radio', { name: /^SQS queue/ }));
    await user.click(screen.getByRole('combobox', { name: 'SQS queue' }));
    const options = await screen.findAllByRole('option');
    await user.click(options[0] as HTMLElement);
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(errors).toHaveLength(3);
    expect(options).toHaveLength(1);
    expect(
      await screen.findByText('Successfully created event notification "uploads".'),
    ).toBeInTheDocument();
    expect(api.requestsTo(route).map((request) => request.body)).toEqual([
      {
        name: 'uploads',
        events: ['s3:ObjectCreated:Put'],
        prefix: '',
        suffix: '',
        destinationArn: QUEUE_ARN,
      },
    ]);
  });

  it('should send the ARN of a Lambda function entered by its name', async () => {
    // Arrange
    const user = userEvent.setup();
    const route = `POST ${NOTIFICATIONS_PATH}`;
    const api = mockPage([], { [route]: { status: HTTP_CREATED, body: { name: 'thumbs' } } });
    renderPage(s3Paths.createConfiguration('demo', 'notification'));
    await user.type(await screen.findByLabelText('Event name'), 'thumbs');
    await user.click(screen.getByRole('checkbox', { name: 'Put' }));

    // Act
    await user.type(screen.getByRole('combobox', { name: 'Lambda function' }), 'resize');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText('Successfully created event notification "thumbs".'),
    ).toBeInTheDocument();
    expect(api.requestsTo(route)[0]?.body).toMatchObject({
      destinationArn: 'arn:aws:lambda:us-east-1:000000000000:function:resize',
    });
  });

  it('should refuse a Lambda function name that no function can have', async () => {
    // Arrange
    const user = userEvent.setup();
    const route = `POST ${NOTIFICATIONS_PATH}`;
    const api = mockPage([], { [route]: { status: HTTP_CREATED, body: { name: 'thumbs' } } });
    renderPage(s3Paths.createConfiguration('demo', 'notification'));
    await user.type(await screen.findByLabelText('Event name'), 'thumbs');
    await user.click(screen.getByRole('checkbox', { name: 'Put' }));

    // Act
    await user.type(screen.getByRole('combobox', { name: 'Lambda function' }), 'my function');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      screen.getByText('Choose a function, or enter a function name or ARN.'),
    ).toBeInTheDocument();
    expect(api.requestsTo(route)).toHaveLength(0);
  });

  it('should keep events the form does not offer when a notification is edited', async () => {
    // Arrange
    const user = userEvent.setup();
    const route = `PUT ${NOTIFICATIONS_PATH}/uploads`;
    const api = mockPage([UPLOADS], { [route]: { status: HTTP_NO_CONTENT } });
    renderPage(s3Paths.editConfiguration('demo', 'notification', 'uploads'));

    // Act
    const covered = await screen.findByRole('checkbox', { name: 'Copy' });
    const isCovered = covered.hasAttribute('disabled');
    await user.type(screen.getByLabelText('Suffix - optional'), '.txt');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(isCovered).toBe(true);
    expect(await screen.findByTestId('location')).toBeInTheDocument();
    expect(api.requestsTo(route)[0]?.body).toEqual({
      name: 'uploads',
      events: UPLOADS.events,
      prefix: 'in/',
      suffix: '.txt',
      destinationArn: QUEUE_ARN,
      loaded: UPLOADS,
    });
  });

  it('should keep what was entered when the notification was changed elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    const route = `PUT ${NOTIFICATIONS_PATH}/uploads`;
    const changed: EventNotification = { ...UPLOADS, prefix: 'other/' };
    const toProperties = (notification: EventNotification) =>
      createProperties({
        notifications: {
          status: 'ok',
          value: { eventBridgeEnabled: false, eventNotifications: [notification] },
        },
      });
    const api = mockPage(
      [],
      changedElsewhere({
        read: PROPERTIES_ROUTE,
        save: route,
        before: toProperties(UPLOADS),
        after: toProperties(changed),
      }),
    );
    renderPage(s3Paths.editConfiguration('demo', 'notification', 'uploads'));

    // Act
    const suffix = await screen.findByLabelText('Suffix - optional');
    await user.type(suffix, '.txt');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    const alertText = await screen.findByText(
      'The event notification changed since you opened this page',
    );
    const keptValue = (suffix as HTMLInputElement).value;
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(alertText).toBeDefined();
    expect(keptValue).toBe('.txt');
    expect(await screen.findByTestId('location')).toBeInTheDocument();
    expect(api.requestsTo(route).map((request) => request.body)).toMatchObject([
      { suffix: '.txt', prefix: 'in/', loaded: UPLOADS },
      { suffix: '.txt', prefix: 'in/', loaded: changed },
    ]);
  });

  it('should show why S3 refused the destination', async () => {
    // Arrange
    const user = userEvent.setup();
    mockPage([UPLOADS], {
      [`PUT ${NOTIFICATIONS_PATH}/uploads`]: {
        status: 400,
        body: errorBody('InvalidArgument', 'Unable to validate the following destination'),
      },
    });
    renderPage(s3Paths.editConfiguration('demo', 'notification', 'uploads'));

    // Act
    await user.type(await screen.findByLabelText('Suffix - optional'), '.txt');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText('Unable to validate the following destination'),
    ).toBeInTheDocument();
  });
});
