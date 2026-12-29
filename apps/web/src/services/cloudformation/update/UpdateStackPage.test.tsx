import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { cloudformationPaths } from '../cloudformation-paths';
import {
  stackApi,
  stackDetail,
  stackIdOf,
  templateParameter,
  templateSummary,
} from '../cloudformation-test-data';
import type { StackDetail } from '../cloudformation-types';

type User = ReturnType<typeof userEvent.setup>;

const SUMMARY_API = '/api/cloudformation/template-summary';
const TOPIC_ARN = 'arn:aws:sns:us-east-1:000000000000:operations';
const TOKEN = expect.stringMatching(/^[0-9a-f-]{36}$/);
const CHANGED = {
  status: 409,
  body: errorBody('ChangedSinceOpened', 'The stack shop changed since you opened this page.'),
};
const SHOP = stackDetail('shop', {
  status: 'UPDATE_COMPLETE',
  updatedTime: '2026-12-02T10:00:00.000Z',
  tags: { team: 'web' },
  notificationArns: [TOPIC_ARN],
  parameters: [
    { key: 'Retention', value: '3600', resolvedValue: null },
    { key: 'ApiKey', value: '****', resolvedValue: null },
  ],
});
const SUMMARY = templateSummary({
  parameters: [
    templateParameter('Retention', { type: 'Number' }),
    templateParameter('ApiKey', { noEcho: true, hasDefault: true }),
  ],
});

function routesFor(readStack: () => StackDetail, routes: Parameters<typeof mockApi>[0] = {}) {
  return {
    'GET /api/cloudformation/stacks': () => ({ body: { stacks: [readStack()] } }),
    [`GET ${stackApi('shop')}`]: () => ({ body: { stack: readStack() } }),
    [`GET ${stackApi('shop', '/policy')}`]: { body: { policy: null } },
    [`GET ${stackApi('shop', '/events')}`]: { body: { events: [], hasOlderEvents: false } },
    [`GET ${stackApi('shop', '/resources')}`]: { body: { resources: [] } },
    [`POST ${SUMMARY_API}`]: { body: { summary: SUMMARY } },
    [`PUT ${stackApi('shop')}`]: { body: { stack: { id: stackIdOf('shop') } } },
    'GET /api/cloudformation/service-roles': { body: { roles: [] } },
    'GET /api/sns/topics': { body: { topics: [] } },
    ...routes,
  };
}

function open(): void {
  renderApp(cloudformationPaths.updateStack(stackIdOf('shop')));
}

function next(user: User): Promise<void> {
  return user.click(screen.getByRole('button', { name: 'Next' }));
}

async function goToParameters(user: User): Promise<void> {
  await screen.findByRole('heading', { level: 1, name: 'Update stack' });
  await next(user);
  await screen.findByRole('textbox', { name: 'Retention' });
}

async function goFromParametersToReview(user: User): Promise<void> {
  await next(user);
  await screen.findByRole('heading', { level: 1, name: 'Configure stack options' });
  await next(user);
  await screen.findByRole('heading', { level: 1, name: 'Review shop' });
}

async function enter(user: User, name: string, value: string): Promise<void> {
  const field = await screen.findByRole('textbox', { name });
  await user.clear(field);
  await user.type(field, value);
}

