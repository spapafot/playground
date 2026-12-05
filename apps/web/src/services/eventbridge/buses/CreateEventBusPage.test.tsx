import { screen } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  createEventBusDetail,
  EVENTBRIDGE_API_PATH,
  eventBusApiPath,
} from '../eventbridge-test-data';

const CREATE_PATH = '/eventbridge/event-buses/create';
const BUSES_API_PATH = `${EVENTBRIDGE_API_PATH}/buses`;
const CREATED_ARN = 'arn:aws:events:us-east-1:000000000000:event-bus/orders-bus';

function mockCreateApi(createResponse: { status: number; body: unknown }) {
  return mockApi({
    [`POST ${BUSES_API_PATH}`]: createResponse,
    [eventBusApiPath('orders-bus')]: {
      body: { eventBus: createEventBusDetail({ name: 'orders-bus' }) },
    },
    [`${eventBusApiPath('orders-bus')}/rules`]: { body: { rules: [] } },
  });
}

async function clickCreate(user: UserEvent): Promise<void> {
  await user.click(screen.getByRole('button', { name: 'Create event bus' }));
}

describe('CreateEventBusPage', () => {
  it('should send the name, description and tags and open the new bus', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateApi({ status: 201, body: { arn: CREATED_ARN } });
    renderApp(CREATE_PATH);
    await user.type(await screen.findByPlaceholderText('Enter event bus name'), 'orders-bus');
    await user.type(screen.getByRole('textbox', { name: /Description/ }), 'Order events');
    await user.click(screen.getByRole('button', { name: 'Add new tag' }));
    await user.type(screen.getByPlaceholderText('Enter key'), 'team');
    await user.type(screen.getByPlaceholderText('Enter value'), 'checkout');

    // Act
    await clickCreate(user);

    // Assert
    expect(
      await screen.findByText('Event bus orders-bus was created successfully.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', BUSES_API_PATH)).toEqual([
      { name: 'orders-bus', description: 'Order events', tags: { team: 'checkout' } },
    ]);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'orders-bus' }),
    ).toBeInTheDocument();
  });

  it('should leave out the description and tags when they are empty', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateApi({ status: 201, body: { arn: CREATED_ARN } });
    renderApp(CREATE_PATH);
    await user.type(await screen.findByPlaceholderText('Enter event bus name'), 'orders-bus');

    // Act
    await clickCreate(user);

    // Assert
    await screen.findByText('Event bus orders-bus was created successfully.');
    expect(getRequestBodies(fetchMock, 'POST', BUSES_API_PATH)).toEqual([{ name: 'orders-bus' }]);
  });

  it('should show an existing name error from the API under the Name field', async () => {
    // Arrange
    const user = userEvent.setup();
    mockCreateApi({
      status: 409,
      body: errorBody('ResourceAlreadyExistsException', 'Event bus orders-bus already exists.'),
    });
    renderApp(CREATE_PATH);
    await user.type(await screen.findByPlaceholderText('Enter event bus name'), 'orders-bus');

    // Act
    await clickCreate(user);

    // Assert
    expect(await screen.findByText('Event bus orders-bus already exists.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Create event bus' })).toBeInTheDocument();
  });

  it('should reject the reserved name default without calling the API', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateApi({ status: 201, body: { arn: CREATED_ARN } });
    renderApp(CREATE_PATH);
    await user.type(await screen.findByPlaceholderText('Enter event bus name'), 'default');

    // Act
    await clickCreate(user);

    // Assert
    expect(
      await screen.findByText('The name "default" is reserved for the default event bus.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', BUSES_API_PATH)).toHaveLength(0);
  });

  it('should ask for a name and reject invalid characters', async () => {
    // Arrange
    const user = userEvent.setup();
    mockCreateApi({ status: 201, body: { arn: CREATED_ARN } });
    renderApp(CREATE_PATH);
    await screen.findByPlaceholderText('Enter event bus name');

    // Act
    await clickCreate(user);
    const requiredMessage = await screen.findByText('Enter an event bus name.');
    await user.type(screen.getByPlaceholderText('Enter event bus name'), 'orders bus');

    // Assert
    expect(requiredMessage).not.toBeInTheDocument();
    expect(
      screen.getByText(/^Event bus names can only contain a-z, A-Z, 0-9, periods/),
    ).toBeInTheDocument();
  });

  it('should reject tag keys that start with aws:', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateApi({ status: 201, body: { arn: CREATED_ARN } });
    renderApp(CREATE_PATH);
    await user.type(await screen.findByPlaceholderText('Enter event bus name'), 'orders-bus');
    await user.click(screen.getByRole('button', { name: 'Add new tag' }));
    await user.type(screen.getByPlaceholderText('Enter key'), 'aws:owner');

    // Act
    await clickCreate(user);

    // Assert
    expect(await screen.findByText('Tag keys can\'t start with "aws:".')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', BUSES_API_PATH)).toHaveLength(0);
  });
});
