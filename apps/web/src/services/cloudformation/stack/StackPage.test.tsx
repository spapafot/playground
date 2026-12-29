import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  changeSetDetail,
  changeSetIdOf,
  stackApi,
  stackDetail,
  stackEvent,
  stackIdOf,
  stackSummary,
} from '../cloudformation-test-data';
import { cloudformationPaths, type StackTabId } from '../cloudformation-paths';
import type { StackDetail } from '../cloudformation-types';

const QUEUE_URL = 'https://127.0.0.1:9297/000000000000/orders';
const POLL_MS = 2100;
const SHOP = stackDetail('shop', {
  description: 'Orders of the shop',
  tags: { team: 'web' },
  parameters: [
    { key: 'Stage', value: 'dev', resolvedValue: null },
    { key: 'ApiKey', value: '****', resolvedValue: null },
  ],
  outputs: [
    { key: 'QueueUrl', value: QUEUE_URL, description: 'The queue', exportName: 'shop/queue' },
  ],
  latestOperations: [{ id: 'operation-1', type: 'CREATE_STACK' }],
});

/** The answers for an open stack. A route of `parts` replaces the one of its part. */
function routesOf(stack: StackDetail, parts: Parameters<typeof mockApi>[0] = {}) {
  return {
    'GET /api/cloudformation/stacks': { body: { stacks: [stack] } },
    [`GET ${stackApi(stack.name)}`]: { body: { stack } },
    [`GET ${stackApi(stack.name, '/events')}`]: { body: { events: [], hasOlderEvents: false } },
    [`GET ${stackApi(stack.name, '/resources')}`]: { body: { resources: [] } },
    ...parts,
  };
}

function open(name: string, tab?: StackTabId): void {
  renderApp(cloudformationPaths.stack(stackIdOf(name), tab));
}

async function table(name: string) {
  // The events are in groups, which makes their table a tree
  return within(await screen.findByRole(name === 'Events' ? 'treegrid' : 'grid', { name }));
}

afterEach(() => {
  vi.useRealTimers();
});