describe('UpdateStackPage', () => {
  it('should keep the template, the settings and every value that the user left alone', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi(routesFor(() => SHOP));
    open();
    await goToParameters(user);
    expect(screen.getByLabelText('ApiKey')).toBeDisabled();
    expect(screen.getByLabelText('ApiKey')).toHaveValue('');

    await enter(user, 'Retention', '7200');
    await goFromParametersToReview(user);
    expect(screen.getByText('Use existing value')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Submit' }));

    expect(
      await screen.findByText(`Update initiated for ${stackIdOf('shop')}`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', SUMMARY_API)).toEqual([
      { template: { kind: 'stack', stackId: stackIdOf('shop') } },
    ]);
    expect(getRequestBodies(fetchMock, 'PUT', stackApi('shop'))).toEqual([
      {
        template: { kind: 'previous' },
        parameters: [{ key: 'ApiKey' }, { key: 'Retention', value: '7200' }],
        tags: { team: 'web' },
        capabilities: [],
        notificationArns: [TOPIC_ARN],
        rollbackConfiguration: { monitoringTimeInMinutes: null, triggers: [] },
        disableRollback: false,
        retainExceptOnCreate: false,
        loaded: { status: 'UPDATE_COMPLETE', updatedTime: '2026-12-02T10:00:00.000Z' },
        clientRequestToken: TOKEN,
      },
    ]);
  });

  it('should send a new value for a NoEcho parameter only when the user enters one', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi(routesFor(() => SHOP));
    open();
    await goToParameters(user);

    await user.click(screen.getByRole('checkbox', { name: 'Use previous value of ApiKey' }));
    await next(user);
    expect(screen.getByText('Enter a value.')).toBeInTheDocument();
    await user.type(screen.getByLabelText('ApiKey'), 'new-secret');
    await goFromParametersToReview(user);
    expect(document.body).not.toHaveTextContent('new-secret');
    await user.click(screen.getByRole('button', { name: 'Submit' }));

    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PUT', stackApi('shop'))[0]).toMatchObject({
        parameters: [{ key: 'ApiKey', value: 'new-secret' }, { key: 'Retention' }],
      }),
    );
  });

  it('should begin again with the new state when the stack was changed elsewhere', async () => {
    const user = userEvent.setup();
    let stack = SHOP;
    const fetchMock = mockApi(
      routesFor(() => stack, {
        [`PUT ${stackApi('shop')}`]: ({ body }) =>
          (body as { loaded: { updatedTime: string } }).loaded.updatedTime === stack.updatedTime
            ? { body: { stack: { id: stack.id } } }
            : CHANGED,
      }),
    );
    open();
    await goToParameters(user);
    await enter(user, 'Retention', '7200');
    await goFromParametersToReview(user);
    stack = {
      ...SHOP,
      updatedTime: '2026-12-03T10:00:00.000Z',
      tags: { team: 'orders' },
      parameters: [
        { key: 'Retention', value: '60', resolvedValue: null },
        { key: 'ApiKey', value: '****', resolvedValue: null },
      ],
    };

    await user.click(screen.getByRole('button', { name: 'Submit' }));

    expect(await screen.findByText(/Go through the steps again/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Update stack' })).toBeInTheDocument();
    await goToParameters(user);
    expect(screen.getByRole('textbox', { name: 'Retention' })).toHaveValue('7200');
    await goFromParametersToReview(user);
    await user.click(screen.getByRole('button', { name: 'Submit' }));

    expect(await screen.findByText(/^Update initiated/)).toBeInTheDocument();
    const [, second] = getRequestBodies(fetchMock, 'PUT', stackApi('shop'));
    expect(second).toMatchObject({
      tags: { team: 'orders' },
      loaded: { updatedTime: '2026-12-03T10:00:00.000Z' },
    });
  });

  it('should send the policy that it replaces with a new one', async () => {
    const user = userEvent.setup();
    const policy = '{"Statement":[]}';
    const fetchMock = mockApi(
      routesFor(() => SHOP, { [`GET ${stackApi('shop', '/policy')}`]: { body: { policy } } }),
    );
    open();
    await goToParameters(user);
    await next(user);
    await user.click(await screen.findByRole('button', { name: /^Stack policy/ }));
    await user.click(screen.getByRole('radio', { name: 'Upload a file' }));
    const input = document.querySelector<HTMLInputElement>('input[type="file"]');
    if (!input) throw new Error('There is no field for a file');
    const newPolicy = '{"Statement":[{"Effect":"Allow"}]}';
    await user.upload(input, new File([newPolicy], 'policy.json'));
    await next(user);
    await user.click(await screen.findByRole('button', { name: 'Submit' }));

    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PUT', stackApi('shop'))[0]).toMatchObject({
        stackPolicy: newPolicy,
        loaded: { stackPolicy: expect.stringContaining('"Statement": []') },
      }),
    );
  });

  it('should go on with the ID when the address has the name', async () => {
    const fetchMock = mockApi(
      routesFor(() => SHOP, {
        'GET /api/cloudformation/stacks/shop': { body: { stack: SHOP } },
        'GET /api/cloudformation/stacks/shop/policy': { body: { policy: null } },
      }),
    );
    renderApp(cloudformationPaths.updateStack('shop'));

    expect(await screen.findByRole('button', { name: 'Next' })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'GET', stackApi('shop', '/policy'))).toHaveLength(1);
  });

  it('should show why an update was refused', async () => {
    const user = userEvent.setup();
    const message = 'No updates are to be performed.';
    mockApi(
      routesFor(() => SHOP, {
        [`PUT ${stackApi('shop')}`]: { status: 400, body: errorBody('ValidationError', message) },
      }),
    );
    open();
    await goToParameters(user);
    await goFromParametersToReview(user);

    await user.click(screen.getByRole('button', { name: 'Submit' }));

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Review shop' })).toBeInTheDocument();
  });

  it('should keep the rollback disabled for a stack whose update failed', async () => {
    const user = userEvent.setup();
    mockApi(routesFor(() => ({ ...SHOP, status: 'UPDATE_FAILED' })));
    open();
    await goToParameters(user);
    await next(user);

    expect(await screen.findByRole('radio', { name: /Disable rollback/ })).toBeChecked();
    expect(screen.getByRole('radio', { name: /Roll back all resources/ })).toBeDisabled();
  });
});
