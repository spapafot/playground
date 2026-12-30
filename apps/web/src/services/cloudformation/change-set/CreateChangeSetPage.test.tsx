import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { cloudformationPaths } from '../cloudformation-paths';
import {
  changeSetApi,
  changeSetDetail,
  changeSetIdOf,
  stackApi,
  stackDetail,
  stackIdOf,
  templateParameter,
  templateSummary,
} from '../cloudformation-test-data';
import type { StackDetail } from '../cloudformation-types';

type User = ReturnType<typeof userEvent.setup>;

const CHANGE_SETS_API = stackApi('shop', '/change-sets');
const TOPIC_ARN = 'arn:aws:sns:us-east-1:000000000000:operations';
const SHOP = stackDetail('shop', {
  description: 'Orders of the shop',
  tags: { team: 'web' },
  parameters: [
    { key: 'Retention', value: '3600', resolvedValue: null },
    { key: 'ApiKey', value: '****', resolvedValue: null },
  ],
});
const SUMMARY = templateSummary({
  parameters: [
    templateParameter('Retention', { type: 'Number' }),
    templateParameter('ApiKey', { noEcho: true }),
  ],
});

function routesFor(stack: StackDetail, routes: Parameters<typeof mockApi>[0] = {}) {
  return {
    [`GET ${stackApi('shop')}`]: { body: { stack } },
    'POST /api/cloudformation/template-summary': { body: { summary: SUMMARY } },
    'GET /api/cloudformation/service-roles': { body: { roles: [] } },
    'GET /api/sns/topics': { body: { topics: [] } },
    [`POST ${CHANGE_SETS_API}`]: {
      status: 201,
      body: { changeSet: { id: changeSetIdOf('longer'), stackId: stackIdOf('shop') } },
    },
    [`GET ${changeSetApi('shop', 'longer')}`]: {
      body: { changeSet: changeSetDetail('shop', 'longer') },
    },
    ...routes,
  };
}

function open(): void {
  renderApp(cloudformationPaths.createChangeSet(stackIdOf('shop')));
}

function next(user: User): Promise<void> {
  return user.click(screen.getByRole('button', { name: 'Next' }));
}

async function goToReview(user: User): Promise<void> {
  await screen.findByRole('heading', { level: 1, name: 'Create change set for shop' });
  await next(user);
  const name = await screen.findByRole('textbox', { name: 'Change set name' });
  await user.clear(name);
  await user.type(name, 'longer');
  const retention = screen.getByRole('textbox', { name: 'Retention' });
  await user.clear(retention);
  await user.type(retention, '7200');
  await next(user);
  await screen.findByRole('heading', { level: 1, name: /Configure change set options/ });
  await next(user);
  await screen.findByRole('heading', { level: 1, name: 'Review change set' });
}

