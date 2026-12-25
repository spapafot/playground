import { fireEvent, screen } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  createEventBusDetail,
  EVENTBRIDGE_API_PATH,
  eventBusApiPath,
} from '../eventbridge-test-data';
import { eventbridgePaths } from '../eventbridge-paths';
import type { EventBusDetail } from '../eventbridge-types';

const BUS_NAME = 'orders-bus';
const BUS_API_PATH = eventBusApiPath(BUS_NAME);
const BUSES_API_PATH = `${EVENTBRIDGE_API_PATH}/buses`;
const QUEUE_ARN = 'arn:aws:sqs:us-east-1:000000000000:orders-dlq';
const KEY_ARN = 'arn:aws:kms:us-east-1:000000000000:key/11111111-2222-3333-4444-555555555555';

const ordersBus = createEventBusDetail({
  name: BUS_NAME,
  description: 'Order events',
  kmsKeyIdentifier: KEY_ARN,
  deadLetterQueueArn: QUEUE_ARN,
  logging: { level: 'INFO', includesDetail: true, logGroupName: '/aws/vendedlogs/orders' },
});

function mockBusApi(
  eventBus: EventBusDetail = ordersBus,
  extraRoutes: Parameters<typeof mockApi>[0] = {},
) {
  return mockApi({
    [`GET ${BUS_API_PATH}`]: { body: { eventBus } },
    [`PUT ${BUS_API_PATH}`]: { body: { arn: eventBus.arn } },
    [`PUT ${BUS_API_PATH}/policy`]: { status: 204 },
    [`DELETE ${BUS_API_PATH}/policy`]: { status: 204 },
    [`${BUS_API_PATH}/rules`]: { body: { rules: [] } },
    '/api/queues': { body: { queues: [] } },
    '/api/kms/keys': { body: { keys: [] } },
    '/api/kms/aliases': { body: { aliases: [] } },
    ...extraRoutes,
  });
}

async function chooseLogLevel(user: UserEvent, level: string): Promise<void> {
  await user.click(screen.getByRole('button', { name: /Log level/ }));
  await user.click(await screen.findByRole('option', { name: level }));
}

