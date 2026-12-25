import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createEventBusDetail, createRuleSummary, eventBusApiPath } from '../eventbridge-test-data';
import type { EventBusDetail, RuleSummary } from '../eventbridge-types';

const BUS_NAME = 'orders-bus';
const DETAIL_PATH = `/eventbridge/event-buses/${BUS_NAME}`;
const BUS_API_PATH = eventBusApiPath(BUS_NAME);
const RULES_API_PATH = `${BUS_API_PATH}/rules`;

const POLICY = JSON.stringify({
  Version: '2012-10-17',
  Statement: [{ Sid: 'allow-account', Effect: 'Allow', Action: 'events:PutEvents' }],
});

const ordersBus = createEventBusDetail({
  name: BUS_NAME,
  description: 'Order events',
  policy: POLICY,
  tags: { team: 'checkout' },
});

function mockDetailApi(eventBus: EventBusDetail = ordersBus, rules: RuleSummary[] = []) {
  return mockApi({
    [`GET ${BUS_API_PATH}`]: { body: { eventBus } },
    [RULES_API_PATH]: { body: { rules } },
    [`PUT ${BUS_API_PATH}/tags`]: { status: 204 },
    [`DELETE ${BUS_API_PATH}`]: { status: 204 },
    '/api/eventbridge/buses': { body: { eventBuses: [] } },
  });
}

describe('EventBusDetailPage', () => {
  it('should show the bus name, ARN and description', async () => {
    // Arrange
    mockDetailApi();

    // Act
    renderApp(DETAIL_PATH);

    // Assert
    expect(await screen.findByText(ordersBus.arn)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: BUS_NAME })).toBeInTheDocument();
    expect(screen.getByText('Order events')).toBeInTheDocument();
  });

  it('should list the rules of the bus on the Rules tab', async () => {
    // Arrange
    const rule = createRuleSummary({ name: 'order-created', eventBusName: BUS_NAME });
    mockDetailApi(ordersBus, [rule]);

    // Act
    renderApp(DETAIL_PATH);

    // Assert
    expect(await screen.findByRole('link', { name: 'order-created' })).toHaveAttribute(
      'href',
      `/eventbridge/rules/${BUS_NAME}/order-created`,
    );
    expect(screen.getByText('Enabled')).toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: /Event bus/ })).not.toBeInTheDocument();
  });

  it('should show the empty rules state with a Create rule button', async () => {
    // Arrange
    mockDetailApi();

    // Act
    renderApp(DETAIL_PATH);

    // Assert
    expect(await screen.findByText('There are no rules on this event bus.')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Create rule' }).length).toBeGreaterThan(0);
  });

  it('should show the pretty-printed policy on the Resource-based policy tab', async () => {
    // Arrange
    const user = userEvent.setup();
    mockDetailApi();
    renderApp(DETAIL_PATH);

    // Act
    await user.click(await screen.findByRole('tab', { name: 'Resource-based policy' }));

    // Assert
    const labelledElements = await screen.findAllByLabelText('Resource-based policy');
    const policyBlock = labelledElements.find((element) => element.tagName === 'PRE');
    expect(policyBlock?.textContent).toBe(JSON.stringify(JSON.parse(POLICY), null, 2));
  });

  it('should say there is no policy when the bus has none', async () => {
    // Arrange
    mockDetailApi(createEventBusDetail({ name: BUS_NAME }));

    // Act
    renderApp(`${DETAIL_PATH}?tab=resource-based-policy`);

    // Assert
    expect(await screen.findByText('No policy to display.')).toBeInTheDocument();
  });

  it('should save the edited tags through Manage tags', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDetailApi();
    renderApp(`${DETAIL_PATH}?tab=tags`);
    await user.click(await screen.findByRole('button', { name: 'Manage tags' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Manage tags' }));

    // Act
    await user.click(dialog.getByRole('button', { name: 'Add new tag' }));
    const keyInputs = dialog.getAllByPlaceholderText('Enter key');
    const valueInputs = dialog.getAllByPlaceholderText('Enter value');
    await user.type(keyInputs[1] as HTMLElement, 'env');
    await user.type(valueInputs[1] as HTMLElement, 'dev');
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText(`Tags for event bus ${BUS_NAME} were saved.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${BUS_API_PATH}/tags`)).toEqual([
      { tags: { team: 'checkout', env: 'dev' }, loaded: { team: 'checkout' } },
    ]);
  });

  it('should show a not-found alert when the bus does not exist', async () => {
    // Arrange
    mockApi({
      [BUS_API_PATH]: {
        status: 404,
        body: errorBody('ResourceNotFoundException', `Event bus ${BUS_NAME} does not exist.`),
      },
      [RULES_API_PATH]: { body: { rules: [] } },
    });

    // Act
    renderApp(DETAIL_PATH);

    // Assert
    expect(await screen.findByText('Event bus not found')).toBeInTheDocument();
    expect(screen.getByText(`Event bus ${BUS_NAME} doesn't exist.`)).toBeInTheDocument();
  });

  it('should keep Delete disabled on the default bus', async () => {
    // Arrange
    mockApi({
      [eventBusApiPath('default')]: { body: { eventBus: createEventBusDetail() } },
      [`${eventBusApiPath('default')}/rules`]: { body: { rules: [] } },
    });

    // Act
    renderApp('/eventbridge/event-buses/default');

    // Assert
    await screen.findByText(createEventBusDetail().arn);
    const deleteButton = screen.getByRole('button', { name: 'Delete' });
    expect(
      deleteButton.hasAttribute('disabled') ||
        deleteButton.getAttribute('aria-disabled') === 'true',
    ).toBe(true);
  });

  it('should delete the bus and return to the list', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDetailApi();
    renderApp(DETAIL_PATH);
    await screen.findByText(ordersBus.arn);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Delete' })).not.toHaveAttribute('aria-disabled'),
    );
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Delete event bus' }));

    // Act
    await user.type(dialog.getByPlaceholderText('delete'), 'delete');
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText(`Event bus ${BUS_NAME} was deleted.`)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', BUS_API_PATH)).toHaveLength(1);
    expect(
      await screen.findByRole('heading', { level: 1, name: /Event buses/ }),
    ).toBeInTheDocument();
  });
});
