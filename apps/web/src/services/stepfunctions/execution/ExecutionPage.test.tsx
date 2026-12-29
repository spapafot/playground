import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import * as download from '../../../utils/download-text-file';
import { DEFINITION, executionDetail, executionEvents, ROLE_ARN } from '../stepfunctions-test-data';
import type { ExecutionDetail, ExecutionEvent } from '../stepfunctions-types';

const EXECUTION = '/api/stepfunctions/state-machines/orders/executions/order-17';
const PATH = '/stepfunctions/state-machines/orders/executions/order-17';
const CALL = { resourceType: 'sqs', resource: 'sendMessage' };
const PARAMETERS = '{"QueueUrl":"https://localhost:9297/000000000000/orders"}';

const TO_THE_CALL = executionEvents(
  ['ExecutionStarted', { input: '{"order":17}' }],
  ['PassStateEntered', { name: 'Check', input: '{"order":17}' }],
  ['PassStateExited', { name: 'Check', output: '{"order":17,"checked":true}' }],
  ['TaskStateEntered', { name: 'Send', input: '{"order":17,"checked":true}' }],
  ['TaskScheduled', { ...CALL, parameters: PARAMETERS }],
  ['TaskStarted', CALL],
  ['TaskSucceeded', CALL],
  ['TaskStateExited', { name: 'Send', output: '{"sent":true}' }],
  ['ExecutionSucceeded', { output: '{"sent":true}' }],
);
const FAILED_CALL = [
  ...TO_THE_CALL.slice(0, 6),
  ...executionEvents(
    ...Array.from({ length: 6 }, (): [string] => ['']),
    ['TaskFailed', { ...CALL, error: 'Example', cause: 'Asked to fail' }],
    ['ExecutionFailed', { error: 'Example', cause: 'Asked to fail' }],
  ).slice(6),
];

type Routes = Parameters<typeof mockApi>[0];

function mockExecution(
  changes: Partial<ExecutionDetail> = {},
  events: ExecutionEvent[] = TO_THE_CALL,
  routes: Routes = {},
) {
  return mockApi({
    [`GET ${EXECUTION}`]: { body: { execution: executionDetail('orders', 'order-17', changes) } },
    [`GET ${EXECUTION}/state-machine`]: {
      body: { stateMachine: { definition: DEFINITION, roleArn: ROLE_ARN } },
    },
    [`GET ${EXECUTION}/events`]: { body: { events, nextToken: null } },
    ...routes,
  });
}

async function findStepRow(name: string): Promise<HTMLElement> {
  const table = await screen.findByRole('table', { name: 'Table view' });
  return (await within(table).findByText(name)).closest('tr')!;
}

