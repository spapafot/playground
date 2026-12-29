import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  alias,
  executionSummary,
  stateMachineDetail,
  STATES_ARN_PREFIX,
  version,
} from '../stepfunctions-test-data';

const MACHINE = '/api/stepfunctions/state-machines/orders';
const PATH = '/stepfunctions/state-machines/orders';

type Routes = Parameters<typeof mockApi>[0];

function mockMachine(routes: Routes = {}) {
  return mockApi({
    [`GET ${MACHINE}`]: { body: { stateMachine: stateMachineDetail('orders') } },
    [`GET ${MACHINE}/executions`]: {
      body: {
        executions: [
          executionSummary('orders', 'order-17'),
          executionSummary('orders', 'order-18', { status: 'RUNNING', stoppedAt: null }),
          executionSummary('orders', 'order-19', { status: 'FAILED' }),
        ],
        nextToken: null,
      },
    },
    [`GET ${MACHINE}/versions`]: { body: { versions: [version('1'), version('2')] } },
    [`GET ${MACHINE}/aliases`]: { body: { aliases: [alias('live')] } },
    ...routes,
  });
}

describe('StateMachinePage', () => {
  it('should show the details and the executions', async () => {
    mockMachine();

    renderApp(PATH);

    expect(await screen.findByText(`${STATES_ARN_PREFIX}:stateMachine:orders`)).toBeInTheDocument();
    const row = (await screen.findByRole('link', { name: 'order-17' })).closest('tr')!;
    expect(within(row).getByText('Succeeded')).toBeInTheDocument();
    expect(within(row).getByText('00:00:01.500')).toBeInTheDocument();
  });

  it('should ask Step Functions for the executions with the chosen status', async () => {
    const user = userEvent.setup();
    mockMachine({
      [`GET ${MACHINE}/executions?status=FAILED`]: {
        body: {
          executions: [executionSummary('orders', 'order-3', { status: 'FAILED' })],
          nextToken: null,
        },
      },
    });
    renderApp(PATH);
    await screen.findByRole('link', { name: 'order-17' });

    await user.click(screen.getByRole('button', { name: /^Execution status/ }));
    await user.click(await screen.findByRole('option', { name: 'Failed' }));

    expect(await screen.findByRole('link', { name: 'order-3' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'order-17' })).not.toBeInTheDocument();
  });

  it('should load older executions only when the user asks for them', async () => {
    const user = userEvent.setup();
    mockMachine({
      [`GET ${MACHINE}/executions`]: {
        body: { executions: [executionSummary('orders', 'order-17')], nextToken: 'page2' },
      },
      [`GET ${MACHINE}/executions?nextToken=page2`]: {
        body: { executions: [executionSummary('orders', 'order-1')], nextToken: null },
      },
    });
    renderApp(PATH);

    await user.click(await screen.findByRole('button', { name: 'Load older executions' }));

    expect(await screen.findByRole('link', { name: 'order-1' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Load older executions' })).toBeNull();
  });

  it('should stop a running execution with an error and a cause', async () => {
    const user = userEvent.setup();
    const fetchMock = mockMachine({
      [`POST ${MACHINE}/executions/order-18/stop`]: { status: 204 },
    });
    renderApp(PATH);
    await user.click(await screen.findByRole('checkbox', { name: 'Select order-18' }));

    await user.click(screen.getByRole('button', { name: 'Stop execution' }));
    const dialog = await screen.findByRole('dialog', { name: 'Stop execution' });
    await user.type(within(dialog).getByRole('textbox', { name: /^Error/ }), 'Canceled');
    await user.type(within(dialog).getByRole('textbox', { name: /^Cause/ }), 'Wrong order');
    await user.click(within(dialog).getByRole('button', { name: 'Stop execution' }));

    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', `${MACHINE}/executions/order-18/stop`)).toEqual([
        { error: 'Canceled', cause: 'Wrong order' },
      ]),
    );
    expect(await screen.findByText('Stopped execution order-18.')).toBeInTheDocument();
  });

  it('should redrive only executions that did not succeed', async () => {
    const user = userEvent.setup();
    const fetchMock = mockMachine({
      [`POST ${MACHINE}/executions/order-19/redrive`]: { status: 204 },
    });
    renderApp(PATH);
    await user.click(await screen.findByRole('checkbox', { name: 'Select order-17' }));
    expect(screen.getByRole('button', { name: 'Redrive' })).toBeDisabled();
    await user.click(screen.getByRole('checkbox', { name: 'Select order-17' }));
    await user.click(screen.getByRole('checkbox', { name: 'Select order-19' }));

    await user.click(screen.getByRole('button', { name: 'Redrive' }));
    await user.click(await screen.findByRole('button', { name: 'Redrive execution' }));

    await waitFor(() =>
      expect(
        getRequestBodies(fetchMock, 'POST', `${MACHINE}/executions/order-19/redrive`),
      ).toHaveLength(1),
    );
  });

  it('should start an execution with the input and open its page', async () => {
    const user = userEvent.setup();
    const fetchMock = mockMachine({
      [`POST ${MACHINE}/executions`]: {
        status: 201,
        body: { execution: { name: 'order-20', arn: 'arn' } },
      },
    });
    renderApp(PATH);
    await screen.findByRole('link', { name: 'order-17' });
    await user.click(screen.getAllByRole('button', { name: 'Start execution' })[0]!);
    const dialog = await screen.findByRole('dialog', { name: 'Start execution' });
    const name = within(dialog).getByRole('textbox', { name: 'Name' });
    await user.clear(name);
    await user.type(name, 'order-20');
    const input = within(dialog).getByRole('textbox', { name: 'Input' });
    await user.clear(input);
    await user.click(input);
    await user.paste('{"order":20}');

    await user.click(within(dialog).getByRole('button', { name: 'Start execution' }));

    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', `${MACHINE}/executions`)).toEqual([
        { name: 'order-20', input: '{"order":20}' },
      ]),
    );
    // The page of the execution, which this test does not answer for
    expect(await screen.findByText('Execution not found')).toBeInTheDocument();
  });

  it('should show the result of an Express execution in the dialog', async () => {
    const user = userEvent.setup();
    const express = {
      type: 'EXPRESS',
      logging: { level: 'ALL', includesExecutionData: true, logGroupName: '/aws/orders' },
    } as const;
    mockMachine({
      [`GET ${MACHINE}`]: { body: { stateMachine: stateMachineDetail('orders', express) } },
      [`POST ${MACHINE}/sync-executions`]: {
        status: 201,
        body: {
          execution: {
            name: 'quick',
            arn: 'arn',
            status: 'FAILED',
            startedAt: '2026-12-01T09:00:00.250Z',
            stoppedAt: '2026-12-01T09:00:00.350Z',
            input: '{}',
            output: null,
            error: 'Example',
            cause: 'Asked to fail',
            billedDurationMs: 100,
            billedMemoryMb: 64,
          },
        },
      },
    });
    renderApp(PATH);
    await user.click((await screen.findAllByRole('button', { name: 'Start execution' }))[0]!);
    const dialog = await screen.findByRole('dialog', { name: 'Start execution' });

    await user.click(within(dialog).getByRole('button', { name: 'Start execution' }));

    const result = await screen.findByRole('dialog', { name: 'Execution result: orders' });
    expect(within(result).getByText('Asked to fail')).toBeInTheDocument();
    expect(within(result).getByText('00:00:00.100')).toBeInTheDocument();
    expect(within(result).getByRole('link', { name: '/aws/orders' })).toBeInTheDocument();
  });

  it('should publish a version', async () => {
    const user = userEvent.setup();
    const fetchMock = mockMachine({
      [`POST ${MACHINE}/versions`]: {
        status: 201,
        body: { version: { version: '3', arn: 'arn', createdAt: null } },
      },
    });
    renderApp(`${PATH}?tab=versions`);

    await user.click((await screen.findAllByRole('button', { name: 'Publish new version' }))[0]!);
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox'), 'First release');
    await user.click(within(dialog).getByRole('button', { name: 'Publish' }));

    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', `${MACHINE}/versions`)).toEqual([
        { description: 'First release' },
      ]),
    );
  });

  it('should not delete a version that an alias uses', async () => {
    const user = userEvent.setup();
    mockMachine();
    renderApp(`${PATH}?tab=versions`);

    await user.click(await screen.findByRole('radio', { name: 'Select 1' }));
    expect(screen.getByRole('button', { name: /^Delete/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );

    await user.click(screen.getByRole('radio', { name: 'Select 2' }));
    expect(screen.getByRole('button', { name: /^Delete/ })).toBeEnabled();
  });

  it('should save the tags with those that the dialog was opened with', async () => {
    const user = userEvent.setup();
    const fetchMock = mockMachine({
      [`GET ${MACHINE}`]: {
        body: { stateMachine: stateMachineDetail('orders', { tags: { team: 'shop' } }) },
      },
      [`PUT ${MACHINE}/tags`]: { status: 204 },
    });
    renderApp(`${PATH}?tab=tags`);
    await screen.findByText('team');

    await user.click(screen.getByRole('button', { name: 'Manage tags' }));
    const dialog = await screen.findByRole('dialog');
    const value = within(dialog).getByDisplayValue('shop');
    await user.clear(value);
    await user.type(value, 'store');
    await user.click(within(dialog).getByRole('button', { name: /^Save/ }));

    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PUT', `${MACHINE}/tags`)).toEqual([
        { tags: { team: 'store' }, loaded: { team: 'shop' } },
      ]),
    );
  });

  it('should say so when the executions show that the state machine was deleted', async () => {
    const user = userEvent.setup();
    let isDeleted = false;
    const gone = { status: 404, body: errorBody('StateMachineDoesNotExist', 'No such machine') };
    mockMachine({
      [`GET ${MACHINE}`]: () =>
        isDeleted ? gone : { body: { stateMachine: stateMachineDetail('orders') } },
      [`GET ${MACHINE}/executions`]: () =>
        isDeleted
          ? gone
          : { body: { executions: [executionSummary('orders', 'order-17')], nextToken: null } },
    });
    renderApp(PATH);
    await screen.findByRole('link', { name: 'order-17' });
    isDeleted = true;

    await user.click(screen.getByRole('button', { name: 'Refresh executions' }));

    expect(await screen.findByText('State machine not found')).toBeInTheDocument();
  });

  it('should say that the state machine does not exist', async () => {
    mockMachine({
      [`GET ${MACHINE}`]: {
        status: 404,
        body: errorBody('StateMachineDoesNotExist', 'No such state machine'),
      },
    });

    renderApp(PATH);

    expect(await screen.findByText('State machine not found')).toBeInTheDocument();
  });
});
