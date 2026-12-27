import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { eventbridgePaths } from '../eventbridge-paths';
import {
  createEventBusSummary,
  createRuleSummary,
  EVENTBRIDGE_API_PATH,
  eventBusApiPath,
} from '../eventbridge-test-data';
import type { ArchiveDetail, ReplayDetail } from './archive-types';

const ARCHIVES_API_PATH = `${EVENTBRIDGE_API_PATH}/archives`;
const REPLAYS_API_PATH = `${EVENTBRIDGE_API_PATH}/replays`;
const ARN_PREFIX = 'arn:aws:events:us-east-1:000000000000';

function createArchive(changes: Partial<ArchiveDetail> = {}): ArchiveDetail {
  const name = changes.name ?? 'orders-archive';
  return {
    name,
    arn: `${ARN_PREFIX}:archive/${name}`,
    eventBusName: 'orders',
    state: 'ENABLED',
    stateReason: null,
    retentionDays: 7,
    eventCount: 12,
    sizeInBytes: 2048,
    createdAt: '2026-12-17T08:00:00.000Z',
    description: null,
    eventPattern: null,
    kmsKeyIdentifier: null,
    ...changes,
  };
}

function createReplay(changes: Partial<ReplayDetail> = {}): ReplayDetail {
  const name = changes.name ?? 'orders-again';
  return {
    name,
    arn: `${ARN_PREFIX}:replay/${name}`,
    archiveName: 'orders-archive',
    state: 'COMPLETED',
    stateReason: null,
    description: null,
    eventBusName: 'orders',
    ruleArns: [],
    eventsFrom: '2026-12-17T07:00:00.000Z',
    eventsUntil: '2026-12-17T08:00:00.000Z',
    lastReplayedAt: '2026-12-17T07:30:00.000Z',
    startedAt: '2026-12-17T08:05:00.000Z',
    endedAt: '2026-12-17T08:05:06.000Z',
    ...changes,
  };
}

const ordersArchive = createArchive({
  description: 'Order events',
  eventPattern: '{"source":["orders"]}',
});
const archiveRule = createRuleSummary({
  name: 'Events-Archive-orders-archive',
  eventBusName: 'orders',
  managedBy: 'events.amazonaws.com',
});
const orderRule = createRuleSummary({ name: 'order-created', eventBusName: 'orders' });

function mockArchivesApi(extraRoutes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [`GET ${ARCHIVES_API_PATH}`]: { body: { archives: [ordersArchive] } },
    [`POST ${ARCHIVES_API_PATH}`]: { status: 201, body: { arn: ordersArchive.arn } },
    [`GET ${ARCHIVES_API_PATH}/orders-archive`]: { body: { archive: ordersArchive } },
    [`PUT ${ARCHIVES_API_PATH}/orders-archive`]: { body: { arn: ordersArchive.arn } },
    [`DELETE ${ARCHIVES_API_PATH}/orders-archive`]: { status: 204 },
    [`GET ${REPLAYS_API_PATH}`]: {
      body: { replays: [createReplay(), createReplay({ name: 'other', archiveName: 'other' })] },
    },
    [`POST ${REPLAYS_API_PATH}`]: { status: 201, body: { arn: `${ARN_PREFIX}:replay/again` } },
    [`GET ${REPLAYS_API_PATH}/again`]: {
      body: { replay: createReplay({ name: 'again', state: 'RUNNING' }) },
    },
    [`POST ${REPLAYS_API_PATH}/again/cancel`]: { status: 204 },
    [`${EVENTBRIDGE_API_PATH}/buses`]: {
      body: { eventBuses: [createEventBusSummary(), createEventBusSummary({ name: 'orders' })] },
    },
    [`${eventBusApiPath('orders')}/rules`]: { body: { rules: [archiveRule, orderRule] } },
    ...extraRoutes,
  });
}

