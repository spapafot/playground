import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  errorBody,
  expectErrorInDialog,
  getRequestBodies,
  mockApi,
  renderApp,
} from '../../../test/test-utils';
import { cloudformationPaths } from '../cloudformation-paths';
import {
  changeSetApi,
  changeSetDetail,
  changeSetIdOf,
  stackApi,
  stackDetail,
  stackIdOf,
} from '../cloudformation-test-data';
import type { ChangeSetDetail } from '../cloudformation-types';

const POLL_MS = 2100;
const SHOP = stackDetail('shop', { updatedTime: '2026-12-02T09:00:00.000Z' });
const BIGGER = changeSetDetail('shop', 'bigger', {
  description: 'Keep the orders longer',
  capabilities: ['CAPABILITY_IAM'],
  parameters: [{ key: 'ApiKey', value: '****', resolvedValue: null }],
  changes: [
    {
      type: 'Resource',
      resourceChange: {
        action: 'Modify',
        logicalResourceId: 'Orders',
        physicalResourceId: 'orders',
        resourceType: 'AWS::SQS::Queue',
        replacement: 'False',
        scope: ['Properties'],
        details: [
          {
            target: {
              attribute: 'Properties',
              name: 'MessageRetentionPeriod',
              path: '/Properties/MessageRetentionPeriod',
              requiresRecreation: 'Never',
              beforeValue: '3600',
              afterValue: '7200',
              attributeChangeType: 'Modify',
            },
            changeSource: 'DirectModification',
          },
        ],
        beforeContext: '{"Properties":{"MessageRetentionPeriod":"3600"}}',
        afterContext: '{"Properties":{"MessageRetentionPeriod":"7200"}}',
      },
    },
  ],
});

function routesFor(changeSet: ChangeSetDetail, routes: Parameters<typeof mockApi>[0] = {}) {
  return {
    'GET /api/cloudformation/stacks': { body: { stacks: [SHOP] } },
    [`GET ${stackApi('shop')}`]: { body: { stack: SHOP } },
    [`GET ${stackApi('shop', '/events')}`]: { body: { events: [], hasOlderEvents: false } },
    [`GET ${stackApi('shop', '/resources')}`]: { body: { resources: [] } },
    [`GET ${stackApi('shop', '/change-sets')}`]: { body: { changeSets: [changeSet] } },
    [`GET ${changeSetApi('shop', changeSet.name)}`]: { body: { changeSet } },
    ...routes,
  };
}

function open(name = 'bigger'): void {
  renderApp(cloudformationPaths.changeSet(stackIdOf('shop'), changeSetIdOf(name)));
}

afterEach(() => {
  vi.useRealTimers();
});

