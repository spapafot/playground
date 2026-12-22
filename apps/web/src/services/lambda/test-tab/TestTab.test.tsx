import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  createFunctionDetail,
  createInvocationResult,
  functionApiUrl,
  functionPageRoutes,
} from '../lambda-test-data';
import { resetTestEventCache } from '../test-events';

const FUNCTION_NAME = 'orders-api';
const TEST_TAB_PATH = `/lambda/functions/${FUNCTION_NAME}?tab=testing`;
const INVOKE_URL = functionApiUrl(FUNCTION_NAME, '/invoke');
const detail = createFunctionDetail(FUNCTION_NAME);

beforeEach(() => {
  window.localStorage.clear();
  resetTestEventCache();
});

describe('TestTab', () => {
  it('should invoke with the event JSON and show the succeeded alert with its details', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...functionPageRoutes(detail),
      [`POST ${INVOKE_URL}`]: { body: { result: createInvocationResult() } },
    });
    renderApp(TEST_TAB_PATH);
    const editor = await screen.findByLabelText('Event JSON');
    fireEvent.change(editor, { target: { value: '{"order":1}' } });

    // Act
    await user.click(screen.getByRole('button', { name: 'Test' }));

    // Assert
    expect(await screen.findByText(/Executing function: succeeded/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Details' }));
    expect(screen.getByLabelText('Log output')).toHaveTextContent('hello log');
    expect(screen.getByText('Billed duration')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', INVOKE_URL)).toEqual([
      { payload: '{"order":1}', invocationType: 'RequestResponse' },
    ]);
  });

  it('should ask for the tenant of a function with tenant isolation', async () => {
    // Arrange
    const user = userEvent.setup();
    const isolated = createFunctionDetail(FUNCTION_NAME, { tenantIsolationMode: 'PER_TENANT' });
    const fetchMock = mockApi({
      ...functionPageRoutes(isolated),
      [`POST ${INVOKE_URL}`]: { body: { result: createInvocationResult() } },
    });
    renderApp(TEST_TAB_PATH);
    await user.click(await screen.findByRole('button', { name: 'Test' }));
    expect(screen.getByText(/Enter a tenant ID of 1 to 256/)).toBeVisible();

    // Act
    await user.type(screen.getByRole('textbox', { name: 'Tenant ID' }), 'tenant-a');
    await user.click(screen.getByRole('button', { name: 'Test' }));

    // Assert
    expect(await screen.findByText(/Executing function: succeeded/)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', INVOKE_URL)).toEqual([
      expect.objectContaining({ tenantId: 'tenant-a' }),
    ]);
  });

  it('should not test the unpublished version of a function on a capacity provider', async () => {
    // Arrange
    const managed = createFunctionDetail(FUNCTION_NAME, {
      capacityProviderArn: 'arn:aws:lambda:us-east-1:000000000000:capacity-provider:fleet',
    });
    mockApi(functionPageRoutes(managed));

    // Act
    renderApp(TEST_TAB_PATH);

    // Assert
    await screen.findByLabelText('Event JSON');
    expect(screen.getByRole('button', { name: 'Test' })).toHaveAttribute('aria-disabled', 'true');
  });

  it('should show the failed alert when the function throws', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      ...functionPageRoutes(detail),
      [`POST ${INVOKE_URL}`]: {
        body: {
          result: createInvocationResult({
            functionError: 'Unhandled',
            payload: '{"errorMessage":"boom","errorType":"Error"}',
          }),
        },
      },
    });
    renderApp(TEST_TAB_PATH);
    await screen.findByLabelText('Event JSON');

    // Act
    await user.click(screen.getByRole('button', { name: 'Test' }));

    // Assert
    expect(await screen.findByText(/Executing function: failed/)).toBeVisible();
  });

  it('should save a named event and offer it as a saved event', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(functionPageRoutes(detail));
    renderApp(TEST_TAB_PATH);
    await screen.findByLabelText('Event JSON');

    // Act
    await user.type(screen.getByPlaceholderText('MyEventName'), 'order-created');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText('The test event "order-created" was successfully saved.'),
    ).toBeVisible();
    expect(screen.getByRole('radio', { name: 'Edit saved event' })).toBeChecked();
    expect(screen.getByRole('button', { name: 'Delete' })).toBeEnabled();
    expect(window.localStorage.getItem(`playground.lambda.test-events.${FUNCTION_NAME}`)).toContain(
      'order-created',
    );
  });

  it('should refuse an event name with spaces', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(functionPageRoutes(detail));
    renderApp(TEST_TAB_PATH);
    await screen.findByLabelText('Event JSON');

    // Act
    await user.type(screen.getByPlaceholderText('MyEventName'), 'bad name');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(screen.getByPlaceholderText('MyEventName')).toHaveAttribute('aria-invalid', 'true');
  });

  it('should refuse the name of a saved event instead of overwriting it', async () => {
    // Arrange
    const user = userEvent.setup();
    const eventsUrl = functionApiUrl(FUNCTION_NAME, '/shareable-test-events');
    const fetchMock = mockApi({
      ...functionPageRoutes(detail),
      [eventsUrl]: { body: { events: [{ name: 'team-order', event: '{}' }] } },
    });
    renderApp(TEST_TAB_PATH);
    await screen.findByLabelText('Event JSON');
    await user.type(screen.getByPlaceholderText('MyEventName'), 'order-created');
    fireEvent.change(screen.getByLabelText('Event JSON'), { target: { value: '{"a": 1}' } });
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await user.click(screen.getByRole('radio', { name: 'Create new event' }));

    // Act
    await user.type(screen.getByPlaceholderText('MyEventName'), 'order-created');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await user.clear(screen.getByPlaceholderText('MyEventName'));
    await user.type(screen.getByPlaceholderText('MyEventName'), 'team-order');
    await user.click(screen.getByRole('radio', { name: /^Private/ }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(screen.getByText('An event with this name already exists.')).toBeVisible();
    expect(screen.getByRole('radio', { name: 'Create new event' })).toBeChecked();
    expect(window.localStorage.getItem(`playground.lambda.test-events.${FUNCTION_NAME}`)).toContain(
      '{\\"a\\": 1}',
    );
    expect(
      window.localStorage.getItem(`playground.lambda.test-events.${FUNCTION_NAME}`),
    ).not.toContain('team-order');
    expect(getRequestBodies(fetchMock, 'PUT', `${eventsUrl}/order-created`)).toHaveLength(0);
  });

  it('should go back to a private event after saving a shareable one', async () => {
    // Arrange
    const user = userEvent.setup();
    const eventsUrl = functionApiUrl(FUNCTION_NAME, '/shareable-test-events');
    mockApi({
      ...functionPageRoutes(detail),
      [eventsUrl]: { body: { events: [] } },
      [`PUT ${eventsUrl}/team-order`]: { status: 204 },
    });
    renderApp(TEST_TAB_PATH);
    await screen.findByLabelText('Event JSON');
    await user.click(screen.getByRole('radio', { name: /^Shareable/ }));
    await user.type(screen.getByPlaceholderText('MyEventName'), 'team-order');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText('The test event "team-order" was successfully saved.');
    await user.click(screen.getByRole('radio', { name: 'Create new event' }));

    // Assert
    expect(screen.getByRole('radio', { name: /^Private/ })).toBeChecked();
  });

  it('should delete a saved event after confirming', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(functionPageRoutes(detail));
    renderApp(TEST_TAB_PATH);
    await screen.findByLabelText('Event JSON');
    await user.type(screen.getByPlaceholderText('MyEventName'), 'order-created');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(
      await screen.findByText('The test event "order-created" was successfully deleted.'),
    ).toBeVisible();
    expect(screen.getByRole('radio', { name: 'Edit saved event' })).toBeDisabled();
  });

  it('should save a shareable event in EventBridge Schemas and list it with its group', async () => {
    // Arrange
    const user = userEvent.setup();
    const eventsUrl = functionApiUrl(FUNCTION_NAME, '/shareable-test-events');
    const savedEvents: { name: string; event: string }[] = [];
    const fetchMock = mockApi({
      ...functionPageRoutes(detail),
      [eventsUrl]: () => ({ body: { events: savedEvents } }),
      [`PUT ${eventsUrl}/team-order`]: ({ body }) => {
        savedEvents.push({ name: 'team-order', event: (body as { event: string }).event });
        return { status: 204 };
      },
    });
    renderApp(TEST_TAB_PATH);
    await screen.findByLabelText('Event JSON');

    // Act
    await user.click(screen.getByRole('radio', { name: /^Shareable/ }));
    await user.type(screen.getByPlaceholderText('MyEventName'), 'team-order');
    fireEvent.change(screen.getByLabelText('Event JSON'), { target: { value: '{"id": 7}' } });
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText('The test event "team-order" was successfully saved.'),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', `${eventsUrl}/team-order`)).toEqual([
      { event: '{"id": 7}' },
    ]);
    expect(
      window.localStorage.getItem(`playground.lambda.test-events.${FUNCTION_NAME}`),
    ).not.toContain('"team-order","event"');
    await user.click(await screen.findByRole('button', { name: /^Event name/ }));
    expect(screen.getByRole('group', { name: 'Shareable saved events' })).toBeInTheDocument();
  });

  it('should delete a shareable event through the API', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    const eventsUrl = functionApiUrl(FUNCTION_NAME, '/shareable-test-events');
    const fetchMock = mockApi({
      ...functionPageRoutes(detail),
      [eventsUrl]: () => ({
        body: { events: isDeleted ? [] : [{ name: 'team-order', event: '{}' }] },
      }),
      [`DELETE ${eventsUrl}/team-order`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
    });
    renderApp(TEST_TAB_PATH);
    await screen.findByLabelText('Event JSON');
    await user.click(screen.getByRole('radio', { name: 'Edit saved event' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(
      await screen.findByText('The test event "team-order" was successfully deleted.'),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'DELETE', `${eventsUrl}/team-order`)).toHaveLength(1);
  });

  describe('CloudWatch Logs Live Tail', () => {
    const START_MS = 1_797_000_000_000;
    const eventsUrl = (filterPattern: string) =>
      `${functionApiUrl(FUNCTION_NAME, '/log-events')}?startTime=${START_MS}&filterPattern=${filterPattern}`;
    const logEvent = (eventId: string, message: string) => ({
      eventId,
      timestamp: new Date(START_MS + 1).toISOString(),
      logStreamName: '2026/12/18/[$LATEST]abc',
      message,
    });

    beforeEach(() => {
      vi.spyOn(Date, 'now').mockReturnValue(START_MS);
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('should show the new log events of the function in a split panel', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({
        ...functionPageRoutes(detail),
        [eventsUrl('')]: {
          body: {
            logGroup: '/aws/lambda/orders-api',
            events: [logEvent('1', 'START RequestId: r1')],
          },
        },
        [eventsUrl('ERROR')]: {
          body: { logGroup: '/aws/lambda/orders-api', events: [logEvent('2', 'ERROR boom')] },
        },
      });
      renderApp(TEST_TAB_PATH);
      await screen.findByLabelText('Event JSON');

      // Act
      await user.click(screen.getByRole('button', { name: 'CloudWatch Logs Live Tail' }));

      // Assert
      const table = await screen.findByRole('table', { name: 'Live Tail events' });
      expect(await within(table).findByText('START RequestId: r1')).toBeVisible();
      expect(
        screen.getByText(/Live Tail session started for \/aws\/lambda\/orders-api/),
      ).toBeVisible();
      await user.click(screen.getByRole('button', { name: 'Stop' }));
      expect(screen.getByText('Live Tail session stopped.')).toBeVisible();
      await user.type(screen.getByRole('textbox', { name: 'Filter pattern' }), 'ERROR');
      await user.click(screen.getByRole('button', { name: 'Start' }));
      expect(await within(table).findByText('ERROR boom')).toBeVisible();
    });
  });
});
