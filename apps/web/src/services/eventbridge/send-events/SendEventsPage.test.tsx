import { fireEvent, screen, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createEventBusSummary, EVENTBRIDGE_API_PATH } from '../eventbridge-test-data';
import type { PutEventsResult } from '../eventbridge-types';

const SEND_PATH = '/eventbridge/event-buses/send-events';
const EVENTS_API_PATH = `${EVENTBRIDGE_API_PATH}/events`;

const eventBuses = [createEventBusSummary(), createEventBusSummary({ name: 'orders-bus' })];

function mockSendApi(result: PutEventsResult) {
  return mockApi({
    [`${EVENTBRIDGE_API_PATH}/buses`]: { body: { eventBuses } },
    [`POST ${EVENTS_API_PATH}`]: { body: result },
  });
}

async function fillEntry(
  user: UserEvent,
  entryNumber: number,
  values: { source: string; detailType: string },
): Promise<void> {
  await user.type(
    screen.getByRole('textbox', { name: `Event source ${entryNumber}` }),
    values.source,
  );
  await user.type(
    screen.getByRole('textbox', { name: `Detail type ${entryNumber}` }),
    values.detailType,
  );
}

function getResultsTable(): HTMLElement {
  return screen.getByRole('table', { name: 'Results' });
}

describe('SendEventsPage', () => {
  it('should send every entry in one request and list the event IDs', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockSendApi({
      failedEntryCount: 0,
      entries: [
        { eventId: 'event-1', errorCode: null, errorMessage: null },
        { eventId: 'event-2', errorCode: null, errorMessage: null },
      ],
    });
    renderApp(`${SEND_PATH}?bus=orders-bus`);
    await screen.findByRole('textbox', { name: 'Event source 1' });
    await fillEntry(user, 1, { source: 'my.application', detailType: 'OrderCreated' });
    await user.click(screen.getByRole('button', { name: 'Add event entry' }));
    await fillEntry(user, 2, { source: 'my.billing', detailType: 'InvoicePaid' });
    fireEvent.change(screen.getByLabelText('Event detail 2'), {
      target: { value: '{"invoiceId":7}' },
    });

    // Act
    await user.click(screen.getByRole('button', { name: 'Send' }));

    // Assert
    expect(await screen.findByText('2 events sent.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', EVENTS_API_PATH)).toEqual([
      {
        entries: [
          {
            eventBusName: 'orders-bus',
            source: 'my.application',
            detailType: 'OrderCreated',
            detail: '{}',
          },
          {
            eventBusName: 'orders-bus',
            source: 'my.billing',
            detailType: 'InvoicePaid',
            detail: '{"invoiceId":7}',
          },
        ],
      },
    ]);
    const results = within(getResultsTable());
    expect(results.getByText('event-1')).toBeInTheDocument();
    expect(results.getByText('event-2')).toBeInTheDocument();
    expect(results.getAllByText('Sent')).toHaveLength(2);
  });

  it('should show the failed entries in the results with a red flash', async () => {
    // Arrange
    const user = userEvent.setup();
    mockSendApi({
      failedEntryCount: 1,
      entries: [
        { eventId: 'event-1', errorCode: null, errorMessage: null },
        { eventId: null, errorCode: 'MalformedDetail', errorMessage: 'Detail is malformed.' },
      ],
    });
    renderApp(SEND_PATH);
    await screen.findByRole('textbox', { name: 'Event source 1' });
    await fillEntry(user, 1, { source: 'my.application', detailType: 'OrderCreated' });
    await user.click(screen.getByRole('button', { name: 'Add event entry' }));
    await fillEntry(user, 2, { source: 'my.application', detailType: 'OrderCreated' });

    // Act
    await user.click(screen.getByRole('button', { name: 'Send' }));

    // Assert
    expect(await screen.findByText('1 of 2 events failed.')).toBeInTheDocument();
    const results = within(getResultsTable());
    expect(results.getByText('Failed')).toBeInTheDocument();
    expect(results.getByText('MalformedDetail: Detail is malformed.')).toBeInTheDocument();
  });

  it('should send to the default bus when the page is opened without one', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockSendApi({
      failedEntryCount: 0,
      entries: [{ eventId: 'event-1', errorCode: null, errorMessage: null }],
    });
    renderApp(SEND_PATH);
    await screen.findByRole('textbox', { name: 'Event source 1' });
    await fillEntry(user, 1, { source: 'my.application', detailType: 'OrderCreated' });

    // Act
    await user.click(screen.getByRole('button', { name: 'Send' }));

    // Assert
    expect(await screen.findByText('1 event sent.')).toBeInTheDocument();
    const [body] = getRequestBodies(fetchMock, 'POST', EVENTS_API_PATH) as [
      { entries: Array<{ eventBusName: string }> },
    ];
    expect(body.entries[0]?.eventBusName).toBe('default');
  });

  it('should show validation messages instead of sending an incomplete entry', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockSendApi({ failedEntryCount: 0, entries: [] });
    renderApp(SEND_PATH);
    await screen.findByRole('textbox', { name: 'Event source 1' });

    // Act
    await user.click(screen.getByRole('button', { name: 'Send' }));

    // Assert
    expect(await screen.findByText('Enter an event source.')).toBeInTheDocument();
    expect(screen.getByText('Enter a detail type.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', EVENTS_API_PATH)).toHaveLength(0);
  });

  it('should only offer Remove while there is more than one entry', async () => {
    // Arrange
    const user = userEvent.setup();
    mockSendApi({ failedEntryCount: 0, entries: [] });
    renderApp(SEND_PATH);
    await screen.findByRole('textbox', { name: 'Event source 1' });
    expect(screen.queryByRole('button', { name: /Remove event entry/ })).not.toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', { name: 'Add event entry' }));
    await user.click(screen.getByRole('button', { name: 'Remove event entry 1' }));

    // Assert
    expect(screen.getByRole('heading', { name: 'Event entry 1' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Event entry 2' })).not.toBeInTheDocument();
  });
});