describe('ChangeSetPage', () => {
  it('should compare a resource before and after the change', async () => {
    const user = userEvent.setup();
    mockApi(routesFor(BIGGER));
    open();
    const changes = within(await screen.findByRole('grid', { name: 'Resource changes' }));
    expect(changes.getByText('Modify')).toBeInTheDocument();

    await user.click(changes.getByRole('radio', { name: 'Select Orders' }));

    expect(await screen.findByText('Logical ID: Orders')).toBeInTheDocument();
    expect(screen.getByText(/"MessageRetentionPeriod": "3600"/)).toBeInTheDocument();
    expect(screen.getByText(/"MessageRetentionPeriod": "7200"/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Table view' }));
    const properties = within(await screen.findByRole('table', { name: 'Property changes' }));
    for (const text of ['/Properties/MessageRetentionPeriod', '3600', '7200', 'Never']) {
      expect(properties.getByText(text)).toBeInTheDocument();
    }
  });

  it('should show the input, the JSON and the validation results', async () => {
    const user = userEvent.setup();
    mockApi(routesFor(BIGGER));
    open();

    await user.click(await screen.findByRole('tab', { name: 'Input' }));
    expect(await screen.findByText('CAPABILITY_IAM')).toBeInTheDocument();
    expect(screen.getByText('****')).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'JSON changes' }));
    expect(await screen.findByText(/"requiresRecreation"/)).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Validation results' }));
    expect(await screen.findByText('All deployment validations have passed.')).toBeInTheDocument();
  });

  it('should explain a change set without changes instead of calling it an error', async () => {
    const user = userEvent.setup();
    mockApi(
      routesFor(
        changeSetDetail('shop', 'nothing', {
          status: 'FAILED',
          statusReason: "The submitted information didn't contain changes.",
          executionStatus: 'UNAVAILABLE',
          isEmpty: true,
        }),
      ),
    );
    open('nothing');

    expect(await screen.findByText('This change set has no changes')).toBeInTheDocument();
    expect(screen.queryByText('The change set was not created')).toBeNull();
    expect(screen.getByRole('button', { name: 'Execute change set' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await user.click(screen.getByRole('tab', { name: 'Validation results' }));
    expect(await screen.findByText('No validation results')).toBeInTheDocument();
  });

  it('should show why a change set failed', async () => {
    const user = userEvent.setup();
    mockApi(
      routesFor(
        changeSetDetail('shop', 'wrong', {
          status: 'FAILED',
          statusReason: 'Validation failed with 1 error(s).',
          executionStatus: 'UNAVAILABLE',
          validationFailures: [
            {
              logicalId: 'Limit',
              resourceType: 'AWS::SSM::Parameter',
              name: 'PROPERTY_VALIDATION',
              path: '/Resources/Limit/Properties',
              reason: 'Type must be one of [String]',
            },
          ],
        }),
      ),
    );
    open('wrong');

    expect(await screen.findByText('The change set was not created')).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Validation results' }));
    expect(await screen.findByText('Type must be one of [String]')).toBeInTheDocument();
  });

  it('should wait for the change set and stop to look once it is created', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let changeSet = changeSetDetail('shop', 'bigger', {
      status: 'CREATE_IN_PROGRESS',
      executionStatus: 'UNAVAILABLE',
    });
    const path = changeSetApi('shop', 'bigger');
    const fetchMock = mockApi(
      routesFor(changeSet, { [`GET ${path}`]: () => ({ body: { changeSet } }) }),
    );
    open();
    expect(await screen.findByText('CREATE_IN_PROGRESS')).toBeInTheDocument();
    expect(screen.getByText('No changes yet')).toBeInTheDocument();

    changeSet = BIGGER;
    await act(() => vi.advanceTimersByTimeAsync(POLL_MS));
    expect(await screen.findByText('Orders')).toBeInTheDocument();
    const reads = getRequestBodies(fetchMock, 'GET', path).length;

    await act(() => vi.advanceTimersByTimeAsync(POLL_MS * 3));
    expect(getRequestBodies(fetchMock, 'GET', path)).toHaveLength(reads);
  });

  it('should say that a change set is gone', async () => {
    mockApi(
      routesFor(BIGGER, {
        [`GET ${changeSetApi('shop', 'bigger')}`]: {
          status: 404,
          body: errorBody('ChangeSetNotFoundException', 'ChangeSet [bigger] does not exist'),
        },
      }),
    );
    open();

    expect(await screen.findByText('Change set not found')).toBeInTheDocument();
  });

  it('should execute it with the state of the stack that the page showed', async () => {
    const user = userEvent.setup();
    const path = changeSetApi('shop', 'bigger', '/execute');
    const fetchMock = mockApi(routesFor(BIGGER, { [`POST ${path}`]: { status: 204 } }));
    open();
    const execute = await screen.findByRole('button', { name: 'Execute change set' });
    await waitFor(() => expect(execute).toBeEnabled());

    await user.click(execute);
    const dialog = within(await screen.findByRole('dialog', { name: 'Execute change set?' }));
    expect(dialog.getByRole('radio', { name: /Roll back all stack resources/ })).toBeDisabled();
    await user.click(dialog.getByRole('radio', { name: /Delete all newly created resources/ }));
    const confirm = dialog.getByRole('button', { name: 'Execute change set' });
    await waitFor(() => expect(confirm).toBeEnabled());
    await user.click(confirm);

    expect(
      await screen.findByText(`${changeSetIdOf('bigger')} has been executed`),
    ).toBeInTheDocument();
    expect(await screen.findByRole('tab', { name: 'Events' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(getRequestBodies(fetchMock, 'POST', path)).toEqual([
      {
        retainExceptOnCreate: true,
        clientRequestToken: expect.stringMatching(/^[0-9a-f-]{36}$/),
        loaded: { status: 'CREATE_COMPLETE', updatedTime: '2026-12-02T09:00:00.000Z' },
      },
    ]);
  });

  it('should ask for the change set again before it can execute', async () => {
    const user = userEvent.setup();
    let answer = Promise.resolve({ body: { changeSet: BIGGER } });
    mockApi(routesFor(BIGGER, { [`GET ${changeSetApi('shop', 'bigger')}`]: () => answer }));
    open();
    const execute = await screen.findByRole('button', { name: 'Execute change set' });
    await waitFor(() => expect(execute).toBeEnabled());
    let release: (value: Awaited<typeof answer>) => void = () => {};
    answer = new Promise((resolve) => {
      release = resolve;
    });

    await user.click(execute);
    const dialog = within(await screen.findByRole('dialog', { name: 'Execute change set?' }));
    const confirm = dialog.getByRole('button', { name: 'Execute change set' });
    expect(confirm).toBeDisabled();
    release({ body: { changeSet: { ...BIGGER, executionStatus: 'OBSOLETE' } } });

    expect(
      await dialog.findByText(/The stack was changed after this change set was created/),
    ).toBeInTheDocument();
    expect(confirm).toBeDisabled();
  });

  it('should keep the dialog open when the stack was changed elsewhere', async () => {
    const user = userEvent.setup();
    const message = 'The stack shop changed since you opened this page. Nothing was saved.';
    mockApi(
      routesFor(BIGGER, {
        [`POST ${changeSetApi('shop', 'bigger', '/execute')}`]: {
          status: 409,
          body: errorBody('ChangedSinceOpened', message),
        },
      }),
    );
    open();
    const execute = await screen.findByRole('button', { name: 'Execute change set' });
    await waitFor(() => expect(execute).toBeEnabled());
    await user.click(execute);
    const dialog = within(await screen.findByRole('dialog', { name: 'Execute change set?' }));
    const confirm = dialog.getByRole('button', { name: 'Execute change set' });
    await waitFor(() => expect(confirm).toBeEnabled());

    await user.click(confirm);

    await expectErrorInDialog('Execute change set?', {
      header: 'Failed to execute bigger',
      message,
    });
  });

  it('should delete it after its name is typed and go back to the list', async () => {
    const user = userEvent.setup();
    const path = changeSetApi('shop', 'bigger');
    const fetchMock = mockApi(routesFor(BIGGER, { [`DELETE ${path}`]: { status: 204 } }));
    open();
    await user.click(await screen.findByRole('button', { name: 'Delete change set' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Delete bigger?' }));
    expect(dialog.getByRole('button', { name: 'Delete' })).toBeDisabled();

    await user.type(dialog.getByRole('textbox'), 'bigger');
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    expect(await screen.findByText('Change set bigger is deleted.')).toBeInTheDocument();
    expect(await screen.findByRole('tab', { name: 'Change sets' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(getRequestBodies(fetchMock, 'DELETE', path)).toHaveLength(1);
  });
});
