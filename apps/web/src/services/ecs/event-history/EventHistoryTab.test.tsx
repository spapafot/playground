import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { clusterApiUrl, clusterDetail } from '../clusters/clusters-test-data';
import { ecsPaths } from '../ecs-paths';
import type { ClusterEvent, EventCaptureRule } from './event-history-queries';

type Routes = Parameters<typeof mockApi>[0];

const CLUSTER = 'dev';
const TAB_PATH = ecsPaths.cluster(CLUSTER, 'event-history');
const CAPTURE_API_PATH = clusterApiUrl(CLUSTER, '/event-capture');
const NOW = new Date('2026-12-20T10:30:00Z');
const THREE_HOURS_MS = 10_800_000;
const WEEK_MS = 604_800_000;
const LOG_GROUP = '/aws/events/ecs/containerinsights/dev/performance';
const EVENTS: ClusterEvent[] = [
  {
    id: 'task',
    time: '2026-12-20T10:00:05Z',
    eventType: 'Task State Change',
    resourceType: 'task',
    resourceName: 'task-1',
    status: 'STOPPED',
    reason: 'Out of memory',
  },
  {
    id: 'service',
    time: '2026-12-20T10:00:00Z',
    eventType: 'Service Action',
    resourceType: 'service',
    resourceName: 'web',
    status: 'SERVICE_STEADY_STATE',
    reason: null,
  },
];

function eventsApiPath(rangeMs: number): string {
  return clusterApiUrl(CLUSTER, `/events?startTime=${NOW.getTime() - rangeMs}`);
}

const OWN_RULE: EventCaptureRule = { name: 'ecs-event-capture-dev', isDeletedWhenOff: true };

function routes(isOn: boolean, extra: Routes = {}, rules = [OWN_RULE]): Routes {
  return {
    [clusterApiUrl(CLUSTER)]: { body: { cluster: clusterDetail(CLUSTER) } },
    [CAPTURE_API_PATH]: {
      body: { eventCapture: { isOn, logGroupName: LOG_GROUP, rules: isOn ? rules : [] } },
    },
    [eventsApiPath(THREE_HOURS_MS)]: { body: { events: EVENTS, isTruncated: false } },
    ...extra,
  };
}

describe('EventHistoryTab', () => {
  // The requests name the start of the time range, which only a fixed clock makes predictable
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: NOW });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('should turn event capture on and then show the events', async () => {
    // Arrange
    const user = userEvent.setup();
    let isOn = false;
    const eventCapture = () => ({
      body: { eventCapture: { isOn, logGroupName: LOG_GROUP, rules: isOn ? [OWN_RULE] : [] } },
    });
    const fetchMock = mockApi(
      routes(false, {
        [CAPTURE_API_PATH]: eventCapture,
        [`PUT ${CAPTURE_API_PATH}`]: () => {
          isOn = true;
          return eventCapture();
        },
      }),
    );
    renderApp(TAB_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Turn on event capture' }));

    // Assert
    expect(await screen.findByText('Event capture was turned on for dev.')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Turn off event capture' })).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', CAPTURE_API_PATH)).toHaveLength(1);
  });

  it('should list the newest event first and link its task and service', async () => {
    // Arrange
    mockApi(routes(true));

    // Act
    renderApp(TAB_PATH);

    // Assert
    expect(await screen.findByRole('link', { name: 'task-1' })).toHaveAttribute(
      'href',
      '/ecs/clusters/dev/tasks/task-1',
    );
    const [, firstRow, secondRow] = screen.getAllByRole('row');
    expect(firstRow).toHaveTextContent('Task state change');
    expect(firstRow).toHaveTextContent('Out of memory');
    expect(secondRow).toHaveTextContent('Service steady state');
    expect(screen.getByRole('link', { name: 'web' })).toHaveAttribute(
      'href',
      '/ecs/clusters/dev/services/web',
    );
  });

  it('should show one event type and another time range', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(
      routes(true, { [eventsApiPath(WEEK_MS)]: { body: { events: EVENTS, isTruncated: true } } }),
    );
    renderApp(TAB_PATH);
    await screen.findByRole('link', { name: 'task-1' });

    // Act
    await user.click(screen.getByRole('button', { name: /^Filter by event type/ }));
    await user.click(await screen.findByRole('option', { name: 'Service action' }));
    await user.click(screen.getByRole('button', { name: '1w' }));

    // Assert
    expect(
      await screen.findByText('Only the newest 2 events of this time range are shown.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'task-1' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'web' })).toBeInTheDocument();
  });

  it('should say that the log group stays before turning event capture off', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(routes(true, { [`DELETE ${CAPTURE_API_PATH}`]: { status: 204 } }));
    renderApp(TAB_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Turn off event capture' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(LOG_GROUP)).toBeInTheDocument();
    expect(dialog).toHaveTextContent('The EventBridge rule ecs-event-capture-dev is deleted.');
    await user.click(within(dialog).getByRole('button', { name: 'Turn off' }));

    // Assert
    expect(await screen.findByText('Event capture was turned off for dev.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', CAPTURE_API_PATH)).toHaveLength(1);
  });

  it('should say that a rule with another use stays without this log group', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(routes(true, {}, [{ name: 'audit-ecs', isDeletedWhenOff: false }]));
    renderApp(TAB_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Turn off event capture' }));

    // Assert
    expect(await screen.findByRole('dialog')).toHaveTextContent(
      'The EventBridge rule audit-ecs stays. Only this log group is removed from its targets.',
    );
  });

  it('should show why event capture could not be turned on', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(
      routes(false, {
        [`PUT ${CAPTURE_API_PATH}`]: {
          status: 400,
          body: errorBody('LimitExceededException', 'Resource limit exceeded.'),
        },
      }),
    );
    renderApp(TAB_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Turn on event capture' }));

    // Assert
    expect(await screen.findByText(/Resource limit exceeded\./)).toBeInTheDocument();
  });
});
