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
import { cloudformationPaths } from '../cloudformation-paths';
import { stackApi, stackDetail, stackIdOf } from '../cloudformation-test-data';
import type { StackDetail, StackResource } from '../cloudformation-types';

type User = ReturnType<typeof userEvent.setup>;

const TOKEN = expect.stringMatching(/^[0-9a-f-]{36}$/);
const STARTED = { status: 204 };

function resource(logicalId: string, status: string, statusReason: string | null = null) {
  return {
    logicalId,
    physicalId: logicalId.toLowerCase(),
    type: 'AWS::S3::Bucket',
    status,
    statusReason,
    driftStatus: null,
    updatedTime: null,
  } satisfies StackResource;
}

function openStack(
  change: Partial<StackDetail>,
  routes: Parameters<typeof mockApi>[0] = {},
  resources: StackResource[] = [],
) {
  const stack = stackDetail('shop', change);
  const fetchMock = mockApi({
    'GET /api/cloudformation/stacks': { body: { stacks: [stack] } },
    [`GET ${stackApi('shop')}`]: { body: { stack } },
    [`GET ${stackApi('shop', '/events')}`]: { body: { events: [], hasOlderEvents: false } },
    [`GET ${stackApi('shop', '/resources')}`]: { body: { resources } },
    ...routes,
  });
  renderApp(cloudformationPaths.stack(stackIdOf('shop')));
  return fetchMock;
}

async function openDelete(user: User): Promise<HTMLElement> {
  await user.click(await screen.findByRole('button', { name: 'Delete stack' }));
  return screen.findByRole('dialog', { name: 'Delete stack?' });
}

async function chooseAction(user: User, name: string): Promise<void> {
  await user.click(await screen.findByRole('button', { name: 'Stack actions' }));
  await user.click(await screen.findByRole('menuitem', { name }));
}

async function confirmName(user: User, dialog: HTMLElement): Promise<HTMLElement> {
  await user.type(within(dialog).getByRole('textbox', { name: /^Type "shop"/ }), 'shop');
  return within(dialog).getByRole('button', { name: 'Delete stack' });
}

describe('DeleteStackModal', () => {
  const DELETE_API = stackApi('shop', '/delete');

  it('should delete after the name is typed and show the events', async () => {
    const user = userEvent.setup();
    const fetchMock = openStack({}, { [`POST ${DELETE_API}`]: STARTED });
    const dialog = await openDelete(user);
    expect(within(dialog).getByRole('button', { name: 'Delete stack' })).toBeDisabled();

    const confirm = await confirmName(user, dialog);
    await waitFor(() => expect(confirm).toBeEnabled());
    await user.click(confirm);

    expect(
      await screen.findByText(`Delete initiated for ${stackIdOf('shop')}`),
    ).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() =>
      expect(screen.getByRole('tab', { name: 'Events' })).toHaveAttribute('aria-selected', 'true'),
    );
    expect(getRequestBodies(fetchMock, 'POST', DELETE_API)).toEqual([
      { clientRequestToken: TOKEN },
    ]);
  });

  it('should stay open with the reason of a refusal and send the same token again', async () => {
    const user = userEvent.setup();
    const message = 'The stack is being changed.';
    const fetchMock = openStack(
      {},
      { [`POST ${DELETE_API}`]: { status: 400, body: errorBody('ValidationError', message) } },
    );
    const confirm = await confirmName(user, await openDelete(user));
    await waitFor(() => expect(confirm).toBeEnabled());

    await user.click(confirm);
    await expectErrorInDialog('Delete stack?', { header: 'Failed to delete shop', message });
    await waitFor(() => expect(confirm).toBeEnabled());
    await user.click(confirm);

    await waitFor(() => expect(getRequestBodies(fetchMock, 'POST', DELETE_API)).toHaveLength(2));
    const [first, second] = getRequestBodies(fetchMock, 'POST', DELETE_API);
    expect(second).toEqual(first);
  });

  it('should name termination protection as the reason why it can not delete', async () => {
    const user = userEvent.setup();
    openStack({ terminationProtection: true });
    const dialog = await openDelete(user);

    const confirm = await confirmName(user, dialog);

    expect(
      await within(dialog).findByText('Termination protection is activated'),
    ).toBeInTheDocument();
    expect(confirm).toBeDisabled();
  });

  it('should wait for the current state of the stack before it can delete', async () => {
    const user = userEvent.setup();
    let answer = Promise.resolve({ body: { stack: stackDetail('shop') } });
    openStack({}, { [`GET ${stackApi('shop')}`]: () => answer });
    await screen.findByRole('heading', { level: 1, name: 'shop' });
    let release: (value: Awaited<typeof answer>) => void = () => {};
    answer = new Promise((resolve) => {
      release = resolve;
    });

    const dialog = await openDelete(user);
    const confirm = await confirmName(user, dialog);
    expect(confirm).toBeDisabled();
    release({ body: { stack: stackDetail('shop', { terminationProtection: true }) } });

    expect(
      await within(dialog).findByText('Termination protection is activated'),
    ).toBeInTheDocument();
    expect(confirm).toBeDisabled();
  });

  it('should name the stacks that import an output', async () => {
    const user = userEvent.setup();
    openStack(
      { outputs: [{ key: 'Url', value: 'x', description: null, exportName: 'shop/url' }] },
      {
        'GET /api/cloudformation/exports/shop%2Furl/imports': { body: { stackNames: ['mail'] } },
      },
    );
    const dialog = await openDelete(user);

    const confirm = await confirmName(user, dialog);

    expect(await within(dialog).findByText('The export shop/url is in use')).toBeInTheDocument();
    expect(within(dialog).getByText(/while mail imports this output/)).toBeInTheDocument();
    expect(confirm).toBeDisabled();
  });

  describe('after a deletion that failed', () => {
    const failed = {
      status: 'DELETE_FAILED',
      statusReason: 'The following resource(s) failed to delete: [Files].',
    };
    const resources = [resource('Files', 'DELETE_FAILED'), resource('Other', 'DELETE_COMPLETE')];

    it('should retain the resources that the user chooses', async () => {
      const user = userEvent.setup();
      const fetchMock = openStack(failed, { [`POST ${DELETE_API}`]: STARTED }, resources);
      const dialog = await openDelete(user);
      expect(await within(dialog).findByText(failed.statusReason)).toBeInTheDocument();
      const confirm = await confirmName(user, dialog);

      await user.click(within(dialog).getByRole('radio', { name: /retain resources/ }));
      expect(confirm).toBeDisabled();
      await user.click(within(dialog).getByRole('button', { name: /Resources to retain/ }));
      expect(screen.queryByRole('option', { name: /Other/ })).toBeNull();
      await user.click(await screen.findByRole('option', { name: /Files/ }));
      await user.click(confirm);

      await waitFor(() =>
        expect(getRequestBodies(fetchMock, 'POST', DELETE_API)).toEqual([
          { retainResources: ['Files'], clientRequestToken: TOKEN },
        ]),
      );
    });

    it('should force the deletion', async () => {
      const user = userEvent.setup();
      const fetchMock = openStack(failed, { [`POST ${DELETE_API}`]: STARTED }, resources);
      const dialog = await openDelete(user);
      const confirm = await confirmName(user, dialog);

      await user.click(await within(dialog).findByRole('radio', { name: /Force delete/ }));
      await user.click(confirm);

      await waitFor(() =>
        expect(getRequestBodies(fetchMock, 'POST', DELETE_API)).toEqual([
          { force: true, clientRequestToken: TOKEN },
        ]),
      );
    });
  });
});

