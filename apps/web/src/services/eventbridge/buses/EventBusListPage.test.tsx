import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  createEventBusSummary,
  createRuleSummary,
  EVENTBRIDGE_API_PATH,
  eventBusApiPath,
} from '../eventbridge-test-data';

const LIST_PATH = '/eventbridge/event-buses';
const BUSES_API_PATH = `${EVENTBRIDGE_API_PATH}/buses`;

const defaultBus = createEventBusSummary();
const ordersBus = createEventBusSummary({ name: 'orders-bus', description: 'Order events' });

function getRowOf(eventBusName: string): HTMLElement {
  const row = screen.getByRole('link', { name: eventBusName }).closest('tr');
  if (!row) {
    throw new Error(`No table row for ${eventBusName}`);
  }
  return row;
}

/** Buttons with a disabledReason keep focus for their tooltip, so they use aria-disabled. */
function isButtonDisabled(button: HTMLElement): boolean {
  return button.hasAttribute('disabled') || button.getAttribute('aria-disabled') === 'true';
}

describe('EventBusListPage', () => {
  it('should list every bus with its ARN and description', async () => {
    // Arrange
    mockApi({ [BUSES_API_PATH]: { body: { eventBuses: [defaultBus, ordersBus] } } });

    // Act
    renderApp(LIST_PATH);

    // Assert
    expect(await screen.findByRole('link', { name: 'orders-bus' })).toBeInTheDocument();
    expect(within(getRowOf('orders-bus')).getByText(ordersBus.arn)).toBeInTheDocument();
    expect(within(getRowOf('orders-bus')).getByText('Order events')).toBeInTheDocument();
    expect(within(getRowOf('default')).getByText('-')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: /Event buses/ })).toBeInTheDocument();
  });

  it('should keep Delete disabled when the default bus is selected', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ [BUSES_API_PATH]: { body: { eventBuses: [defaultBus, ordersBus] } } });
    renderApp(LIST_PATH);

    // Act
    await user.click(await screen.findByRole('radio', { name: 'Select default' }));

    // Assert
    expect(isButtonDisabled(screen.getByRole('button', { name: 'Delete' }))).toBe(true);
  });

  it('should keep Delete disabled when the selected bus still has rules', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [BUSES_API_PATH]: { body: { eventBuses: [defaultBus, ordersBus] } },
      [`${eventBusApiPath('orders-bus')}/rules`]: {
        body: { rules: [createRuleSummary({ eventBusName: 'orders-bus' })] },
      },
    });
    renderApp(LIST_PATH);

    // Act
    await user.click(await screen.findByRole('radio', { name: 'Select orders-bus' }));

    // Assert
    const deleteButton = screen.getByRole('button', { name: 'Delete' });
    await waitFor(() => expect(isButtonDisabled(deleteButton)).toBe(true));
  });

  it('should delete a custom bus without rules after the typed confirmation', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [BUSES_API_PATH]: { body: { eventBuses: [defaultBus, ordersBus] } },
      [`${eventBusApiPath('orders-bus')}/rules`]: { body: { rules: [] } },
      [`DELETE ${eventBusApiPath('orders-bus')}`]: { status: 204 },
    });
    renderApp(LIST_PATH);
    await user.click(await screen.findByRole('radio', { name: 'Select orders-bus' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Delete event bus' }));

    // Act
    await user.type(dialog.getByPlaceholderText('delete'), 'delete');
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Event bus orders-bus was deleted.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', eventBusApiPath('orders-bus'))).toHaveLength(1);
  });

  it('should open Send events with the selected bus', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [BUSES_API_PATH]: { body: { eventBuses: [defaultBus, ordersBus] } },
      [`${eventBusApiPath('orders-bus')}/rules`]: { body: { rules: [] } },
    });
    renderApp(LIST_PATH);
    await user.click(await screen.findByRole('radio', { name: 'Select orders-bus' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Send events' }));

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Send events' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /orders-bus/ })).toBeInTheDocument();
  });

  it('should show a retry alert when the buses fail to load', async () => {
    // Arrange
    mockApi({
      [BUSES_API_PATH]: {
        status: 500,
        body: { error: { code: 'InternalError', message: 'Boom' } },
      },
    });

    // Act
    renderApp(LIST_PATH);

    // Assert
    expect(await screen.findByText('Failed to load event buses')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });
});
