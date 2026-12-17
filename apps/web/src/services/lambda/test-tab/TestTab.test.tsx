import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';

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
});