describe('StackPage', () => {
  it('should show the details of the stack beside the list', async () => {
    mockApi(routesOf(SHOP));
    open('shop');

    expect(await screen.findByRole('heading', { level: 1, name: 'shop' })).toBeInTheDocument();
    expect(screen.getAllByText('CREATE_COMPLETE').length).toBeGreaterThan(1);
    expect(screen.getByText('Orders of the shop')).toBeInTheDocument();
    expect(screen.getByText('CREATE_STACK')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Open shop' })).toBeChecked();
    expect(document.title).toContain('shop');
  });

  it('should open another stack of the list with the same tab', async () => {
    const user = userEvent.setup();
    const mail = stackDetail('mail');
    mockApi({
      ...routesOf(SHOP),
      ...routesOf(mail),
      'GET /api/cloudformation/stacks': { body: { stacks: [SHOP, mail] } },
    });
    open('shop', 'parameters');
    await screen.findByText('Stage');

    await user.click(screen.getByRole('radio', { name: 'Open mail' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'mail' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Parameters' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  it('should close the list and open it again', async () => {
    const user = userEvent.setup();
    mockApi(routesOf(SHOP));
    open('shop');

    await user.click(await screen.findByRole('button', { name: 'Close the list of stacks' }));
    expect(screen.queryByRole('radio', { name: 'Open shop' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Show stacks' }));

    expect(await screen.findByRole('radio', { name: 'Open shop' })).toBeChecked();
  });

  it('should go on with the ID when the address has the name', async () => {
    const fetchMock = mockApi(
      routesOf(SHOP, { 'GET /api/cloudformation/stacks/shop': { body: { stack: SHOP } } }),
    );
    renderApp('/cloudformation/stacks/shop?tab=outputs');

    expect(await screen.findByText('QueueUrl')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'GET', stackApi('shop'))).not.toHaveLength(0);
  });

  it('should say that a stack is not there', async () => {
    mockApi({
      'GET /api/cloudformation/stacks': { body: { stacks: [] } },
      [`GET ${stackApi('gone')}`]: {
        status: 404,
        body: errorBody('StackNotFound', 'The stack does not exist.'),
      },
    });
    open('gone');

    expect(await screen.findByText('Stack not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View all stacks' })).toHaveAttribute(
      'href',
      '/cloudformation/stacks',
    );
  });

  it('should follow the stack while an operation runs and stop after it', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let stack = stackDetail('shop', { status: 'CREATE_IN_PROGRESS' });
    const fetchMock = mockApi(
      routesOf(stack, {
        'GET /api/cloudformation/stacks': () => ({ body: { stacks: [stack] } }),
        [`GET ${stackApi('shop')}`]: () => ({ body: { stack } }),
      }),
    );
    const reads = () => getRequestBodies(fetchMock, 'GET', stackApi('shop')).length;
    open('shop');
    await waitFor(() => expect(screen.getAllByText('CREATE_IN_PROGRESS')).toHaveLength(2));
    const readsBefore = reads();

    stack = { ...stack, status: 'CREATE_COMPLETE' };
    await act(() => vi.advanceTimersByTimeAsync(POLL_MS));
    await waitFor(() => expect(screen.getAllByText('CREATE_COMPLETE')).toHaveLength(2));
    const readsAtEnd = reads();
    expect(readsAtEnd).toBeGreaterThan(readsBefore);

    await act(() => vi.advanceTimersByTimeAsync(POLL_MS * 3));
    expect(reads()).toBe(readsAtEnd);
  });

  it('should stop to follow a stack that is gone', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let isGone = false;
    const stack = stackDetail('shop', { status: 'DELETE_IN_PROGRESS' });
    const fetchMock = mockApi(
      routesOf(stack, {
        'GET /api/cloudformation/stacks': () => ({ body: { stacks: isGone ? [] : [stack] } }),
        [`GET ${stackApi('shop')}`]: () =>
          isGone
            ? { status: 404, body: errorBody('StackNotFound', 'The stack does not exist.') }
            : { body: { stack } },
      }),
    );
    const reads = () => getRequestBodies(fetchMock, 'GET', stackApi('shop')).length;
    open('shop');
    await screen.findByRole('heading', { level: 1, name: 'shop' });

    isGone = true;
    await act(() => vi.advanceTimersByTimeAsync(POLL_MS));
    expect(await screen.findByText('Stack not found')).toBeInTheDocument();
    const readsAtEnd = reads();

    await act(() => vi.advanceTimersByTimeAsync(POLL_MS * 3));
    expect(reads()).toBe(readsAtEnd);
  });

  it('should tell why a deletion was given up', async () => {
    const statusReason =
      'Delete canceled. Cannot delete export shop/queue as it is in use by mail.';
    mockApi(routesOf({ ...SHOP, statusReason }));
    open('shop', 'outputs');

    const alert = (await screen.findByText('The stack was not deleted')).closest('div');
    expect(alert).toBeInTheDocument();
    expect(screen.getByText(/in use by mail/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View exports' })).toHaveAttribute(
      'href',
      '/cloudformation/exports',
    );
  });
});

describe('the tabs of a stack', () => {
  it('should link the resources that Playground has a page for', async () => {
    mockApi(
      routesOf(SHOP, {
        [`GET ${stackApi('shop', '/resources')}`]: {
          body: {
            resources: [
              {
                logicalId: 'Orders',
                physicalId: QUEUE_URL,
                type: 'AWS::SQS::Queue',
                status: 'CREATE_COMPLETE',
                statusReason: null,
                driftStatus: null,
                updatedTime: null,
              },
              {
                logicalId: 'Handle',
                physicalId: 'handle-1',
                type: 'AWS::CloudFormation::WaitConditionHandle',
                status: 'CREATE_COMPLETE',
                statusReason: null,
                driftStatus: null,
                updatedTime: null,
              },
            ],
          },
        },
      }),
    );
    open('shop', 'resources');

    const resources = await table('Resources');
    expect(await resources.findByRole('link', { name: QUEUE_URL })).toHaveAttribute(
      'href',
      '/sqs/queues/orders',
    );
    expect(resources.getByText('handle-1')).toBeInTheDocument();
    expect(resources.queryByRole('link', { name: 'handle-1' })).toBeNull();
  });

  it('should show outputs with a link to their export', async () => {
    mockApi(routesOf(SHOP));
    open('shop', 'outputs');

    expect((await table('Outputs')).getByRole('link', { name: 'shop/queue' })).toHaveAttribute(
      'href',
      '/cloudformation/exports?export=shop%2Fqueue',
    );
  });

  it('should show the template with its comments and copy it unchanged', async () => {
    const user = userEvent.setup();
    const body = '# The shop\nResources:\n  Orders:\n    Type: AWS::SQS::Queue\n';
    mockApi(
      routesOf(SHOP, {
        [`GET ${stackApi('shop', '/template?stage=Original')}`]: {
          body: { template: { body, stages: ['Original', 'Processed'] } },
        },
        [`GET ${stackApi('shop', '/template?stage=Processed')}`]: {
          body: { template: { body: '{"Resources":{}}', stages: ['Original', 'Processed'] } },
        },
      }),
    );
    open('shop', 'template');

    expect(await screen.findByText('# The shop')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Copy template' }));
    expect(await navigator.clipboard.readText()).toBe(body);

    await user.click(screen.getByRole('checkbox', { name: /View processed template/ }));
    await waitFor(() => expect(screen.queryByText('# The shop')).toBeNull());
  });

  it('should list the change sets with what can be done with the selected one', async () => {
    const user = userEvent.setup();
    const changeSets = [
      changeSetDetail('shop', 'bigger'),
      changeSetDetail('shop', 'nothing', { status: 'FAILED', executionStatus: 'UNAVAILABLE' }),
    ];
    mockApi(
      routesOf(SHOP, { [`GET ${stackApi('shop', '/change-sets')}`]: { body: { changeSets } } }),
    );
    open('shop', 'change-sets');

    const list = await table('Change sets');
    expect(await list.findByRole('link', { name: 'bigger' })).toHaveAttribute(
      'href',
      cloudformationPaths.changeSet(stackIdOf('shop'), changeSetIdOf('bigger')),
    );
    const execute = screen.getByRole('button', { name: 'Execute change set' });
    expect(execute).toBeDisabled();

    await user.click(list.getByRole('radio', { name: 'Select nothing' }));
    expect(execute).toHaveAttribute('aria-disabled', 'true');
    await user.click(list.getByRole('radio', { name: 'Select bigger' }));
    expect(execute).toBeEnabled();
  });
});

describe('the events of a stack', () => {
  const FAILED = stackEvent('Topic', {
    status: 'CREATE_FAILED',
    statusReason: 'The topic name is not valid.',
    timestamp: '2026-12-01T10:00:02.000Z',
    resourceType: 'AWS::SNS::Topic',
  });
  const CANCELLED = stackEvent('Queue', {
    status: 'CREATE_FAILED',
    statusReason: 'Resource creation cancelled',
    timestamp: '2026-12-01T10:00:03.000Z',
  });

  function eventRoutes(events: ReturnType<typeof stackEvent>[], hasOlderEvents = false) {
    return routesOf(
      { ...SHOP, status: 'ROLLBACK_COMPLETE' },
      {
        [`GET ${stackApi('shop', '/events')}`]: { body: { events, hasOlderEvents } },
      },
    );
  }

  it('should mark the failure that caused the others and go to it', async () => {
    const user = userEvent.setup();
    mockApi(eventRoutes([CANCELLED, FAILED]));
    open('shop', 'events');

    const events = await table('Events');
    const pill = await events.findByText('Likely root cause');
    expect(pill.closest('tr')).toHaveTextContent('Topic');
    expect(
      screen.getByRole('button', { name: 'The resource Topic is in a CREATE_FAILED state' }),
    ).toBeInTheDocument();

    await user.type(screen.getByRole('searchbox', { name: 'Search events' }), 'queue');
    expect(events.queryByText('Likely root cause')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'View root cause' }));

    await waitFor(() => expect(document.activeElement).toHaveTextContent('Likely root cause'));
  });

  it('should have no root cause for a stack without failures', async () => {
    mockApi(eventRoutes([stackEvent('Queue')]));
    open('shop', 'events');

    await (await table('Events')).findByText('Queue');
    expect(screen.getByRole('button', { name: 'View root cause' })).toBeDisabled();
    expect(screen.queryByText('Likely root cause')).toBeNull();
  });

  it('should show what the check of the template found', async () => {
    const user = userEvent.setup();
    const stackFailure = stackEvent('shop', {
      status: 'CREATE_FAILED',
      detailedStatus: 'VALIDATION_FAILED',
      resourceType: 'AWS::CloudFormation::Stack',
    });
    const result = stackEvent('Limit', {
      status: null,
      validation: {
        logicalId: 'Limit',
        resourceType: 'AWS::SSM::Parameter',
        name: 'PROPERTY_VALIDATION',
        path: '/Resources/Limit/Properties',
        reason: 'Type must be one of [String]',
      },
    });
    mockApi(eventRoutes([stackFailure, result]));
    open('shop', 'events');

    const events = await table('Events');
    await user.click(await events.findByRole('button', { name: 'VALIDATION_FAILED' }));
    await user.click(await screen.findByRole('link', { name: 'Review the errors' }));

    const dialog = within(await screen.findByRole('dialog', { name: 'Validation results' }));
    expect(dialog.getByText('Type must be one of [String]')).toBeInTheDocument();
    expect(dialog.getByText('/Resources/Limit/Properties')).toBeInTheDocument();
    expect(events.queryByText('Limit')).toBeNull();
  });

  it('should show the results of the operation that the user asks about', async () => {
    const user = userEvent.setup();
    const failedCheck = (operationId: string, reason: string) => [
      stackEvent(`shop-${operationId}`, {
        operationId,
        logicalId: 'shop',
        status: 'UPDATE_FAILED',
        detailedStatus: 'VALIDATION_FAILED',
        resourceType: 'AWS::CloudFormation::Stack',
      }),
      stackEvent(`limit-${operationId}`, {
        operationId,
        logicalId: 'Limit',
        status: null,
        validation: {
          logicalId: 'Limit',
          resourceType: 'AWS::SSM::Parameter',
          name: 'PROPERTY_VALIDATION',
          path: '/Resources/Limit/Properties',
          reason,
        },
      }),
    ];
    mockApi(
      eventRoutes([
        ...failedCheck('second', 'Tier must be one of [Standard]'),
        ...failedCheck('first', 'Type must be one of [String]'),
      ]),
    );
    open('shop', 'events');

    const events = await table('Events');
    const [, olderStatus] = await events.findAllByRole('button', { name: 'VALIDATION_FAILED' });
    if (!olderStatus) throw new Error('There is no older event');
    await user.click(olderStatus);
    await user.click(await screen.findByRole('link', { name: 'Review the errors' }));

    const dialog = within(await screen.findByRole('dialog', { name: 'Validation results' }));
    expect(dialog.getByText('Type must be one of [String]')).toBeInTheDocument();
    expect(dialog.queryByText('Tier must be one of [Standard]')).toBeNull();
  });

  it('should begin with the oldest event of all when they are sorted by it', async () => {
    const user = userEvent.setup();
    const events = Array.from({ length: 60 }, (_event, index) => stackEvent(`Queue${index}`));
    mockApi(eventRoutes(events));
    open('shop', 'events');
    const rows = await table('Events');
    await rows.findByText('Queue0');

    // The second button of the header resizes the column
    const [sortButton] = rows.getAllByRole('button', { name: /^Timestamp/ });
    if (!sortButton) throw new Error('The column cannot be sorted');
    await user.click(sortButton);

    const shown = rows.getAllByText(/^Queue\d+$/).map(({ textContent }) => textContent);
    expect(shown).toHaveLength(50);
    expect(shown[0]).toBe('Queue59');
    await user.click(screen.getByRole('button', { name: 'Show newer events' }));
    expect(rows.getByText('Queue0')).toBeInTheDocument();
  });

  it('should show the first events and more on request', async () => {
    const user = userEvent.setup();
    const events = Array.from({ length: 60 }, (_event, index) => stackEvent(`Queue${index}`));
    mockApi(eventRoutes(events, true));
    open('shop', 'events');

    const rows = await table('Events');
    await rows.findByText('Queue49');
    expect(rows.queryByText('Queue50')).toBeNull();
    expect(screen.getByText('(60+)')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Show older events' }));
    expect(rows.getByText('Queue59')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show older events' })).toBeNull();
  });
});

describe('the list beside a stack', () => {
  it('should not lose the stack when a filter hides it', async () => {
    const user = userEvent.setup();
    mockApi({
      ...routesOf(SHOP),
      'GET /api/cloudformation/stacks': {
        body: { stacks: [SHOP, stackSummary('old', { status: 'DELETE_COMPLETE' })] },
      },
    });
    open('shop');
    await screen.findByRole('radio', { name: 'Open shop' });

    await user.click(screen.getByRole('button', { name: /Filter status/ }));
    await user.click(await screen.findByRole('option', { name: 'Deleted' }));

    expect(await screen.findByRole('radio', { name: 'Open old' })).not.toBeChecked();
    expect(screen.getByRole('heading', { level: 1, name: 'shop' })).toBeInTheDocument();
  });
});
