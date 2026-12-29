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
        clientRequestToken: expect.stringMatching(/^[0-9a-f-]{36}$/),
      },
    ]);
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
