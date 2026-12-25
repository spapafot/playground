import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  expectErrorInDialog,
  getRequestBodies,
  mockApi,
  renderApp,
} from '../../../test/test-utils';
import {
  createFunctionDetail,
  functionApiUrl,
  functionArn,
  functionPageRoutes,
} from '../lambda-test-data';

const FUNCTION_NAME = 'orders-workflow';
const DURABLE = { executionTimeout: 600, retentionPeriodInDays: 7 };
const detail = createFunctionDetail(FUNCTION_NAME, { durable: DURABLE });
const TAB_PATH = `/lambda/functions/${FUNCTION_NAME}?tab=durableExecutions`;
const RUNNING_ARN = `${functionArn(FUNCTION_NAME)}:$LATEST/durable-execution/order-2/b2`;
const DONE_ARN = `${functionArn(FUNCTION_NAME)}:$LATEST/durable-execution/order-1/a1`;
const EXECUTIONS_URL = functionApiUrl(FUNCTION_NAME, '/durable-executions');

const EXECUTIONS = [
  {
    arn: DONE_ARN,
    name: 'order-1',
    status: 'SUCCEEDED',
    version: '$LATEST',
    startedAt: '2026-12-18T09:36:40.169Z',
    endedAt: '2026-12-18T09:36:41.449Z',
  },
  {
    arn: RUNNING_ARN,
    name: 'order-2',
    status: 'RUNNING',
    version: '$LATEST',
    startedAt: '2026-12-18T09:37:00.000Z',
    endedAt: null,
  },
];

function executionUrl(arn: string, suffix = ''): string {
  return `${EXECUTIONS_URL}/${encodeURIComponent(arn)}${suffix}`;
}

describe('Durable executions', () => {
  it('should offer the tab only for durable functions', async () => {
    // Arrange
    mockApi(functionPageRoutes(createFunctionDetail(FUNCTION_NAME)));

    // Act
    renderApp(`/lambda/functions/${FUNCTION_NAME}`);

    // Assert
    expect(await screen.findByRole('tab', { name: 'Versions' })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Durable executions' })).not.toBeInTheDocument();
  });

  it('should list the executions and ask the API for one status', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      ...functionPageRoutes(detail),
      [EXECUTIONS_URL]: { body: { executions: EXECUTIONS } },
      [`${EXECUTIONS_URL}?status=RUNNING`]: { body: { executions: [EXECUTIONS[1]] } },
    });
    renderApp(TAB_PATH);
    const table = await screen.findByRole('table', { name: 'Durable executions' });
    expect(await within(table).findByText('order-1')).toBeInTheDocument();
    expect(within(table).getByText('Succeeded')).toBeInTheDocument();
    expect(within(table).getByText('1.28 sec')).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', { name: /Status/ }));
    await user.click(await screen.findByRole('option', { name: 'Running' }));

    // Assert
    await screen.findByText('(1)');
    expect(within(table).queryByText('order-1')).not.toBeInTheDocument();
    expect(within(table).getByRole('link', { name: 'order-2' })).toHaveAttribute(
      'href',
      `/lambda/functions/${FUNCTION_NAME}/durable-executions/${encodeURIComponent(RUNNING_ARN)}`,
    );
  });

  it('should stop a running execution after confirmation', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...functionPageRoutes(detail),
      [EXECUTIONS_URL]: { body: { executions: EXECUTIONS } },
      [executionUrl(RUNNING_ARN, '/stop')]: { status: 204 },
    });
    renderApp(TAB_PATH);
    await user.click(await screen.findByRole('radio', { name: 'Select order-1' }));
    expect(screen.getByRole('button', { name: 'Stop' })).toBeDisabled();
    await user.click(screen.getByRole('radio', { name: 'Select order-2' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Stop' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Stop' }));

    // Assert
    expect(
      await screen.findByText('The durable execution order-2 was stopped.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', executionUrl(RUNNING_ARN, '/stop'))).toHaveLength(1);
  });

  it('should show why a running execution was not stopped in the dialog', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      ...functionPageRoutes(detail),
      [EXECUTIONS_URL]: { body: { executions: EXECUTIONS } },
      [`POST ${executionUrl(RUNNING_ARN, '/stop')}`]: {
        status: 400,
        body: errorBody('InvalidParameterValueException', 'The execution has ended.'),
      },
    });
    renderApp(TAB_PATH);

    // Act
    await user.click(await screen.findByRole('radio', { name: 'Select order-2' }));
    await user.click(screen.getByRole('button', { name: 'Stop' }));
    const dialog = screen.getByRole('dialog', { name: 'Stop durable execution' });
    await user.click(within(dialog).getByRole('button', { name: 'Stop' }));

    // Assert
    await expectErrorInDialog('Stop durable execution', {
      header: 'Failed to stop the durable execution order-2',
      message: 'The execution has ended.',
    });
  });

  it('should stop offering Stop when the refreshed list says that the execution ended', async () => {
    // Arrange
    const user = userEvent.setup();
    let status = 'RUNNING';
    mockApi({
      ...functionPageRoutes(detail),
      [EXECUTIONS_URL]: () => ({ body: { executions: [{ ...EXECUTIONS[1], status }] } }),
    });
    renderApp(TAB_PATH);
    await user.click(await screen.findByRole('radio', { name: 'Select order-2' }));
    expect(screen.getByRole('button', { name: 'Stop' })).toBeEnabled();

    // Act
    status = 'SUCCEEDED';
    await user.click(screen.getByRole('button', { name: 'Refresh durable executions' }));

    // Assert
    await waitFor(() => expect(screen.getByRole('button', { name: 'Stop' })).toBeDisabled());
  });

  it('should show an execution with its input, output and event history', async () => {
    // Arrange
    mockApi({
      ...functionPageRoutes(detail),
      [executionUrl(DONE_ARN)]: {
        body: {
          execution: {
            ...EXECUTIONS[0],
            functionArn: functionArn(FUNCTION_NAME),
            input: '{"orderId":1}',
            result: '"Hello order-1"',
            error: null,
            executionTimeout: 600,
            retentionPeriodInDays: 7,
          },
        },
      },
      [executionUrl(DONE_ARN, '/history')]: {
        body: {
          events: [
            {
              eventId: 4,
              eventType: 'WaitStarted',
              subType: null,
              operationId: 'wait-1',
              parentId: null,
              name: 'pause',
              timestamp: '2026-12-18T09:36:40.443Z',
              input: null,
              result: null,
              error: null,
              waitSeconds: 1,
              scheduledEndAt: null,
              attempt: null,
            },
          ],
        },
      },
    });

    // Act
    renderApp(
      `/lambda/functions/${FUNCTION_NAME}/durable-executions/${encodeURIComponent(DONE_ARN)}`,
    );

    // Assert
    expect(await screen.findByRole('heading', { name: 'order-1', level: 1 })).toBeInTheDocument();
    expect(screen.getByText('10 mins')).toBeInTheDocument();
    expect(screen.getByText(/"orderId": 1/)).toBeInTheDocument();
    expect(screen.getByText('"Hello order-1"')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Stop' })).toBeDisabled();
    const history = await screen.findByRole('table', { name: 'Event history' });
    expect(await within(history).findByText('Wait started')).toBeInTheDocument();
    expect(within(history).getByText('1 sec')).toBeInTheDocument();
  });
});