describe('archives', () => {
  it('should list the archives with their bus, retention and event count', async () => {
    mockArchivesApi();

    renderApp(eventbridgePaths.archives);

    const row = (await screen.findByRole('link', { name: 'orders-archive' })).closest('tr');
    expect(row).not.toBeNull();
    const cells = within(row as HTMLElement);
    expect(cells.getByRole('link', { name: 'orders' })).toBeInTheDocument();
    expect(cells.getByText('7 days')).toBeInTheDocument();
    expect(cells.getByText('12')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Archives' })).toBeInTheDocument();
  });

  it('should list the replays on their own tab', async () => {
    mockArchivesApi();

    renderApp(eventbridgePaths.replays);

    const row = (await screen.findByRole('link', { name: 'orders-again' })).closest('tr');
    expect(within(row as HTMLElement).getByText('Completed')).toBeInTheDocument();
  });

  it('should create an archive of the chosen bus that keeps matching events for some days', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockArchivesApi();
    renderApp(eventbridgePaths.createArchive('orders'));
    await user.type(await screen.findByPlaceholderText('Enter archive name'), 'orders-archive');
    await user.click(screen.getByRole('radio', { name: 'Days' }));
    await user.type(screen.getByRole('spinbutton', { name: 'Retention period in days' }), '7');
    await user.click(screen.getByRole('radio', { name: 'Events that match an event pattern' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Event pattern' }), {
      target: { value: '{"source": ["orders"]}' },
    });

    // Act
    await user.click(screen.getByRole('button', { name: 'Create archive' }));

    // Assert
    await screen.findByText('Archive orders-archive was created successfully.');
    expect(getRequestBodies(fetchMock, 'POST', ARCHIVES_API_PATH)).toEqual([
      {
        name: 'orders-archive',
        eventBusName: 'orders',
        eventPattern: '{"source":["orders"]}',
        retentionDays: 7,
      },
    ]);
  });

  it('should ask for at least one day of retention', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockArchivesApi();
    renderApp(eventbridgePaths.createArchive('orders'));
    await user.type(await screen.findByPlaceholderText('Enter archive name'), 'orders-archive');
    await user.click(screen.getByRole('radio', { name: 'Days' }));
    await user.type(screen.getByRole('spinbutton', { name: 'Retention period in days' }), '0');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create archive' }));

    // Assert
    expect(await screen.findByText('Enter a whole number of days, from 1.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', ARCHIVES_API_PATH)).toEqual([]);
  });

  it('should refuse a description with a line break', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockArchivesApi();
    renderApp(eventbridgePaths.createArchive('orders'));
    await user.type(await screen.findByPlaceholderText('Enter archive name'), 'orders-archive');
    await user.type(
      screen.getByRole('textbox', { name: 'Description - optional' }),
      'first{Enter}second',
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Create archive' }));

    // Assert
    expect(await screen.findByText("The description can't have line breaks.")).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', ARCHIVES_API_PATH)).toEqual([]);
  });

  it('should clear the settings the user turns off when an archive is edited', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockArchivesApi();
    renderApp(eventbridgePaths.editArchive('orders-archive'));
    await user.click(await screen.findByRole('radio', { name: 'Indefinite' }));
    await user.click(screen.getByRole('radio', { name: 'All events' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByText('Archive orders-archive was saved.');
    expect(getRequestBodies(fetchMock, 'PUT', `${ARCHIVES_API_PATH}/orders-archive`)).toEqual([
      {
        description: 'Order events',
        loaded: {
          description: 'Order events',
          eventPattern: '{"source":["orders"]}',
          retentionDays: 7,
        },
      },
    ]);
  });

  it('should keep the typed pattern and take over the rest after a change elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    const path = `${ARCHIVES_API_PATH}/orders-archive`;
    const after = createArchive({ description: 'Elsewhere', retentionDays: 30 });
    const fetchMock = mockArchivesApi(
      changedElsewhere({
        read: `GET ${path}`,
        save: `PUT ${path}`,
        before: { archive: ordersArchive },
        after: { archive: after },
        saved: { status: 200, body: { arn: after.arn } },
      }),
    );
    renderApp(eventbridgePaths.editArchive('orders-archive'));
    fireEvent.change(await screen.findByRole('textbox', { name: 'Event pattern' }), {
      target: { value: '{"source":["mine"]}' },
    });
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await screen.findByText('The archive changed since you opened this page');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByText('Archive orders-archive was saved.');
    const [, second] = getRequestBodies(fetchMock, 'PUT', path);
    expect(second).toEqual({
      description: 'Elsewhere',
      eventPattern: '{"source":["mine"]}',
      retentionDays: 30,
      loaded: { description: 'Elsewhere', retentionDays: 30 },
    });
  });

  it('should save nothing when nothing was changed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockArchivesApi();
    renderApp(eventbridgePaths.editArchive('orders-archive'));

    // Act
    await user.click(await screen.findByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByRole('link', { name: 'orders-again' })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${ARCHIVES_API_PATH}/orders-archive`)).toEqual([]);
  });

  it('should show the pattern and only the replays of the archive on its page', async () => {
    mockArchivesApi();

    renderApp(eventbridgePaths.archive('orders-archive'));

    expect(await screen.findByRole('link', { name: 'orders-again' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'other' })).not.toBeInTheDocument();
    expect(screen.getByText(/"source": \[/)).toBeInTheDocument();
  });

  it('should replay to the chosen rules of the bus, without the rule of the archive', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockArchivesApi();
    renderApp(eventbridgePaths.startReplay('orders-archive'));
    await user.type(await screen.findByPlaceholderText('Enter replay name'), 'again');
    await user.click(screen.getByRole('radio', { name: 'Specify rules' }));
    await user.click(screen.getByRole('button', { name: /Rules that receive the events/ }));
    expect(screen.queryByRole('option', { name: archiveRule.name })).not.toBeInTheDocument();
    await user.click(await screen.findByRole('option', { name: 'order-created' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Start replay' }));

    // Assert
    await screen.findByText('Replay again was started.');
    const [body] = getRequestBodies(fetchMock, 'POST', REPLAYS_API_PATH);
    expect(body).toMatchObject({
      name: 'again',
      archiveName: 'orders-archive',
      ruleArns: [orderRule.arn],
    });
    expect(await screen.findByRole('heading', { level: 1, name: 'again' })).toBeInTheDocument();
  });

  it('should put a taken replay name on the Name field', async () => {
    // Arrange
    const user = userEvent.setup();
    mockArchivesApi({
      [`POST ${REPLAYS_API_PATH}`]: {
        status: 409,
        body: errorBody('ResourceAlreadyExistsException', 'Replay again already exists.'),
      },
    });
    renderApp(eventbridgePaths.startReplay('orders-archive'));
    await user.type(await screen.findByPlaceholderText('Enter replay name'), 'again');

    // Act
    await user.click(screen.getByRole('button', { name: 'Start replay' }));

    // Assert
    await waitFor(() =>
      expect(screen.getByPlaceholderText('Enter replay name')).toHaveAccessibleDescription(
        /Replay again already exists\./,
      ),
    );
  });

  it('should name the rules of a replay and link to them', async () => {
    // Arrange
    const replay = createReplay({ name: 'again', ruleArns: [orderRule.arn] });
    mockArchivesApi({ [`GET ${REPLAYS_API_PATH}/again`]: { body: { replay } } });

    // Act
    renderApp(eventbridgePaths.replay('again'));

    // Assert
    expect(await screen.findByRole('link', { name: 'order-created' })).toHaveAttribute(
      'href',
      eventbridgePaths.rule('orders', 'order-created'),
    );
    expect(screen.queryByText(orderRule.arn)).not.toBeInTheDocument();
  });

  it('should cancel a running replay', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockArchivesApi();
    renderApp(eventbridgePaths.replay('again'));

    // Act
    await user.click(await screen.findByRole('button', { name: 'Cancel' }));

    // Assert
    expect(await screen.findByText('Replay again is being cancelled.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${REPLAYS_API_PATH}/again/cancel`)).toHaveLength(1);
  });

  it('should keep the rule of an archive from being deleted in the rules list', async () => {
    // Arrange
    const user = userEvent.setup();
    mockArchivesApi();
    renderApp(eventbridgePaths.rulesOf('orders'));

    // Act
    await user.click(await screen.findByRole('checkbox', { name: `Select ${archiveRule.name}` }));

    // Assert
    const deleteButton = screen.getByRole('button', { name: 'Delete' });
    expect(
      deleteButton.hasAttribute('disabled') ||
        deleteButton.getAttribute('aria-disabled') === 'true',
    ).toBe(true);
  });
});