describe('event bus settings', () => {
  it('should show the key, the dead-letter queue and the log group of a bus', async () => {
    mockBusApi();

    renderApp(eventbridgePaths.eventBus(BUS_NAME));

    expect(await screen.findByText(KEY_ARN)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'orders-dlq' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '/aws/vendedlogs/orders' })).toBeInTheDocument();
    expect(screen.getByText('Info')).toBeInTheDocument();
  });

  describe('Create event bus', () => {
    it('should send the dead-letter queue and log to a group named after the bus', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockBusApi(ordersBus, {
        [`POST ${BUSES_API_PATH}`]: { status: 201, body: { arn: ordersBus.arn } },
      });
      renderApp(eventbridgePaths.createEventBus);
      await user.type(await screen.findByPlaceholderText('Enter event bus name'), BUS_NAME);
      await user.click(screen.getByRole('radio', { name: 'Select an Amazon SQS queue as a DLQ' }));
      await user.click(screen.getByRole('combobox', { name: 'Dead-letter queue' }));
      await user.paste(QUEUE_ARN);
      await chooseLogLevel(user, 'Error');

      // Act
      await user.click(screen.getByRole('button', { name: 'Create event bus' }));

      // Assert
      await screen.findByText(`Event bus ${BUS_NAME} was created successfully.`);
      expect(getRequestBodies(fetchMock, 'POST', BUSES_API_PATH)).toEqual([
        {
          name: BUS_NAME,
          deadLetterQueueArn: QUEUE_ARN,
          logging: {
            level: 'ERROR',
            includesDetail: false,
            logGroupName: `/aws/vendedlogs/events/event-bus/${BUS_NAME}`,
          },
        },
      ]);
    });

    it('should report a refused key outside the Name field', async () => {
      // Arrange
      const user = userEvent.setup();
      mockBusApi(ordersBus, {
        [`POST ${BUSES_API_PATH}`]: {
          status: 400,
          body: errorBody('ValidationException', 'The key does not exist.'),
        },
      });
      renderApp(eventbridgePaths.createEventBus);
      await user.type(await screen.findByPlaceholderText('Enter event bus name'), BUS_NAME);

      // Act
      await user.click(screen.getByRole('button', { name: 'Create event bus' }));

      // Assert
      expect(await screen.findByText('Failed to create event bus')).toBeInTheDocument();
      expect(screen.getByRole('textbox', { name: 'Name' })).not.toHaveAttribute('aria-invalid');
    });
  });

  describe('Edit event bus', () => {
    it('should prefill the settings and leave out the ones the user clears', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockBusApi();
      renderApp(eventbridgePaths.editEventBus(BUS_NAME));
      expect(await screen.findByRole('combobox', { name: 'Dead-letter queue' })).toHaveValue(
        QUEUE_ARN,
      );

      // Act
      await user.click(screen.getByRole('radio', { name: 'None' }));
      await chooseLogLevel(user, 'Off');
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(await screen.findByText(`Event bus ${BUS_NAME} was saved.`)).toBeInTheDocument();
      const kept = { description: 'Order events', kmsKeyIdentifier: KEY_ARN };
      expect(getRequestBodies(fetchMock, 'PUT', BUS_API_PATH)).toEqual([
        {
          ...kept,
          loaded: {
            ...kept,
            deadLetterQueueArn: QUEUE_ARN,
            logging: ordersBus.logging,
          },
        },
      ]);
    });

    it('should let the default bus be saved, whose name is reserved', async () => {
      // Arrange
      const user = userEvent.setup();
      const defaultBus = createEventBusDetail();
      const fetchMock = mockApi({
        [`GET ${eventBusApiPath('default')}`]: { body: { eventBus: defaultBus } },
        [`PUT ${eventBusApiPath('default')}`]: { body: { arn: defaultBus.arn } },
        [`${eventBusApiPath('default')}/rules`]: { body: { rules: [] } },
      });
      renderApp(eventbridgePaths.editEventBus('default'));
      await user.type(await screen.findByRole('textbox', { name: /Description/ }), 'Main bus');

      // Act
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      await screen.findByText('Event bus default was saved.');
      expect(getRequestBodies(fetchMock, 'PUT', eventBusApiPath('default'))).toEqual([
        { description: 'Main bus', loaded: {} },
      ]);
    });
  });

  it('should show the choice again when the logs were switched off elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockBusApi(
      ordersBus,
      changedElsewhere({
        read: `GET ${BUS_API_PATH}`,
        save: `PUT ${BUS_API_PATH}`,
        before: { eventBus: ordersBus },
        after: { eventBus: { ...ordersBus, description: 'Elsewhere', logging: null } },
        saved: { status: 200, body: { arn: ordersBus.arn } },
      }),
    );
    renderApp(eventbridgePaths.editEventBus(BUS_NAME));
    await screen.findByRole('combobox', { name: 'Dead-letter queue' });
    await chooseLogLevel(user, 'Error');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await screen.findByText('The event bus changed since you opened this page');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByText(`Event bus ${BUS_NAME} was saved.`);
    const kept = {
      description: 'Elsewhere',
      kmsKeyIdentifier: KEY_ARN,
      deadLetterQueueArn: QUEUE_ARN,
    };
    expect(getRequestBodies(fetchMock, 'PUT', BUS_API_PATH)[1]).toEqual({
      ...kept,
      logging: { ...ordersBus.logging, level: 'ERROR' },
      loaded: kept,
    });
  });

  it('should send nothing for an unchanged bus that logs to another place', async () => {
    // Arrange
    const user = userEvent.setup();
    const logging = { level: 'INFO' as const, includesDetail: false, logGroupName: null };
    const fetchMock = mockBusApi({ ...ordersBus, logging });
    renderApp(eventbridgePaths.editEventBus(BUS_NAME));
    expect(await screen.findByText(/The records go to no log group now/)).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByRole('heading', { name: BUS_NAME })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', BUS_API_PATH)).toEqual([]);
  });

  describe('Manage permissions', () => {
    it('should save the template policy', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockBusApi();
      renderApp(`${eventbridgePaths.eventBus(BUS_NAME, 'resource-based-policy')}`);
      await user.click(await screen.findByRole('button', { name: 'Manage permissions' }));

      // Act
      await user.click(await screen.findByRole('button', { name: 'Load template' }));
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      await screen.findByText(`The policy of ${BUS_NAME} was saved.`);
      const [body] = getRequestBodies(fetchMock, 'PUT', `${BUS_API_PATH}/policy`) as Array<{
        policy: string;
      }>;
      expect(JSON.parse(body?.policy ?? '')).toMatchObject({
        Statement: [{ Action: 'events:PutEvents', Resource: ordersBus.arn }],
      });
    });

    it('should remove the policy when the editor is empty, and refuse broken JSON', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockBusApi(createEventBusDetail({ name: BUS_NAME, policy: '{}' }));
      renderApp(eventbridgePaths.eventBusPolicy(BUS_NAME));
      const editor = await screen.findByRole('textbox', { name: 'Resource-based policy' });

      // Act and assert
      fireEvent.change(editor, { target: { value: '{' } });
      await user.click(screen.getByRole('button', { name: 'Save changes' }));
      expect(await screen.findByText(/^Invalid JSON/)).toBeInTheDocument();

      fireEvent.change(editor, { target: { value: '' } });
      await user.click(screen.getByRole('button', { name: 'Save changes' }));
      await screen.findByText(`The policy of ${BUS_NAME} was saved.`);
      expect(getRequestBodies(fetchMock, 'DELETE', `${BUS_API_PATH}/policy`)).toEqual([
        { loaded: '{}' },
      ]);
    });

    it('should keep the typed policy when another one was stored meanwhile', async () => {
      // Arrange
      const user = userEvent.setup();
      const [before, elsewhere, mine] = ['before', 'elsewhere', 'mine'].map(
        (Sid) => `{"Statement":[{"Sid":"${Sid}"}]}`,
      ) as [string, string, string];
      const eventBus = createEventBusDetail({ name: BUS_NAME, policy: before });
      const fetchMock = mockBusApi(
        eventBus,
        changedElsewhere({
          read: `GET ${BUS_API_PATH}`,
          save: `PUT ${BUS_API_PATH}/policy`,
          before: { eventBus },
          after: { eventBus: { ...eventBus, policy: elsewhere } },
        }),
      );
      renderApp(eventbridgePaths.eventBusPolicy(BUS_NAME));
      const editor = await screen.findByRole('textbox', { name: 'Resource-based policy' });
      fireEvent.change(editor, { target: { value: mine } });

      // Act
      await user.click(screen.getByRole('button', { name: 'Save changes' }));
      expect(await screen.findByText(/changed since you opened/)).toBeInTheDocument();
      expect(editor).toHaveValue(mine);
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      await screen.findByText(`The policy of ${BUS_NAME} was saved.`);
      expect(getRequestBodies(fetchMock, 'PUT', `${BUS_API_PATH}/policy`)).toEqual([
        { policy: mine, loaded: before },
        { policy: mine, loaded: elsewhere },
      ]);
    });
  });
});