describe('CreateChangeSetPage', () => {
  it('should create a change set with the changed value only', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi(routesFor(SHOP));
    open();
    await goToReview(user);

    await user.click(screen.getByRole('button', { name: 'Create change set' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'longer' })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', CHANGE_SETS_API)).toEqual([
      {
        name: 'longer',
        description: 'Orders of the shop',
        template: { kind: 'previous' },
        parameters: [{ key: 'ApiKey' }, { key: 'Retention', value: '7200' }],
        tags: { team: 'web' },
        capabilities: [],
        notificationArns: [],
        rollbackConfiguration: { monitoringTimeInMinutes: null, triggers: [] },
        disableRollback: false,
        includeNestedStacks: false,
        loaded: { status: 'CREATE_COMPLETE', updatedTime: null },
        clientRequestToken: expect.stringMatching(/^[0-9a-f-]{36}$/),
      },
    ]);
  });

  it('should begin again with the new options when the stack was changed elsewhere', async () => {
    const user = userEvent.setup();
    let stack = SHOP;
    const fetchMock = mockApi(
      routesFor(SHOP, {
        [`GET ${stackApi('shop')}`]: () => ({ body: { stack } }),
        [`POST ${CHANGE_SETS_API}`]: ({ body }) =>
          (body as { loaded: { updatedTime: string } }).loaded.updatedTime === stack.updatedTime
            ? {
                status: 201,
                body: { changeSet: { id: changeSetIdOf('longer'), stackId: stackIdOf('shop') } },
              }
            : {
                status: 409,
                body: errorBody('ChangedSinceOpened', 'The stack shop changed since then.'),
              },
      }),
    );
    open();
    await goToReview(user);
    stack = {
      ...SHOP,
      status: 'UPDATE_COMPLETE',
      updatedTime: '2026-12-03T10:00:00.000Z',
      tags: { team: 'orders', cost: 'shop' },
      notificationArns: [TOPIC_ARN],
    };

    await user.click(screen.getByRole('button', { name: 'Create change set' }));

    expect(await screen.findByText(/Go through the steps again/)).toBeInTheDocument();
    await next(user);
    expect(await screen.findByRole('textbox', { name: 'Change set name' })).toHaveValue('longer');
    expect(screen.getByRole('textbox', { name: 'Retention' })).toHaveValue('7200');
    await next(user);
    await screen.findByRole('heading', { level: 1, name: /Configure change set options/ });
    await next(user);
    await user.click(await screen.findByRole('button', { name: 'Create change set' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'longer' })).toBeInTheDocument();
    const [first, second] = getRequestBodies(fetchMock, 'POST', CHANGE_SETS_API);
    expect(first).toMatchObject({ tags: { team: 'web' }, loaded: { updatedTime: null } });
    expect(second).toMatchObject({
      name: 'longer',
      parameters: [{ key: 'ApiKey' }, { key: 'Retention', value: '7200' }],
      tags: { team: 'orders', cost: 'shop' },
      notificationArns: [TOPIC_ARN],
      loaded: { status: 'UPDATE_COMPLETE', updatedTime: '2026-12-03T10:00:00.000Z' },
    });
  });

  it('should go on with the ID when the address has the name', async () => {
    const fetchMock = mockApi(
      routesFor(SHOP, { 'GET /api/cloudformation/stacks/shop': { body: { stack: SHOP } } }),
    );
    renderApp(cloudformationPaths.createChangeSet('shop'));

    expect(await screen.findByRole('button', { name: 'Next' })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'GET', stackApi('shop'))).toHaveLength(1);
  });

  it('should ask for a role once the user wants to change it', async () => {
    const user = userEvent.setup();
    mockApi(routesFor(SHOP));
    open();
    await screen.findByRole('heading', { level: 1, name: 'Create change set for shop' });
    await next(user);
    await screen.findByRole('textbox', { name: 'Change set name' });
    await next(user);
    await user.click(await screen.findByRole('radio', { name: 'Change IAM role' }));

    await next(user);

    expect(screen.getByText(/^Choose a role/)).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Use existing role' }));
    await next(user);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Review change set' }),
    ).toBeInTheDocument();
  });

  it('should open the folded section that has an error', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi(routesFor(SHOP));
    open();
    await screen.findByRole('heading', { level: 1, name: 'Create change set for shop' });
    await next(user);
    await screen.findByRole('textbox', { name: 'Change set name' });
    await next(user);
    await user.click(await screen.findByRole('button', { name: /^Additional settings/ }));
    await user.type(screen.getByRole('textbox', { name: /^Monitoring time/ }), '999');
    await user.click(screen.getByRole('button', { name: /^Additional settings/ }));

    await next(user);

    expect(screen.getByText(/from 0 to 180/)).toBeVisible();
    expect(screen.getByRole('button', { name: /^Additional settings/ })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(getRequestBodies(fetchMock, 'POST', CHANGE_SETS_API)).toHaveLength(0);

    // The correction must not close the section below the cursor
    const monitoringTime = screen.getByRole('textbox', { name: /^Monitoring time/ });
    await user.type(monitoringTime, '{Backspace}');

    expect(screen.queryByText(/must be .*from 0 to 180/)).toBeNull();
    expect(screen.getByRole('button', { name: /^Additional settings/ })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  });

  it('should keep the review open with the reason of a refusal', async () => {
    const user = userEvent.setup();
    const message = 'ChangeSet longer already exists';
    mockApi(
      routesFor(SHOP, {
        [`POST ${CHANGE_SETS_API}`]: {
          status: 409,
          body: errorBody('AlreadyExistsException', message),
        },
      }),
    );
    open();
    await goToReview(user);

    await user.click(screen.getByRole('button', { name: 'Create change set' }));

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create change set' })).toBeEnabled();
  });

  it('should warn that a rolled back stack can not be updated', async () => {
    mockApi(routesFor({ ...SHOP, status: 'ROLLBACK_COMPLETE' }));
    open();

    expect(await screen.findByText('The stack cannot be updated now')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText(/It can only be deleted/)).toBeInTheDocument());
  });
});