describe('TerminationProtectionModal', () => {
  it('should change the protection only when another value is chosen', async () => {
    const user = userEvent.setup();
    const path = stackApi('shop', '/termination-protection');
    const fetchMock = openStack({}, { [`PUT ${path}`]: STARTED });
    await chooseAction(user, 'Edit termination protection');
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Edit termination protection' }),
    );
    await waitFor(() => expect(dialog.getByRole('radio', { name: 'Deactivated' })).toBeChecked());
    expect(dialog.getByRole('button', { name: 'Save' })).toBeDisabled();

    await user.click(dialog.getByRole('radio', { name: 'Activated' }));
    await user.click(dialog.getByRole('button', { name: 'Save' }));

    expect(
      await screen.findByText('Termination protection of shop is activated.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', path)).toEqual([{ enabled: true }]);
  });
});

describe('the ways out of a stack that is stuck', () => {
  it('should cancel a running update', async () => {
    const user = userEvent.setup();
    const path = stackApi('shop', '/cancel-update');
    const fetchMock = openStack({ status: 'UPDATE_IN_PROGRESS' }, { [`POST ${path}`]: STARTED });
    await chooseAction(user, 'Cancel update stack');

    await user.click(await screen.findByRole('button', { name: 'Cancel update' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(getRequestBodies(fetchMock, 'POST', path)).toEqual([{ clientRequestToken: TOKEN }]);
  });

  it('should continue a rollback without the resources that the user skips', async () => {
    const user = userEvent.setup();
    const path = stackApi('shop', '/continue-rollback');
    const fetchMock = openStack(
      { status: 'UPDATE_ROLLBACK_FAILED' },
      { [`POST ${path}`]: STARTED },
      [resource('Files', 'UPDATE_FAILED', 'It is gone.'), resource('Other', 'UPDATE_COMPLETE')],
    );
    expect(await screen.findByText('The rollback of the last update failed')).toBeInTheDocument();
    await chooseAction(user, 'Continue update rollback');
    const dialog = within(await screen.findByRole('dialog', { name: 'Continue update rollback' }));

    await user.click(await dialog.findByRole('checkbox', { name: /Files/ }));
    expect(dialog.queryByRole('checkbox', { name: /Other/ })).toBeNull();
    await user.click(dialog.getByRole('button', { name: 'Continue update rollback' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(getRequestBodies(fetchMock, 'POST', path)).toEqual([
      { resourcesToSkip: ['Files'], clientRequestToken: TOKEN },
    ]);
  });

  it('should roll back a stack that failed with its rollback disabled', async () => {
    const user = userEvent.setup();
    const path = stackApi('shop', '/rollback');
    const message = 'The stack cannot be rolled back.';
    const fetchMock = openStack(
      { status: 'CREATE_FAILED' },
      { [`POST ${path}`]: { status: 400, body: errorBody('ValidationError', message) } },
    );
    await chooseAction(user, 'Roll back stack');
    const dialog = within(await screen.findByRole('dialog', { name: 'Roll back stack?' }));
    expect(dialog.getByText(/the stack can only be deleted/)).toBeInTheDocument();

    await user.click(dialog.getByRole('button', { name: 'Roll back' }));

    await expectErrorInDialog('Roll back stack?', {
      header: 'Failed to roll back the stack',
      message,
    });
    expect(getRequestBodies(fetchMock, 'POST', path)).toEqual([{ clientRequestToken: TOKEN }]);
  });

  it('should offer only what the status allows', async () => {
    const user = userEvent.setup();
    openStack({});
    await user.click(await screen.findByRole('button', { name: 'Stack actions' }));

    for (const name of ['Cancel update stack', 'Continue update rollback', 'Roll back stack']) {
      expect(await screen.findByRole('menuitem', { name })).toHaveAttribute(
        'aria-disabled',
        'true',
      );
    }
    expect(screen.getByRole('menuitem', { name: 'Detect drift' })).not.toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });
});