describe('ExecutionPage', () => {
  it('should show the details with the number of transitions', async () => {
    mockExecution();

    renderApp(PATH);

    expect(await screen.findByText('00:00:01.500')).toBeInTheDocument();
    const label = await screen.findByText('State transitions');
    expect(label.closest('dl')).toHaveTextContent(/State transitions.*4/);
  });

  it('should list the states with their status and the queue that a task called', async () => {
    mockExecution();

    renderApp(PATH);

    const row = await findStepRow('Send');
    expect(within(row).getByText('Succeeded')).toBeInTheDocument();
    expect(within(row).getByText('00:00:00.400')).toBeInTheDocument();
    expect(within(row).getByRole('link', { name: 'SQS: orders' })).toHaveAttribute(
      'href',
      '/sqs/queues/orders',
    );
  });

  it('should show the data, the definition and the events of the chosen state', async () => {
    const user = userEvent.setup();
    mockExecution();
    renderApp(PATH);
    expect(await screen.findByText('Choose a step to view its details.')).toBeInTheDocument();

    await user.click(within(await findStepRow('Check')).getByRole('radio'));

    expect(screen.getByLabelText('State output')).toHaveTextContent('"checked": true');
    const steps = screen.getByRole('tablist', { name: 'Step details' });
    await user.click(within(steps).getByRole('tab', { name: 'Definition' }));
    expect(screen.getByLabelText('Step definition')).toHaveTextContent('"Next": "Send"');
    await user.click(within(steps).getByRole('tab', { name: 'Events' }));
    const events = screen.getByRole('table', { name: 'Events of the step' });
    expect(within(events).getByText('PassStateExited')).toBeInTheDocument();
    expect(within(events).queryByText('TaskScheduled')).not.toBeInTheDocument();
  });

  it('should open the details of an event with its parameters as JSON', async () => {
    const user = userEvent.setup();
    mockExecution();
    renderApp(PATH);
    const events = await screen.findByRole('table', { name: 'Events' });

    await user.click(await within(events).findByRole('button', { name: 'Details of event 5' }));

    expect(within(events).getByLabelText('Event 5')).toHaveTextContent(
      '"parameters": { "QueueUrl": "https://localhost:9297/000000000000/orders" }',
    );

    await user.click(within(events).getByRole('button', { name: 'Details of event 5' }));

    expect(within(events).queryByLabelText('Event 5')).not.toBeInTheDocument();
  });

  it('should say at which state an execution failed and lead there', async () => {
    const user = userEvent.setup();
    mockExecution(
      {
        status: 'FAILED',
        error: 'Example',
        cause: 'Asked to fail',
        output: null,
        redriveStatus: 'REDRIVABLE',
        redriveStatusReason: null,
      },
      FAILED_CALL,
    );
    renderApp(PATH);
    expect(await screen.findByText(/in step: Send/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Redrive from failure' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'View step details' }));

    expect(screen.getByRole('heading', { name: 'Send' })).toBeInTheDocument();
    expect(within(await findStepRow('Send')).getByRole('radio')).toBeChecked();
  });

  it('should name no failed state for an execution that was stopped', async () => {
    mockExecution(
      { status: 'ABORTED', error: 'Mine', cause: 'Enough', output: null },
      executionEvents(
        ['ParallelStateEntered', { name: 'Both' }],
        ['ParallelStateStarted'],
        ['TaskStateEntered', { name: 'Charge' }],
        ['TaskScheduled'],
        ['TaskStarted'],
        ['TaskFailed', { error: 'Broken' }],
        ['TaskStateAborted'],
        ['ParallelStateFailed', { error: 'Broken' }],
        ['ParallelStateExited', { name: 'Both' }],
        ['WaitStateEntered', { name: 'Rest' }],
        ['ExecutionAborted', { error: 'Mine' }],
      ),
    );

    renderApp(PATH);

    expect(await screen.findByText('Enough')).toBeInTheDocument();
    expect(within(await findStepRow('Charge')).getByText('Failed')).toBeInTheDocument();
    expect(screen.queryByText(/in step:/)).not.toBeInTheDocument();
  });

  it('should say from how many events the states are read and load the rest', async () => {
    const user = userEvent.setup();
    mockExecution({}, [], {
      [`GET ${EXECUTION}/events`]: {
        body: { events: TO_THE_CALL.slice(0, 3), nextToken: 'page2' },
      },
      [`GET ${EXECUTION}/events?nextToken=page2`]: {
        body: { events: TO_THE_CALL.slice(3), nextToken: null },
      },
    });
    renderApp(PATH);
    expect(await screen.findByText(/from the first 3 events/)).toBeInTheDocument();

    await user.click(screen.getAllByRole('button', { name: 'Load more events' })[0]!);

    expect(await findStepRow('Send')).toBeInTheDocument();
    expect(screen.queryByText(/from the first/)).not.toBeInTheDocument();
  });

  it('should start a new execution with the same input', async () => {
    const user = userEvent.setup();
    mockExecution();
    renderApp(PATH);

    await user.click(await screen.findByRole('button', { name: 'New execution' }));

    const dialog = await screen.findByRole('dialog', { name: 'Start execution' });
    expect(within(dialog).getByRole('textbox', { name: 'Input' })).toHaveValue('{"order":17}');
  });

  it('should stop an execution that runs', async () => {
    const user = userEvent.setup();
    const fetchMock = mockExecution(
      { status: 'RUNNING', stoppedAt: null, output: null },
      TO_THE_CALL.slice(0, 6),
      { [`POST ${EXECUTION}/stop`]: { status: 204 } },
    );
    renderApp(PATH);
    expect(within(await findStepRow('Send')).getByText('In progress')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Stop execution' }));
    const dialog = await screen.findByRole('dialog', { name: 'Stop execution' });
    await user.click(within(dialog).getByRole('button', { name: 'Stop execution' }));

    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', `${EXECUTION}/stop`)).toEqual([{}]),
    );
  });

  it('should export the execution with all its events', async () => {
    const user = userEvent.setup();
    const save = vi.spyOn(download, 'downloadTextFile').mockImplementation(() => undefined);
    mockExecution();
    renderApp(PATH);

    await user.click(await screen.findByRole('button', { name: 'Actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Export' }));

    await waitFor(() => expect(save).toHaveBeenCalledOnce());
    const [fileName, content] = save.mock.calls[0]!;
    expect(fileName).toBe('order-17.json');
    expect(JSON.parse(content as string)).toMatchObject({
      execution: { name: 'order-17' },
      events: TO_THE_CALL,
    });
  });

  it('should say that the execution does not exist', async () => {
    mockExecution({}, [], {
      [`GET ${EXECUTION}`]: {
        status: 404,
        body: errorBody('ExecutionDoesNotExist', 'No such execution'),
      },
    });

    renderApp(PATH);

    expect(await screen.findByText('Execution not found')).toBeInTheDocument();
  });
});
